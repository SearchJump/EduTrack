from datetime import timedelta
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import select, or_
from ..db import get_db
from ..models import (
    User,
    GuardianLink,
    Intervention,
    InterventionEvent,
    Notification,
    Outbox,
    DisciplinaryReport,
    Notice,
    AuditEvent,
)
from ..security import current_user, require_role, school_for, tenant_row
from ..policy import student_ids, check_student, local_now
from ..policy import check_school_management
from ..services import encode, recompute_risk, audit, revision, changed, notify, replay, remember
from ..schemas import (
    InterventionIn,
    InterventionEdit,
    MessageIn,
    MisconductIn,
    MisconductReview,
    NoticeIn,
)
from ..config import now, real_now

router = APIRouter()


def family_ids(db, user, sid):
    return [sid] + list(
        db.scalars(
            select(GuardianLink.guardian_id).where(
                GuardianLink.school_id == user.school_id, GuardianLink.student_id == sid
            )
        )
    )


def recipients(db, user):
    ids = set(student_ids(db, user))
    if not ids:
        return []
    ids.update(
        db.scalars(
            select(GuardianLink.guardian_id).where(
                GuardianLink.school_id == user.school_id, GuardianLink.student_id.in_(ids)
            )
        )
    )
    for staff in db.scalars(
        select(User).where(
            User.school_id == user.school_id,
            User.active.is_(True),
            User.role.in_(["docente", "preceptor", "directivo", "orientacion"]),
        )
    ):
        if set(student_ids(db, staff)) & set(student_ids(db, user)):
            ids.add(staff.id)
    return list(
        db.scalars(
            select(User)
            .where(User.school_id == user.school_id, User.id.in_(ids), User.active.is_(True))
            .order_by(User.name)
        )
    )


@router.get("/recipients")
def recipient_list(user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "preceptor", "directivo", "orientacion")
    return [{"id": u.id, "name": u.name, "role": u.role} for u in recipients(db, user)]


@router.get("/students/{student_id}/contacts")
def contacts(student_id: int, user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "preceptor", "directivo", "orientacion")
    check_student(db, user, student_id)
    family = family_ids(db, user, student_id)
    return {
        "family": [
            {"id": u.id, "name": u.name}
            for u in db.scalars(
                select(User).where(
                    User.school_id == user.school_id, User.id.in_(family), User.active.is_(True)
                )
            )
        ],
        "staff": [
            {"id": u.id, "name": u.name, "role": u.role}
            for u in recipients(db, user)
            if u.role in {"preceptor", "directivo", "orientacion"}
            and student_id in student_ids(db, u)
        ],
    }


@router.get("/interventions")
def interventions(user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "preceptor", "directivo", "orientacion")
    return [
        {
            **encode(i),
            "student": db.get(User, i.student_id).name,
            "assigned": db.get(User, i.assigned_id).name,
            "events": [
                encode(e)
                for e in db.scalars(
                    select(InterventionEvent)
                    .where(
                        InterventionEvent.school_id == user.school_id,
                        InterventionEvent.intervention_id == i.id,
                    )
                    .order_by(InterventionEvent.id)
                )
            ],
        }
        for i in db.scalars(
            select(Intervention)
            .where(
                Intervention.school_id == user.school_id,
                Intervention.student_id.in_(student_ids(db, user)),
            )
            .order_by(Intervention.id.desc())
        )
        if i.action != "conversacion" or user.role == "preceptor"
    ]


@router.post("/interventions", status_code=201)
def propose(
    payload: InterventionIn,
    idempotency_key: str = Header(default=""),
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "preceptor", "directivo", "orientacion")
    check_student(db, user, payload.student_id)
    if payload.action == "conversacion" and user.role != "preceptor":
        raise HTTPException(403, "La conversación privada solo está habilitada para preceptores.")
    body = payload.model_dump(mode="json")
    previous = replay(db, user, idempotency_key, body)
    if previous:
        return previous
    if recompute_risk(db, user.school_id, payload.student_id).severity == "Bajo":
        raise HTTPException(422, "Estas acciones requieren factores de acompañamiento activos.")
    staff = tenant_row(db, User, payload.assigned_id, user)
    if (
        not staff.active
        or staff.role not in {"preceptor", "directivo", "orientacion"}
        or payload.student_id not in student_ids(db, staff)
    ):
        raise HTTPException(403, "Responsable sin autorización para este alumno.")
    if payload.action == "conversacion" and staff.role != "preceptor":
        raise HTTPException(403, "La persona responsable debe ser preceptora.")
    if not set(payload.recipient_ids) <= set(family_ids(db, user, payload.student_id)):
        raise HTTPException(422, "Seleccione al alumno o sus tutores vinculados.")
    if payload.scheduled_at and (
        payload.scheduled_at.tzinfo is None or payload.scheduled_at <= now()
    ):
        raise HTTPException(422, "La cita debe ser futura e incluir zona horaria.")
    i = Intervention(
        school_id=user.school_id,
        author_id=user.id,
        created_at=now(),
        updated_at=now(),
        **payload.model_dump(),
    )
    db.add(i)
    db.flush()
    db.add(
        InterventionEvent(
            school_id=user.school_id,
            intervention_id=i.id,
            actor_id=user.id,
            before="",
            after="propuesta",
            note=i.reason,
            at=now(),
        )
    )
    audit(db, user, "proponer", "interventions", i.id)
    result = encode(i)
    remember(db, user, idempotency_key, body, result)
    return result


