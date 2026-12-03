from datetime import date
from typing import Literal
from pydantic import Field
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from ..db import get_db
from ..models import (
    User,
    RoleAssignment,
    TeacherAssignment,
    SupportGrant,
    Subject,
    Term,
    CourseSchedule,
    CalendarException,
)
from ..security import current_user, require_role, tenant_row, passwords, school_for
from ..policy import check_course, check_student, local_now, student_ids, check_school_management
from ..services import audit, encode, recompute_risk
from ..schemas import Strict

router = APIRouter()


class AccountIn(Strict):
    username: str = Field(pattern=r"^[a-z0-9_]{3,40}$")
    name: str = Field(min_length=3, max_length=100)
    role: Literal["docente", "preceptor", "directivo", "orientacion", "admin"]
    password: str = Field(min_length=12, max_length=128)


class AssignIn(Strict):
    course_id: int
    subject_id: int | None = None
    term_id: int | None = None
    reason: str = Field(min_length=10, max_length=500)


class GrantIn(Strict):
    student_id: int
    expires: date
    purpose: str = Field(min_length=10, max_length=500)


class PolicyIn(Strict):
    note_edit_business_days: int = Field(ge=1, le=10)
    feedback_min_sample: int = Field(ge=5, le=30)
    grade_low: float = Field(ge=1, le=10)
    attendance_low: float = Field(ge=0, le=100)
    missing_work_low: int = Field(ge=1, le=20)
    reason: str = Field(min_length=10, max_length=500)


@router.get("/accounts")
def accounts(user=Depends(current_user), db=Depends(get_db, scope="function")):
    check_school_management(db, user)
    require_role(user, "admin", "directivo")
    return [
        encode(u, exclude=("password_hash", "email", "zone"))
        for u in db.scalars(
            select(User)
            .where(User.school_id == user.school_id, User.role != "alumno")
            .order_by(User.id)
        )
    ]


@router.post("/accounts", status_code=201)
def create(payload: AccountIn, user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "admin")
    u = User(
        school_id=user.school_id,
        username=payload.username,
        name=payload.name,
        role=payload.role,
        email=payload.username + "@school.invalid",
        password_hash=passwords.hash(payload.password),
        active=payload.role == "admin",
    )
    db.add(u)
    db.flush()
    audit(db, user, "crear_cuenta", "users", u.id, {"role": u.role, "active": u.active})
    return {"id": u.id, "active": u.active}


@router.post("/accounts/{record_id}/disable")
def disable(record_id: int, user=Depends(current_user), db=Depends(get_db, scope="function")):
    require_role(user, "admin")
    u = tenant_row(db, User, record_id, user)
    if u.id == user.id:
        raise HTTPException(422, "No puede desactivar su propia cuenta.")
    u.active = False
    audit(db, user, "desactivar_cuenta", "users", u.id)
    return {"active": False}


@router.get("/school/config")
def config(user=Depends(current_user), db=Depends(get_db, scope="function")):
    check_school_management(db, user)
    require_role(user, "admin", "directivo")
    return {
        "policies": school_for(db, user).policies,
        **{
            name: [
                encode(x)
                for x in db.scalars(select(model).where(model.school_id == user.school_id))
            ]
            for name, model in [
                ("subjects", Subject),
                ("terms", Term),
                ("assignments", RoleAssignment),
                ("teacher_assignments", TeacherAssignment),
                ("support_grants", SupportGrant),
                ("schedules", CourseSchedule),
                ("calendar", CalendarException),
            ]
        },
    }


@router.patch("/school/policies")
def policies(payload: PolicyIn, user=Depends(current_user), db=Depends(get_db, scope="function")):
    check_school_management(db, user)
    require_role(user, "directivo")
    school = school_for(db, user)
    data = payload.model_dump(exclude={"reason"})
    school.policies = {**school.policies, **data}
    audit(db, user, "politica", "schools", school.id, {"values": data, "reason": payload.reason})
    db.flush()
    for sid in student_ids(db, user):
        recompute_risk(db, user.school_id, sid)
    return school.policies


@router.post("/accounts/{record_id}/assignments")
def assign(
    record_id: int,
    payload: AssignIn,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "directivo")
    u = tenant_row(db, User, record_id, user)
    check_course(db, user, payload.course_id)
    if u.role not in {"preceptor", "docente", "directivo"}:
        raise HTTPException(422, "Este rol requiere otra autorización.")
    if u.role == "docente":
        if not payload.subject_id or not payload.term_id:
            raise HTTPException(422, "Seleccione materia y período.")
        tenant_row(db, Subject, payload.subject_id, user)
        tenant_row(db, Term, payload.term_id, user)
        db.add(
            TeacherAssignment(
                school_id=user.school_id,
                teacher_id=u.id,
                course_id=payload.course_id,
                subject_id=payload.subject_id,
                term_id=payload.term_id,
            )
        )
    else:
        db.add(
            RoleAssignment(
                school_id=user.school_id, user_id=u.id, role=u.role, course_id=payload.course_id
            )
        )
    u.active = True
    audit(
        db,
        user,
        "asignar_ambito",
        "users",
        u.id,
        {"course_id": payload.course_id, "reason": payload.reason},
    )
    return {"active": True}


@router.post("/accounts/{record_id}/support-grants")
def grant(
    record_id: int,
    payload: GrantIn,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "directivo")
    u = tenant_row(db, User, record_id, user)
    check_student(db, user, payload.student_id)
    if u.role != "orientacion" or payload.expires <= local_now(school_for(db, user)).date():
        raise HTTPException(422, "Seleccione orientación y un vencimiento futuro.")
    db.add(SupportGrant(school_id=user.school_id, staff_id=u.id, **payload.model_dump()))
    u.active = True
    audit(
        db,
        user,
        "autorizar_apoyo",
        "users",
        u.id,
        {"student_id": payload.student_id, "expires": str(payload.expires)},
    )
    return {"active": True}


class RevokeIn(Strict):
    reason: str = Field(min_length=10, max_length=500)


@router.post("/school/grants/{kind}/{record_id}/revoke")
def revoke(
    kind: str,
    record_id: int,
    payload: RevokeIn,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "directivo")
    model = {"course": RoleAssignment, "teaching": TeacherAssignment, "support": SupportGrant}.get(
        kind
    )
    if not model:
        raise HTTPException(404, "Tipo no disponible.")
    row = tenant_row(db, model, record_id, user)
    if kind == "support":
        check_student(db, user, row.student_id)
    elif row.course_id is None:
        raise HTTPException(403, "La autorización global requiere revisión del operador.")
    else:
        check_course(db, user, row.course_id)
    before = encode(row)
    db.delete(row)
    audit(
        db,
        user,
        "revocar",
        model.__tablename__,
        record_id,
        {"before": before, "reason": payload.reason},
    )
    return {"revoked": True}
