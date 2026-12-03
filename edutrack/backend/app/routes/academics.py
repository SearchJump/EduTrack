from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from ..db import get_db
from ..models import (
    User,
    Course,
    Enrollment,
    Assessment,
    Grade,
    TeacherNote,
    Assignment,
    Submission,
    AttendanceRecord,
    AttendanceSession,
    Correction,
    Revision,
    Alert,
    Subject,
    Intervention,
)
from ..security import current_user, require_role, school_for, tenant_row
from ..policy import (
    student_ids,
    check_student,
    check_course,
    check_teaching,
    local_now,
    note_deadline,
    check_edit,
    roster,
    teaching,
)
from ..services import (
    encode,
    attendance_rows,
    attendance_summary,
    pending_work,
    recompute_risk,
    changed,
    revision,
    audit,
    notify,
)
from ..schemas import (
    GradeIn,
    GradeEdit,
    NoteIn,
    NoteEdit,
    AssessmentIn,
    AssignmentIn,
    SubmissionIn,
    DueEdit,
    CorrectionIn,
    ReviewIn,
)
from ..config import now

router = APIRouter()


def brief(db, user, s):
    e = db.scalar(
        select(Enrollment)
        .where(Enrollment.school_id == user.school_id, Enrollment.student_id == s.id)
        .order_by(Enrollment.id.desc())
    )
    c = db.get(Course, e.course_id) if e else None
    return {
        "id": s.id,
        "name": s.name,
        "course_id": c.id if c else None,
        "course": c.name if c else "",
        "risk": encode(recompute_risk(db, user.school_id, s.id)),
    }