@router.patch("/interventions/{record_id}")
def transition(
    record_id: int,
    payload: InterventionEdit,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "preceptor", "directivo", "orientacion")
    i = tenant_row(db, Intervention, record_id, user, True)
    check_student(db, user, i.student_id)
    if i.action == "conversacion" and user.role != "preceptor":
        raise HTTPException(403, "Acción privada reservada a preceptoría.")
    if i.version != payload.version:
        raise HTTPException(409, "La acción cambió. Recargue.")
    transitions = {
        "propuesta": {"aprobada", "cancelada"},
        "aprobada": {"programada", "completada", "cancelada"},
        "programada": {"completada", "cancelada"},
        "completada": set(),
        "cancelada": set(),
    }
    if payload.status not in transitions[i.status]:
        raise HTTPException(409, "Transición no permitida; primero revise y apruebe la propuesta.")
    if payload.status == "programada" and (
        not payload.scheduled_at
        or payload.scheduled_at.tzinfo is None
        or payload.scheduled_at <= now()
    ):
        raise HTTPException(422, "Se requiere una cita futura con zona horaria.")
    before = i.status
    i.status = payload.status
    i.follow_up = payload.follow_up
    if payload.scheduled_at:
        i.scheduled_at = payload.scheduled_at
    changed(i)
    db.add(
        InterventionEvent(
            school_id=user.school_id,
            intervention_id=i.id,
            actor_id=user.id,
            before=before,
            after=i.status,
            note=payload.follow_up,
            at=now(),
        )
    )
    audit(db, user, "transicion", "interventions", i.id, {"before": before, "after": i.status})
    if i.status in {"aprobada", "programada"}:
        for recipient in i.recipient_ids:
            notify(
                db,
                user.school_id,
                recipient,
                "Comunicación de acompañamiento",
                f"Acción #{i.id}: {i.status}. "
                + (f"Cita: {i.scheduled_at.isoformat()}. " if i.scheduled_at else "")
                + "Consulte a la institución por los detalles.",
                user.id,
                True,
            )
    return encode(i)


@router.get("/messages")
def inbox(user=Depends(current_user), db=Depends(get_db, scope="function")):
    result = []
    for n in db.scalars(
        select(Notification)
        .where(
            Notification.school_id == user.school_id,
            or_(Notification.recipient_id == user.id, Notification.sender_id == user.id),
        )
        .order_by(Notification.id.desc())
        .limit(200)
    ):
        out = db.scalar(
            select(Outbox).where(Outbox.school_id == user.school_id, Outbox.notification_id == n.id)
        )
        result.append(
            {
                **encode(n),
                "recipient": db.get(User, n.recipient_id).name,
                "outbox": encode(out) if out and n.sender_id == user.id else None,
            }
        )
    return result


@router.post("/messages", status_code=201)
def message(
    payload: MessageIn,
    idempotency_key: str = Header(default=""),
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "preceptor", "directivo", "orientacion")
    body = payload.model_dump()
    previous = replay(db, user, idempotency_key, body)
    if previous:
        return previous
    if not set(payload.recipient_ids) <= {u.id for u in recipients(db, user)}:
        raise HTTPException(403, "Destinatarios fuera de su ámbito.")
    ids = [
        notify(db, user.school_id, r, payload.title, payload.body, user.id, payload.email).id
        for r in set(payload.recipient_ids)
    ]
    audit(
        db,
        user,
        "crear",
        "notifications",
        data={"notification_ids": ids, "email_queued": payload.email},
    )
    result = {
        "ids": ids,
        "message": "Comunicación guardada. Correo en cola."
        if payload.email
        else "Comunicación disponible en la bandeja interna.",
    }
    remember(db, user, idempotency_key, body, result)
    return result


@router.post("/messages/{record_id}/read")
def read(record_id: int, user=Depends(current_user), db=Depends(get_db, scope="function")):
    n = tenant_row(db, Notification, record_id, user)
    if n.recipient_id != user.id:
        raise HTTPException(403, "Solo el destinatario puede marcar lectura.")
    n.read = True
    return {"read": True}


