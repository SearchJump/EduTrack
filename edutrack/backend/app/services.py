import hashlib
import json
from datetime import timedelta
from sqlalchemy import select
from fastapi import HTTPException
from .models import (
    School,
    AuditEvent,
    Revision,
    AttendanceRecord,
    AttendanceSession,
    Grade,
    Submission,
    Assignment,
    RiskSnapshot,
    Alert,
    User,
    Notification,
    Outbox,
    Idempotency,
)
from .config import now
from .policy import local_now


def encode(row, exclude=()):
    return {
        c.name: (v.isoformat() if hasattr(v, "isoformat") else v)
        for c in row.__table__.columns
        if c.name not in exclude
        for v in [getattr(row, c.name)]
    }


def digest(value):
    return hashlib.sha256(
        json.dumps(value, sort_keys=True, default=str, ensure_ascii=False).encode()
    ).hexdigest()


def audit(db, user, action, record_type, record_id=None, data=None):
    db.scalar(select(School).where(School.id == user.school_id).with_for_update())
    previous = db.scalar(
        select(AuditEvent)
        .where(AuditEvent.school_id == user.school_id)
        .order_by(AuditEvent.id.desc())
        .limit(1)
    )
    at = now()
    payload = {
        "actor_id": user.id,
        "school_id": user.school_id,
        "action": action,
        "record_type": record_type,
        "record_id": record_id,
        "data": data or {},
        "at": at.isoformat(),
        "previous_hash": previous.digest if previous else "0" * 64,
    }
    db.add(AuditEvent(**{**payload, "at": at}, digest=digest(payload)))
    db.flush()


def changed(row):
    row.version += 1
    row.updated_at = now()


def revision(db, user, row, before, after, reason):
    db.add(
        Revision(
            school_id=user.school_id,
            record_type=row.__tablename__,
            record_id=row.id,
            actor_id=user.id,
            before=before,
            after=after,
            reason=reason,
            at=now(),
        )
    )
    audit(
        db,
        user,
        "revision",
        row.__tablename__,
        row.id,
        {"fields": list(after), "version": row.version},
    )


def attendance_metric(statuses, policies):
    values = list(statuses)
    excused = values.count("justificado")
    denom = len(values) - (excused if policies.get("excused_excluded", True) else 0)
    num = values.count("presente") + (
        values.count("tarde") if policies.get("late_is_present", True) else 0
    )
    return {
        "percentage": round(100 * num / denom, 1) if denom else None,
        "present": num,
        "eligible": denom,
        "recorded": len(values),
        "excused": excused,
        "late": values.count("tarde"),
        "formula": "100 × (presentes + tardías) / (registros − justificados)"
        if policies.get("late_is_present", True) and policies.get("excused_excluded", True)
        else "100 × presencias computables / oportunidades elegibles",
    }


def attendance_rows(db, school, cid=None, sid=None, start=None, end=None):
    q = (
        select(AttendanceRecord, AttendanceSession)
        .join(AttendanceSession, AttendanceRecord.session_id == AttendanceSession.id)
        .where(AttendanceRecord.school_id == school, AttendanceSession.school_id == school)
    )
    if cid is not None:
        q = q.where(AttendanceSession.course_id == cid)
    if sid is not None:
        q = q.where(AttendanceRecord.student_id == sid)
    if start:
        q = q.where(AttendanceSession.day >= start)
    if end:
        q = q.where(AttendanceSession.day <= end)
    return list(db.execute(q.order_by(AttendanceSession.day, AttendanceRecord.student_id)))


def attendance_summary(db, school, **filters):
    rows = attendance_rows(db, school.id, **filters)
    return {
        **attendance_metric([r.status for r, s in rows], school.policies),
        "from": min((s.day for r, s in rows), default=None),
        "to": max((s.day for r, s in rows), default=None),
        "updated_at": max((r.updated_at for r, s in rows), default=None),
    }


def pending_work(db, school, sid, today):
    return [
        {
            **encode(s),
            "title": a.title,
            "assignment_version": a.version,
            "due": a.due.isoformat(),
            "teacher_id": a.teacher_id,
            "subject_id": a.subject_id,
            "course_id": a.course_id,
            "overdue": s.status == "pendiente" and a.due < today,
        }
        for s, a in db.execute(
            select(Submission, Assignment)
            .join(Assignment, Submission.assignment_id == Assignment.id)
            .where(
                Submission.school_id == school,
                Assignment.school_id == school,
                Submission.student_id == sid,
            )
        )
    ]