@router.get("/students")
def students(
    course_id: int | None = None,
    severity: str | None = None,
    start: date | None = None,
    end: date | None = None,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    ids = student_ids(db, user)
    if course_id is not None:
        check_course(db, user, course_id)
        ids = list(
            db.scalars(
                select(Enrollment.student_id).where(
                    Enrollment.school_id == user.school_id,
                    Enrollment.student_id.in_(ids),
                    Enrollment.course_id == course_id,
                )
            )
        )
    result = [
        brief(db, user, s)
        for s in db.scalars(
            select(User)
            .where(User.school_id == user.school_id, User.id.in_(ids))
            .order_by(User.name)
        )
    ]
    return [
        s
        for s in result
        if (not severity or s["risk"]["severity"] == severity)
        and (not start or s["risk"]["calculated_at"][:10] >= start.isoformat())
        and (not end or s["risk"]["calculated_at"][:10] <= end.isoformat())
    ]


def visible_note(row, user):
    return row.visibility == "familia" or row.author_id == user.id


@router.get("/students/{student_id}")
def profile(student_id: int, user=Depends(current_user), db=Depends(get_db, scope="function")):
    check_student(db, user, student_id)
    s = tenant_row(db, User, student_id, user)
    school = school_for(db, user)
    today = local_now(school).date()
    grades = []
    for g in db.scalars(
        select(Grade)
        .where(Grade.school_id == user.school_id, Grade.student_id == student_id)
        .order_by(Grade.created_at, Grade.id)
    ):
        if user.role == "docente" and g.author_id != user.id:
            continue
        a = db.get(Assessment, g.assessment_id)
        grades.append(
            {
                **encode(g),
                "title": a.title,
                "subject_id": a.subject_id,
                "subject": db.get(Subject, a.subject_id).name,
                "editable": user.role == "docente"
                and g.author_id == user.id
                and now() < note_deadline(db, school, g.created_at),
            }
        )
    notes = [
        {
            **encode(n),
            "author": db.get(User, n.author_id).name,
            "editable": user.role == "docente"
            and n.author_id == user.id
            and now() < note_deadline(db, school, n.created_at),
        }
        for n in db.scalars(
            select(TeacherNote)
            .where(TeacherNote.school_id == user.school_id, TeacherNote.student_id == student_id)
            .order_by(TeacherNote.id.desc())
        )
        if visible_note(n, user) and (user.role != "docente" or n.author_id == user.id)
    ]
    work = [
        w
        for w in pending_work(db, user.school_id, student_id, today)
        if user.role != "docente" or w["teacher_id"] == user.id
    ]
    records = [
        {**encode(r), "day": session.day.isoformat()}
        for r, session in attendance_rows(db, user.school_id, sid=student_id)
    ]
    formal = []
    if user.role in {"preceptor", "directivo", "orientacion", "alumno", "tutor"}:
        formal = [
            {
                "id": i.id,
                "title": "Acta / llamado de atención",
                "text": i.follow_up,
                "at": i.updated_at.isoformat(),
                "source": "Intervención institucional revisada",
            }
            for i in db.scalars(
                select(Intervention).where(
                    Intervention.school_id == user.school_id,
                    Intervention.student_id == student_id,
                    Intervention.action == "aviso",
                    Intervention.status == "completada",
                )
            )
        ]
    averages = [
        {
            "subject": name,
            "average": round(
                sum(g["value"] for g in grades if g["subject"] == name)
                / sum(g["subject"] == name for g in grades),
                2,
            ),
        }
        for name in sorted({g["subject"] for g in grades})
    ]
    return {
        **brief(db, user, s),
        "grades": grades,
        "subject_averages": averages,
        "notes": notes,
        "work": work,
        "attendance": records,
        "attendance_summary": attendance_summary(db, school, sid=student_id),
        "history": formal,
        "recommendation": "Revise los factores con el alumno y acuerde apoyos concretos. Esta regla no predice abandono ni decide sanciones.",
    }


@router.get("/teaching")
def my_teaching(user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "docente")
    return [
        {
            "id": a.id,
            "course_id": a.course_id,
            "course": db.get(Course, a.course_id).name,
            "subject_id": a.subject_id,
            "subject": db.get(Subject, a.subject_id).name,
            "assessments": [
                encode(x)
                for x in db.scalars(
                    select(Assessment).where(
                        Assessment.school_id == user.school_id,
                        Assessment.teacher_id == user.id,
                        Assessment.course_id == a.course_id,
                        Assessment.subject_id == a.subject_id,
                    )
                )
            ],
        }
        for a in teaching(db, user)
    ]


@router.post("/assessments", status_code=201)
def assessment(
    payload: AssessmentIn, user=Depends(current_user), db=Depends(get_db, scope="function")
):
    check_teaching(db, user, payload.course_id, payload.subject_id)
    r = Assessment(
        school_id=user.school_id,
        teacher_id=user.id,
        created_at=now(),
        updated_at=now(),
        **payload.model_dump(),
    )
    db.add(r)
    db.flush()
    audit(db, user, "crear", "assessments", r.id)
    return encode(r)


@router.post("/grades", status_code=201)
def grade(payload: GradeIn, user=Depends(current_user), db=Depends(get_db, scope="function")):
    a = tenant_row(db, Assessment, payload.assessment_id, user)
    check_teaching(db, user, a.course_id, a.subject_id)
    if a.teacher_id != user.id or payload.student_id not in roster(
        db, user.school_id, a.course_id, a.day
    ):
        raise HTTPException(403, "Evaluación o alumno fuera de su asignación.")
    r = Grade(
        school_id=user.school_id,
        author_id=user.id,
        created_at=now(),
        updated_at=now(),
        **payload.model_dump(),
    )
    db.add(r)
    db.flush()
    revision(db, user, r, {}, {"value": r.value}, "Calificación inicial")
    recompute_risk(db, user.school_id, r.student_id)
    return encode(r)


@router.patch("/grades/{record_id}")
def edit_grade(
    record_id: int,
    payload: GradeEdit,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    r = tenant_row(db, Grade, record_id, user, True)
    a = tenant_row(db, Assessment, r.assessment_id, user)
    check_teaching(db, user, a.course_id, a.subject_id)
    check_edit(db, user, r, payload.version)
    before = {"value": r.value}
    r.value = payload.value
    changed(r)
    revision(db, user, r, before, {"value": r.value}, payload.reason)
    db.flush()
    recompute_risk(db, user.school_id, r.student_id)
    return encode(r)


@router.post("/notes", status_code=201)
def note(payload: NoteIn, user=Depends(current_user), db=Depends(get_db, scope="function")):
    check_teaching(db, user, payload.course_id)
    if payload.student_id not in roster(
        db, user.school_id, payload.course_id, local_now(school_for(db, user)).date()
    ):
        raise HTTPException(403, "Alumno no matriculado en ese curso.")
    r = TeacherNote(
        school_id=user.school_id,
        author_id=user.id,
        created_at=now(),
        updated_at=now(),
        **payload.model_dump(),
    )
    db.add(r)
    db.flush()
    revision(db, user, r, {}, {"text": r.text}, "Nota inicial")
    return encode(r)


@router.patch("/notes/{record_id}")
def edit_note(
    record_id: int,
    payload: NoteEdit,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    r = tenant_row(db, TeacherNote, record_id, user, True)
    check_teaching(db, user, r.course_id)
    check_edit(db, user, r, payload.version)
    before = {"text": r.text}
    r.text = payload.text
    changed(r)
    revision(db, user, r, before, {"text": r.text}, payload.reason)
    return encode(r)


@router.post("/assignments", status_code=201)
def assignment(
    payload: AssignmentIn, user=Depends(current_user), db=Depends(get_db, scope="function")
):
    check_teaching(db, user, payload.course_id, payload.subject_id)
    r = Assignment(
        school_id=user.school_id,
        teacher_id=user.id,
        created_at=now(),
        updated_at=now(),
        **payload.model_dump(),
    )
    db.add(r)
    db.flush()
    ids = roster(db, user.school_id, r.course_id, local_now(school_for(db, user)).date())
    for sid in ids:
        db.add(
            Submission(
                school_id=user.school_id,
                assignment_id=r.id,
                student_id=sid,
                created_at=now(),
                updated_at=now(),
            )
        )
    db.flush()
    audit(db, user, "crear", "assignments", r.id)
    for sid in ids:
        recompute_risk(db, user.school_id, sid)
    return encode(r)


@router.patch("/assignments/{record_id}")
def due(
    record_id: int,
    payload: DueEdit,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    r = tenant_row(db, Assignment, record_id, user, True)
    check_teaching(db, user, r.course_id, r.subject_id)
    if r.teacher_id != user.id:
        raise HTTPException(403, "TP de otro docente.")
    if r.version != payload.version:
        raise HTTPException(409, "El TP cambió. Recargue.")
    before = {"due": r.due.isoformat()}
    r.due = payload.due
    changed(r)
    revision(db, user, r, before, {"due": r.due.isoformat()}, payload.reason)
    db.flush()
    for sid in db.scalars(
        select(Submission.student_id).where(
            Submission.school_id == user.school_id, Submission.assignment_id == r.id
        )
    ):
        recompute_risk(db, user.school_id, sid)
    return encode(r)


@router.patch("/submissions/{record_id}")
def submitted(
    record_id: int,
    payload: SubmissionIn,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    r = tenant_row(db, Submission, record_id, user, True)
    a = tenant_row(db, Assignment, r.assignment_id, user)
    check_teaching(db, user, a.course_id, a.subject_id)
    if a.teacher_id != user.id:
        raise HTTPException(403, "TP de otro docente.")
    if r.version != payload.version:
        raise HTTPException(409, "La entrega cambió. Recargue.")
    before = {"status": r.status}
    r.status = payload.status
    r.submitted_at = now() if r.status == "presentado" else None
    changed(r)
    revision(db, user, r, before, {"status": r.status}, "Confirmación de entrega")
    db.flush()
    recompute_risk(db, user.school_id, r.student_id)
    return encode(r)


TARGETS = {"grade": Grade, "note": TeacherNote, "attendance": AttendanceRecord}


def correction_target(db, user, kind, rid, lock=False, review=None):
    if kind not in TARGETS:
        raise HTTPException(404, "Tipo de registro desconocido.")
    row = tenant_row(db, TARGETS[kind], rid, user, lock)
    check_student(db, user, row.student_id)
    explicit = (
        review is not None and review.reviewer_id == user.id and review.reporter_id == row.author_id
    )
    if kind == "note" and not visible_note(row, user) and not explicit:
        raise HTTPException(403, "Nota privada del autor.")
    if user.role == "docente" and kind in {"note", "grade"} and row.author_id != user.id:
        raise HTTPException(403, "Registro de otro docente.")
    return row


def proposed(kind, value):
    valid = False
    if kind == "grade":
        valid = (
            set(value) == {"value"}
            and not isinstance(value["value"], bool)
            and isinstance(value["value"], (int, float))
            and 1 <= value["value"] <= 10
        )
    if kind == "note":
        valid = (
            set(value) == {"text"}
            and isinstance(value["text"], str)
            and 3 <= len(value["text"].strip()) <= 2000
        )
    if kind == "attendance":
        valid = set(value) == {"status"} and value["status"] in {
            "presente",
            "ausente",
            "tarde",
            "justificado",
        }
    if not valid:
        raise HTTPException(422, "Valor propuesto no válido para el registro.")
    return value


@router.post("/corrections", status_code=201)
def request_correction(
    payload: CorrectionIn, user=Depends(current_user), db=Depends(get_db, scope="function")
):
    require_role(user, "alumno", "tutor", "docente", "preceptor")
    r = correction_target(db, user, payload.record_type, payload.record_id)
    if user.role == "docente" and (payload.record_type == "attendance" or r.author_id != user.id):
        raise HTTPException(403, "Solo puede reportar sus propias notas o calificaciones.")
    if user.role == "preceptor" and (payload.record_type != "attendance" or r.author_id != user.id):
        raise HTTPException(403, "Solo puede reportar su propia asistencia.")
    if user.role in {"alumno", "tutor"} and payload.record_type == "note":
        raise HTTPException(403, "Solicite una corrección de calificación o asistencia.")
    reviewer = next(
        (
            u
            for u in db.scalars(
                select(User)
                .where(
                    User.school_id == user.school_id,
                    User.role == "directivo",
                    User.active.is_(True),
                )
                .order_by(User.id)
            )
            if r.student_id in student_ids(db, u)
        ),
        None,
    )
    if reviewer is None:
        raise HTTPException(409, "No hay un directivo asignado para revisar este dato.")
    c = Correction(
        school_id=user.school_id,
        reporter_id=user.id,
        reviewer_id=reviewer.id,
        student_id=r.student_id,
        record_type=payload.record_type,
        record_id=r.id,
        target_version=r.version,
        reason=payload.reason,
        proposal=proposed(payload.record_type, payload.proposal),
        created_at=now(),
        updated_at=now(),
    )
    db.add(c)
    db.flush()
    audit(db, user, "solicitar", "correction_requests", c.id)
    notify(
        db,
        user.school_id,
        reviewer.id,
        "Solicitud de corrección",
        f"Revisar solicitud #{c.id}.",
        user.id,
    )
    return encode(c)


@router.get("/corrections")
def corrections(user=Depends(current_user), db=Depends(get_db, scope="function")):
    q = select(Correction).where(Correction.school_id == user.school_id)
    q = (
        q.where(Correction.reviewer_id == user.id, Correction.student_id.in_(student_ids(db, user)))
        if user.role == "directivo"
        else q.where(Correction.reporter_id == user.id)
    )
    result = []
    for c in db.scalars(q.order_by(Correction.id.desc())):
        target = tenant_row(db, TARGETS[c.record_type], c.record_id, user)
        field = {"grade": "value", "note": "text", "attendance": "status"}[c.record_type]
        result.append(
            {
                **encode(c),
                "original": {field: getattr(target, field)},
                "current_version": target.version,
            }
        )
    return result


@router.post("/corrections/{record_id}/review")
def review(
    record_id: int,
    payload: ReviewIn,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "directivo")
    c = tenant_row(db, Correction, record_id, user, True)
    check_student(db, user, c.student_id)
    if c.reviewer_id != user.id:
        raise HTTPException(403, "Solicitud asignada a otro revisor.")
    if c.status != "pendiente" or c.version != payload.version:
        raise HTTPException(409, "La solicitud ya fue revisada o cambió.")
    r = correction_target(db, user, c.record_type, c.record_id, True, c)
    if payload.approve:
        if r.version != c.target_version:
            raise HTTPException(
                409, "El original cambió. Rechace esta solicitud y solicite una nueva revisión."
            )
        proposal = proposed(c.record_type, c.proposal)
        before = {k: getattr(r, k) for k in proposal}
        for k, v in proposal.items():
            setattr(r, k, v)
        changed(r)
        revision(db, user, r, before, proposal, f"Corrección #{c.id}: {payload.reason}")
        if c.record_type == "attendance":
            changed(tenant_row(db, AttendanceSession, r.session_id, user, True))
    c.status = "aprobada" if payload.approve else "rechazada"
    c.decision_reason = payload.reason
    changed(c)
    audit(db, user, "revisar", "correction_requests", c.id, {"status": c.status})
    db.flush()
    recompute_risk(db, user.school_id, c.student_id)
    notify(
        db,
        user.school_id,
        c.reporter_id,
        "Corrección revisada",
        f"Solicitud #{c.id}: {c.status}. Consulte la decisión.",
        user.id,
    )
    return encode(c)


@router.get("/records/{kind}/{record_id}/history")
def record_history(
    kind: str, record_id: int, user=Depends(current_user), db=Depends(get_db, scope="function")
):
    r = correction_target(db, user, kind, record_id)
    return [
        encode(v)
        for v in db.scalars(
            select(Revision)
            .where(
                Revision.school_id == user.school_id,
                Revision.record_type == r.__tablename__,
                Revision.record_id == r.id,
            )
            .order_by(Revision.id)
        )
    ]


@router.get("/alerts")
def alerts(user=Depends(current_user), db=Depends(get_db, scope="function")):
    return [
        encode(a)
        for a in db.scalars(
            select(Alert).where(
                Alert.school_id == user.school_id,
                Alert.student_id.in_(student_ids(db, user)),
                Alert.active.is_(True),
            )
        )
    ]


@router.post("/alerts/{record_id}/acknowledge")
def acknowledge(record_id: int, user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "preceptor", "directivo", "orientacion")
    a = tenant_row(db, Alert, record_id, user, True)
    check_student(db, user, a.student_id)
    a.acknowledged_by = user.id
    changed(a)
    audit(db, user, "reconocer", "alerts", a.id)
    return encode(a)