@router.post("/outbox/{record_id}/retry")
def retry(record_id: int, user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "preceptor", "directivo", "orientacion")
    out = tenant_row(db, Outbox, record_id, user, True)
    n = tenant_row(db, Notification, out.notification_id, user)
    if n.sender_id != user.id:
        raise HTTPException(403, "Solo puede reintentar sus propios mensajes.")
    if out.status not in {"error", "fallido"}:
        raise HTTPException(409, "El mensaje no necesita reintento.")
    attempts = out.attempts
    out.status = "pendiente"
    out.attempts = 0
    out.next_attempt = real_now()
    out.error = None
    changed(out)
    audit(db, user, "reintentar", "notification_outbox", out.id, {"previous_attempts": attempts})
    return encode(out)


@router.get("/misconduct")
def misconduct(user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "docente", "preceptor", "directivo", "orientacion")
    return [
        {
            **encode(r, exclude=("evidence",)),
            "evidence": r.evidence
            if user.role in {"docente", "orientacion"}
            else "Evidencia reservada: coordine revisión con docente y gabinete.",
        }
        for r in db.scalars(
            select(DisciplinaryReport)
            .where(
                DisciplinaryReport.school_id == user.school_id,
                DisciplinaryReport.student_id.in_(student_ids(db, user)),
                DisciplinaryReport.expires >= local_now(school_for(db, user)).date(),
            )
            .order_by(DisciplinaryReport.id.desc())
        )
        if user.role != "docente" or r.teacher_id == user.id
    ]


@router.post("/misconduct", status_code=201)
def report(payload: MisconductIn, user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "docente")
    check_student(db, user, payload.student_id)
    school = school_for(db, user)
    r = DisciplinaryReport(
        school_id=user.school_id,
        teacher_id=user.id,
        created_at=now(),
        updated_at=now(),
        expires=local_now(school).date()
        + timedelta(days=int(school.policies.get("incident_retention_days", 90))),
        **payload.model_dump(),
    )
    db.add(r)
    db.flush()
    audit(db, user, "reportar", "disciplinary_reports", r.id, {"student_id": r.student_id})
    return encode(r, exclude=("evidence",))


@router.post("/misconduct/{record_id}/review")
def misconduct_review(
    record_id: int,
    payload: MisconductReview,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "docente", "preceptor", "directivo", "orientacion")
    r = tenant_row(db, DisciplinaryReport, record_id, user, True)
    check_student(db, user, r.student_id)
    if r.version != payload.version:
        raise HTTPException(409, "El reporte cambió.")
    if user.role == "docente" and (r.teacher_id != user.id or payload.status != "apelado"):
        raise HTTPException(403, "El docente puede apelar su propia revisión.")
    transitions = {
        "pendiente": {"confirmado", "rechazado"},
        "confirmado": {"apelado", "revocado"},
        "apelado": {"confirmado", "revocado"},
        "rechazado": set(),
        "revocado": set(),
    }
    if payload.status not in transitions[r.status]:
        raise HTTPException(409, "Transición no permitida.")
    school = school_for(db, user)
    if payload.apply_demo_adjustment and (
        not school.synthetic or not payload.resource_reviewed or payload.status != "confirmado"
    ):
        raise HTTPException(
            422, "El ajuste requiere confirmación sintética y revisión documentada de recursos."
        )
    before = {"status": r.status, "adjustment": r.adjustment}
    r.status = payload.status
    r.review_reason = payload.reason
    r.resource_reviewed = payload.resource_reviewed
    r.adjustment = (
        float(school.policies.get("classroom_adjustment", -0.5))
        if payload.apply_demo_adjustment
        else 0
    )
    changed(r)
    revision(db, user, r, before, {"status": r.status, "adjustment": r.adjustment}, payload.reason)
    notify(
        db,
        user.school_id,
        r.teacher_id,
        "Reporte revisado",
        f"Reporte #{r.id}: {r.status}. Consulte la decisión; puede apelar.",
        user.id,
    )
    return encode(r, exclude=("evidence",))


@router.get("/notices")
def notices(user=Depends(current_user), db=Depends(get_db, scope="function")):
    return [
        encode(n)
        for n in db.scalars(
            select(Notice).where(Notice.school_id == user.school_id).order_by(Notice.id.desc())
        )
    ]


@router.post("/notices", status_code=201)
def notice(payload: NoticeIn, user=Depends(current_user), db=Depends(get_db, scope="function")):
    check_school_management(db, user)
    require_role(user, "directivo")
    n = Notice(school_id=user.school_id, author_id=user.id, at=now(), **payload.model_dump())
    db.add(n)
    db.flush()
    audit(db, user, "publicar", "institutional_notices", n.id)
    return encode(n)


@router.get("/audit")
def audits(user=Depends(current_user), db=Depends(get_db, scope="function")):
    check_school_management(db, user)
    require_role(user, "admin", "directivo")
    return [
        encode(a)
        for a in db.scalars(
            select(AuditEvent)
            .where(AuditEvent.school_id == user.school_id)
            .order_by(AuditEvent.id.desc())
            .limit(200)
        )
    ]
