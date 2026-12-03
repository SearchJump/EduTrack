import secrets
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select, func
from ..db import get_db
from ..models import (
    EvaluationEligibility,
    TeacherEvaluation,
    TeacherResponse,
    TeacherAssignment,
    Course,
    User,
    Term,
    RoleAssignment,
    DisciplinaryReport,
)
from ..security import current_user, require_role, school_for, tenant_row
from ..policy import course_ids, check_teaching, local_now, roster
from ..services import encode, audit
from ..schemas import EvaluationIn, ResponseIn, ModerateIn
from ..config import now

router = APIRouter()


def moderator(db, user, cid=None):
    return any(
        g.course_id is None or g.course_id == cid
        for g in db.scalars(
            select(RoleAssignment).where(
                RoleAssignment.school_id == user.school_id,
                RoleAssignment.user_id == user.id,
                RoleAssignment.role == "moderador",
            )
        )
    )


def ratings(db, school, tid, cid, term):
    return list(
        db.scalars(
            select(TeacherEvaluation).where(
                TeacherEvaluation.school_id == school,
                TeacherEvaluation.teacher_id == tid,
                TeacherEvaluation.course_id == cid,
                TeacherEvaluation.term_id == term,
            )
        )
    )


def minimum(db, user):
    return max(5, int(school_for(db, user).policies.get("feedback_min_sample", 5)))


def responses(db, school, tid, cid, term):
    return [
        {"id": r.id, "text": r.text}
        for r in db.scalars(
            select(TeacherResponse).where(
                TeacherResponse.school_id == school,
                TeacherResponse.teacher_id == tid,
                TeacherResponse.course_id == cid,
                TeacherResponse.term_id == term,
                TeacherResponse.status == "aprobada",
            )
        )
    ]


@router.get("/evaluations/eligibility")
def eligible(user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "alumno")
    today = local_now(school_for(db, user)).date()
    result = []
    for e in db.scalars(
        select(EvaluationEligibility).where(
            EvaluationEligibility.school_id == user.school_id,
            EvaluationEligibility.student_id == user.id,
        )
    ):
        term = db.get(Term, e.term_id)
        assigned = db.scalar(
            select(TeacherAssignment).where(
                TeacherAssignment.school_id == user.school_id,
                TeacherAssignment.teacher_id == e.teacher_id,
                TeacherAssignment.course_id == e.course_id,
                TeacherAssignment.term_id == e.term_id,
            )
        )
        if (
            assigned
            and term.starts <= today <= term.ends
            and user.id in roster(db, user.school_id, e.course_id, today)
        ):
            result.append(
                {
                    **encode(e),
                    "teacher": db.get(User, e.teacher_id).name,
                    "course": db.get(Course, e.course_id).name,
                    "term": term.name,
                    "responses": responses(db, user.school_id, e.teacher_id, e.course_id, e.term_id)
                    if len(ratings(db, user.school_id, e.teacher_id, e.course_id, e.term_id))
                    >= minimum(db, user)
                    else [],
                }
            )
    return result


@router.post("/evaluations", status_code=201)
def evaluate(
    payload: EvaluationIn, user=Depends(current_user), db=Depends(get_db, scope="function")
):
    require_role(user, "alumno")
    e = tenant_row(db, EvaluationEligibility, payload.eligibility_id, user, True)
    if e.student_id != user.id:
        raise HTTPException(404, "Evaluación no disponible.")
    if not any(x["id"] == e.id for x in eligible(user, db)):
        raise HTTPException(403, "No existe asignación vigente para esta evaluación.")
    if e.used:
        raise HTTPException(409, "Ya envió la evaluación de este docente, curso y período.")
    e.used = True
    db.add(
        TeacherEvaluation(
            school_id=user.school_id,
            teacher_id=e.teacher_id,
            course_id=e.course_id,
            term_id=e.term_id,
            score=payload.score,
            comment=payload.comment,
            moderation="pendiente" if payload.comment else "sin_comentario",
        )
    )
    # No respondent, IP, answer timestamp, audit linkage or answer ID in receipt.
    return {
        "receipt": secrets.token_urlsafe(16),
        "message": "Evaluación registrada. El comentario requiere revisión de privacidad.",
    }


