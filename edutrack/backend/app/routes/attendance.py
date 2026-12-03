from datetime import date
from fastapi import APIRouter, Depends, Header, HTTPException
from sqlalchemy import select
from ..db import get_db
from ..models import Course, User, AttendanceSession, AttendanceRecord
from ..config import now
from ..security import current_user, require_role, school_for, tenant_row
from ..policy import course_ids, check_course, roster, attendance_open, local_now
from ..services import (
    attendance_summary,
    encode,
    changed,
    revision,
    replay,
    remember,
    recompute_risk,
)
from ..schemas import AttendanceSave, CourseOut, CourseMetricOut

router = APIRouter()


@router.get("/courses", response_model=list[CourseOut])
def courses(user=Depends(current_user), db=Depends(get_db, scope="function")):
    return [
        encode(c)
        for c in db.scalars(
            select(Course)
            .where(Course.school_id == user.school_id, Course.id.in_(course_ids(db, user)))
            .order_by(Course.name)
        )
    ]


@router.get("/attendance/summary", response_model=list[CourseMetricOut])
def summaries(
    start: date | None = None,
    end: date | None = None,
    course_id: int | None = None,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "docente", "preceptor", "directivo")
    if start and end and start > end:
        raise HTTPException(422, "El rango de fechas no es válido.")
    ids = course_ids(db, user)
    if course_id is not None:
        check_course(db, user, course_id)
        ids = [course_id]
    school = school_for(db, user)
    return [
        {**encode(c), **attendance_summary(db, school, cid=c.id, start=start, end=end)}
        for c in db.scalars(
            select(Course)
            .where(Course.school_id == user.school_id, Course.id.in_(ids))
            .order_by(Course.name)
        )
    ]


@router.get("/attendance/{course_id}")
def session_view(
    course_id: int,
    day: date | None = None,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "preceptor", "directivo")
    check_course(db, user, course_id)
    school = school_for(db, user)
    day = day or local_now(school).date()
    session = db.scalar(
        select(AttendanceSession).where(
            AttendanceSession.school_id == user.school_id,
            AttendanceSession.course_id == course_id,
            AttendanceSession.day == day,
        )
    )
    records = (
        {
            r.student_id: r
            for r in db.scalars(
                select(AttendanceRecord).where(
                    AttendanceRecord.school_id == user.school_id,
                    AttendanceRecord.session_id == session.id,
                )
            )
        }
        if session
        else {}
    )
    ids = roster(db, user.school_id, course_id, day)
    is_open, cutoff = attendance_open(db, school, course_id, day)
    return {
        "id": session.id if session else None,
        "version": session.version if session else 0,
        "day": day,
        "course_id": course_id,
        "server_now": now(),
        "deadline": cutoff,
        "editable": is_open and user.role == "preceptor",
        "rows": [
            {
                "student_id": s.id,
                "name": s.name,
                "record": encode(records[s.id]) if s.id in records else None,
            }
            for s in db.scalars(
                select(User)
                .where(User.school_id == user.school_id, User.id.in_(ids))
                .order_by(User.name)
            )
        ],
    }


@router.put("/attendance/{course_id}")
def save(
    course_id: int,
    payload: AttendanceSave,
    idempotency_key: str = Header(default=""),
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "preceptor")
    check_course(db, user, course_id)
    tenant_row(db, Course, course_id, user, lock=True)
    school = school_for(db, user)
    day = local_now(school).date()
    body = {"course_id": course_id, "day": day.isoformat(), **payload.model_dump()}
    existing = replay(db, user, idempotency_key, body)
    if existing:
        return existing
    if not attendance_open(db, school, course_id, day)[0]:
        raise HTTPException(423, "La sesión está cerrada. Solicite una corrección excepcional.")
    ids = [r.student_id for r in payload.records]
    expected = set(roster(db, user.school_id, course_id, day))
    if len(ids) != len(set(ids)) or set(ids) != expected:
        raise HTTPException(422, "Complete exactamente una asistencia por alumno matriculado.")
    session = db.scalar(
        select(AttendanceSession)
        .where(
            AttendanceSession.school_id == user.school_id,
            AttendanceSession.course_id == course_id,
            AttendanceSession.day == day,
        )
        .with_for_update()
    )
    if payload.version != (session.version if session else 0):
        raise HTTPException(409, "Otra persona guardó cambios. Recargue la lista.")
    if not session:
        session = AttendanceSession(
            school_id=user.school_id,
            course_id=course_id,
            day=day,
            author_id=user.id,
            created_at=now(),
            updated_at=now(),
        )
        db.add(session)
        db.flush()
    else:
        changed(session)
    records = {
        r.student_id: r
        for r in db.scalars(
            select(AttendanceRecord).where(
                AttendanceRecord.school_id == user.school_id,
                AttendanceRecord.session_id == session.id,
            )
        )
    }
    for entry in payload.records:
        r = records.get(entry.student_id)
        before = {"status": r.status if r else None}
        if r:
            r.status = entry.status
            changed(r)
        else:
            r = AttendanceRecord(
                school_id=user.school_id,
                session_id=session.id,
                student_id=entry.student_id,
                author_id=user.id,
                status=entry.status,
                created_at=now(),
                updated_at=now(),
            )
            db.add(r)
            db.flush()
        revision(db, user, r, before, {"status": r.status}, payload.reason)
    db.flush()
    for sid in ids:
        recompute_risk(db, user.school_id, sid)
    result = {"session_id": session.id, "version": session.version, "saved": len(ids)}
    remember(db, user, idempotency_key, body, result)
    return result


@router.get("/attendance/{course_id}/history")
def history(
    course_id: int,
    start: date | None = None,
    end: date | None = None,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    require_role(user, "preceptor", "directivo", "docente")
    check_course(db, user, course_id)
    school = school_for(db, user)
    q = select(AttendanceSession).where(
        AttendanceSession.school_id == user.school_id, AttendanceSession.course_id == course_id
    )
    if start:
        q = q.where(AttendanceSession.day >= start)
    if end:
        q = q.where(AttendanceSession.day <= end)
    return [
        {**encode(s), **attendance_summary(db, school, cid=course_id, start=s.day, end=s.day)}
        for s in db.scalars(q.order_by(AttendanceSession.day.desc()))
    ]