def risk_rule(average, decline, attendance, missing, policies, attendance_decline=0):
    score = 0
    factors = []
    if average is not None and average < policies.get("grade_low", 6):
        score += 2
        factors.append(f"Promedio inferior a {policies.get('grade_low', 6)}")
    if decline >= policies.get("decline_points", 1):
        score += 1
        factors.append(f"Descenso reciente de {decline:.1f} puntos en calificaciones")
    if attendance is not None and attendance < policies.get("attendance_low", 85):
        score += 2
        factors.append(f"Asistencia inferior al {policies.get('attendance_low', 85)}%")
    if attendance_decline >= policies.get("attendance_decline_points", 10):
        score += 1
        factors.append(
            f"Descenso de asistencia de {attendance_decline:.1f} puntos frente a los 30 días anteriores"
        )
    if missing >= policies.get("missing_work_low", 2):
        score += 2
        factors.append(f"{missing} TPs vencidos sin presentar")
    return (
        "Alto" if score >= policies.get("risk_high_score", 4) else "Medio" if score else "Bajo"
    ), factors or ["Sin umbrales de acompañamiento activados"]


def notify(db, school, recipient, title, body, sender=None, email=False):
    u = db.scalar(
        select(User).where(User.school_id == school, User.id == recipient, User.active.is_(True))
    )
    if not u:
        raise HTTPException(422, "Destinatario no válido.")
    n = Notification(
        school_id=school, recipient_id=recipient, sender_id=sender, title=title, body=body, at=now()
    )
    db.add(n)
    db.flush()
    if email:
        db.add(
            Outbox(
                school_id=school,
                notification_id=n.id,
                message_id=f"<edutrack-{school}-{n.id}@school.invalid>",
            )
        )
    return n


def recompute_risk(db, school_id, sid):
    school = db.scalar(select(School).where(School.id == school_id).with_for_update())
    today = local_now(school).date()
    att = attendance_summary(db, school, sid=sid, start=today - timedelta(days=29), end=today)[
        "percentage"
    ]
    prev = attendance_summary(
        db, school, sid=sid, start=today - timedelta(days=59), end=today - timedelta(days=30)
    )["percentage"]
    grades = list(
        db.scalars(
            select(Grade)
            .where(Grade.school_id == school_id, Grade.student_id == sid)
            .order_by(Grade.created_at, Grade.id)
        )
    )
    avg = round(sum(g.value for g in grades) / len(grades), 2) if grades else None
    decline = max(0, round(grades[-2].value - grades[-1].value, 2)) if len(grades) > 1 else 0
    att_decline = round(max(0, prev - att), 1) if att is not None and prev is not None else 0
    missing = sum(w["overdue"] for w in pending_work(db, school_id, sid, today))
    severity, factors = risk_rule(avg, decline, att, missing, school.policies, att_decline)
    metrics = {
        "average": avg,
        "decline": decline,
        "attendance": att,
        "missing_tp": missing,
        "attendance_decline": att_decline,
        "attendance_window_days": 30,
    }
    last = db.scalar(
        select(RiskSnapshot)
        .where(RiskSnapshot.school_id == school_id, RiskSnapshot.student_id == sid)
        .order_by(RiskSnapshot.id.desc())
        .limit(1)
    )
    if (
        last
        and last.metrics == metrics
        and last.factors == factors
        and last.calculated_at.date() == now().date()
    ):
        return last
    r = RiskSnapshot(
        school_id=school_id,
        student_id=sid,
        severity=severity,
        factors=factors,
        metrics=metrics,
        calculated_at=now(),
    )
    db.add(r)
    db.flush()
    for a in db.scalars(
        select(Alert).where(
            Alert.school_id == school_id, Alert.student_id == sid, Alert.active.is_(True)
        )
    ):
        a.active = False
    fingerprint = digest([school_id, sid, severity, factors, metrics])
    existing = db.scalar(select(Alert).where(Alert.fingerprint == fingerprint))
    if severity != "Bajo":
        if existing:
            existing.active = True
        else:
            db.add(
                Alert(
                    school_id=school_id,
                    student_id=sid,
                    severity=severity,
                    fingerprint=fingerprint,
                    created_at=now(),
                    updated_at=now(),
                )
            )
            from .policy import student_ids

            for staff in db.scalars(
                select(User).where(
                    User.school_id == school_id,
                    User.active.is_(True),
                    User.role.in_(["preceptor", "directivo", "orientacion"]),
                )
            ):
                if sid in student_ids(db, staff):
                    notify(
                        db,
                        school_id,
                        staff.id,
                        "Alerta de acompañamiento",
                        f"Revisar trayectoria #{sid}: {severity}. Consulte los factores y verifique el contexto.",
                    )
    return r


def replay(db, user, key, body):
    if not 1 <= len(key) <= 120:
        raise HTTPException(422, "Se requiere una clave de idempotencia válida.")
    row = db.scalar(
        select(Idempotency).where(
            Idempotency.school_id == user.school_id,
            Idempotency.user_id == user.id,
            Idempotency.key == key,
        )
    )
    if row and row.request_hash != digest(body):
        raise HTTPException(409, "La clave ya se utilizó con otros datos.")
    return row.response if row else None


def remember(db, user, key, body, response):
    db.add(
        Idempotency(
            school_id=user.school_id,
            user_id=user.id,
            key=key,
            request_hash=digest(body),
            response=response,
        )
    )