@router.get("/feedback")
def feedback(
    course_id: int | None = None,
    term_id: int | None = None,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "docente", "preceptor", "directivo")
    ids = course_ids(db, user)
    if course_id is not None:
        if course_id not in ids:
            raise HTTPException(404, "Curso no disponible.")
        ids = [course_id]
    q = select(TeacherAssignment).where(
        TeacherAssignment.school_id == user.school_id, TeacherAssignment.course_id.in_(ids)
    )
    if user.role == "docente":
        q = q.where(TeacherAssignment.teacher_id == user.id)
    if term_id:
        q = q.where(TeacherAssignment.term_id == term_id)
    groups = {}
    min_sample = minimum(db, user)
    for a in db.scalars(q.order_by(TeacherAssignment.id)):
        key = (a.teacher_id, a.course_id, a.term_id)
        if key in groups:
            continue
        values = ratings(db, user.school_id, *key)
        small = len(values) < min_sample
        groups[key] = {
            "teacher_id": a.teacher_id,
            "teacher": db.get(User, a.teacher_id).name,
            "course_id": a.course_id,
            "course": db.get(Course, a.course_id).name,
            "term_id": a.term_id,
            "term": db.get(Term, a.term_id).name,
            "sample": None if small else len(values),
            "minimum": min_sample,
            "suppressed": small,
            "score": None if small else round(sum(v.score for v in values) / len(values), 2),
            "comments": []
            if small or user.role == "preceptor"
            else [
                v.approved_comment
                for v in values
                if v.moderation == "aprobado" and v.approved_comment
            ],
            "responses": []
            if small or user.role == "preceptor"
            else responses(db, user.school_id, *key),
        }
    adjustment = (
        db.scalar(
            select(func.coalesce(func.sum(DisciplinaryReport.adjustment), 0)).where(
                DisciplinaryReport.school_id == user.school_id,
                DisciplinaryReport.teacher_id == user.id,
                DisciplinaryReport.status == "confirmado",
                DisciplinaryReport.expires >= local_now(school_for(db, user)).date(),
            )
        )
        if user.role == "docente"
        else 0
    )
    return {
        "groups": list(groups.values()),
        "classroom_adjustment": adjustment,
        "can_moderate": moderator(db, user),
        "privacy": "Un envío por alumno, docente, curso y período. Se publican grupos de al menos cinco respuestas. No incluyas nombres ni detalles identificatorios. No prometemos anonimato absoluto.",
    }


@router.post("/feedback/responses", status_code=201)
def respond(payload: ResponseIn, user=Depends(current_user), db=Depends(get_db, scope="function")):
    check_teaching(db, user, payload.course_id)
    groups = feedback(payload.course_id, payload.term_id, user, db)["groups"]
    if not groups or groups[0]["suppressed"]:
        raise HTTPException(403, "No se alcanzó el umbral de privacidad.")
    r = TeacherResponse(
        school_id=user.school_id,
        teacher_id=user.id,
        created_at=now(),
        updated_at=now(),
        **payload.model_dump(),
    )
    db.add(r)
    db.flush()
    audit(db, user, "responder", "teacher_responses", r.id)
    return encode(r)


@router.get("/feedback/moderation")
def queue(user=Depends(current_user), db=Depends(get_db, scope="function")):
    if not moderator(db, user):
        raise HTTPException(403, "Requiere permiso explícito de moderación de privacidad.")
    return {
        "comments": [
            encode(r, exclude=("score",))
            for r in db.scalars(
                select(TeacherEvaluation).where(
                    TeacherEvaluation.school_id == user.school_id,
                    TeacherEvaluation.moderation == "pendiente",
                )
            )
            if moderator(db, user, r.course_id)
        ],
        "responses": [
            encode(r)
            for r in db.scalars(
                select(TeacherResponse).where(
                    TeacherResponse.school_id == user.school_id,
                    TeacherResponse.status == "pendiente",
                )
            )
            if moderator(db, user, r.course_id)
        ],
    }


@router.post("/feedback/moderation/{kind}/{record_id}")
def moderate(
    kind: str,
    record_id: int,
    payload: ModerateIn,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    if kind not in {"comment", "response"}:
        raise HTTPException(404, "Tipo no disponible.")
    r = tenant_row(
        db, TeacherEvaluation if kind == "comment" else TeacherResponse, record_id, user, True
    )
    if not moderator(db, user, r.course_id):
        raise HTTPException(403, "Sin autorización para moderar este curso.")
    if (r.moderation if kind == "comment" else r.status) != "pendiente":
        raise HTTPException(409, "El texto ya fue revisado.")
    if payload.approve and len(payload.screened_text.strip()) < 3:
        raise HTTPException(422, "Revise el texto antes de aprobar.")
    if kind == "comment":
        r.moderation = "aprobado" if payload.approve else "rechazado"
        r.approved_comment = payload.screened_text if payload.approve else ""
    else:
        r.status = "aprobada" if payload.approve else "rechazada"
        r.text = payload.screened_text if payload.approve else "[No publicada]"
    audit(db, user, "moderar", r.__tablename__, r.id, {"approved": payload.approve})
    return {"reviewed": True}
