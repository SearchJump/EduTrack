from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from fastapi import HTTPException
from sqlalchemy import select, or_
from .models import (
    School,
    Term,
    TeacherAssignment,
    RoleAssignment,
    Course,
    GuardianLink,
    SupportGrant,
    Enrollment,
    CourseSchedule,
    CalendarException,
)
from .config import now
from .security import tenant_row


def local_now(school):
    return now().astimezone(ZoneInfo(school.timezone))


def linked_ids(db, user):
    if user.role == "alumno":
        return [user.id]
    if user.role == "tutor":
        return list(
            db.scalars(
                select(GuardianLink.student_id).where(
                    GuardianLink.school_id == user.school_id, GuardianLink.guardian_id == user.id
                )
            )
        )
    if user.role == "orientacion":
        return list(
            db.scalars(
                select(SupportGrant.student_id).where(
                    SupportGrant.school_id == user.school_id,
                    SupportGrant.staff_id == user.id,
                    SupportGrant.expires >= local_now(db.get(School, user.school_id)).date(),
                )
            )
        )
    return []


def course_ids(db, user):
    today = local_now(db.get(School, user.school_id)).date()
    if user.role == "admin":
        return []
    if user.role == "docente":
        return list(
            db.scalars(
                select(TeacherAssignment.course_id)
                .join(Term, Term.id == TeacherAssignment.term_id)
                .where(
                    TeacherAssignment.school_id == user.school_id,
                    TeacherAssignment.teacher_id == user.id,
                    Term.starts <= today,
                    Term.ends >= today,
                )
            ).unique()
        )
    if user.role in {"alumno", "tutor", "orientacion"}:
        return list(
            db.scalars(
                select(Enrollment.course_id).where(
                    Enrollment.school_id == user.school_id,
                    Enrollment.student_id.in_(linked_ids(db, user)),
                    Enrollment.starts <= today,
                    Enrollment.ends >= today,
                )
            ).unique()
        )
    assignments = list(
        db.scalars(
            select(RoleAssignment).where(
                RoleAssignment.school_id == user.school_id,
                RoleAssignment.user_id == user.id,
                RoleAssignment.role == user.role,
            )
        )
    )
    if user.role == "directivo" and any(a.course_id is None for a in assignments):
        return list(db.scalars(select(Course.id).where(Course.school_id == user.school_id)))
    return [a.course_id for a in assignments if a.course_id is not None]


def student_ids(db, user):
    if user.role in {"alumno", "tutor", "orientacion"}:
        return linked_ids(db, user)
    today = local_now(db.get(School, user.school_id)).date()
    return list(
        db.scalars(
            select(Enrollment.student_id).where(
                Enrollment.school_id == user.school_id,
                Enrollment.course_id.in_(course_ids(db, user)),
                Enrollment.starts <= today,
                Enrollment.ends >= today,
            )
        ).unique()
    )


def check_student(db, user, sid):
    if sid not in student_ids(db, user):
        raise HTTPException(404, "Alumno no disponible en su ámbito.")


def check_course(db, user, cid):
    row = tenant_row(db, Course, cid, user)
    if cid not in course_ids(db, user):
        raise HTTPException(404, "Curso no disponible en su ámbito.")
    return row


def teaching(db, user, cid=None, subject=None):
    today = local_now(db.get(School, user.school_id)).date()
    q = (
        select(TeacherAssignment)
        .join(Term, Term.id == TeacherAssignment.term_id)
        .where(
            TeacherAssignment.school_id == user.school_id,
            TeacherAssignment.teacher_id == user.id,
            Term.starts <= today,
            Term.ends >= today,
        )
    )
    if cid is not None:
        q = q.where(TeacherAssignment.course_id == cid)
    if subject is not None:
        q = q.where(TeacherAssignment.subject_id == subject)
    return list(db.scalars(q))


def check_teaching(db, user, cid, subject=None):
    if user.role != "docente" or not teaching(db, user, cid, subject):
        raise HTTPException(403, "Solo el docente actualmente asignado puede registrar este dato.")


def roster(db, school, cid, day):
    return list(
        db.scalars(
            select(Enrollment.student_id).where(
                Enrollment.school_id == school,
                Enrollment.course_id == cid,
                Enrollment.starts <= day,
                Enrollment.ends >= day,
            )
        )
    )


def deadline(db, school, cid, day):
    exceptions = list(
        db.scalars(
            select(CalendarException).where(
                CalendarException.school_id == school.id,
                CalendarException.day == day,
                or_(CalendarException.course_id == cid, CalendarException.course_id.is_(None)),
            )
        )
    )
    if any(e.closed for e in exceptions):
        return None
    schedule = db.scalar(
        select(CourseSchedule).where(
            CourseSchedule.school_id == school.id,
            CourseSchedule.course_id == cid,
            CourseSchedule.weekday == day.weekday(),
        )
    )
    end = next((e.end_time for e in exceptions if e.course_id == cid and e.end_time), None) or next(
        (e.end_time for e in exceptions if e.end_time), None
    )
    if not end and not schedule:
        return None
    return datetime.combine(day, end or schedule.ends, ZoneInfo(school.timezone))


def attendance_open(db, school, cid, day):
    cutoff = deadline(db, school, cid, day)
    return bool(cutoff and local_now(school).date() == day and local_now(school) < cutoff), cutoff


def note_deadline(db, school, created):
    local = created.astimezone(ZoneInfo(school.timezone))
    day = local.date()
    remaining = int(school.policies.get("note_edit_business_days", 5))
    holidays = set(
        db.scalars(
            select(CalendarException.day).where(
                CalendarException.school_id == school.id,
                CalendarException.course_id.is_(None),
                CalendarException.closed.is_(True),
            )
        )
    )
    while remaining:
        day += timedelta(days=1)
        if day.weekday() < 5 and day not in holidays:
            remaining -= 1
    return datetime.combine(day, local.timetz())


def check_edit(db, user, row, version):
    if row.author_id != user.id:
        raise HTTPException(403, "Solo el autor puede editar el registro.")
    if row.version != version:
        raise HTTPException(409, "El registro cambió. Recargue.")
    if now() >= note_deadline(db, db.get(School, user.school_id), row.created_at):
        raise HTTPException(423, "🔒 Plazo vencido. Solicite una corrección.")


def check_school_management(db, user):
    """Whole-school settings and audit require a whole-school grant."""
    if user.role == "admin":
        return
    if user.role != "directivo" or not db.scalar(
        select(RoleAssignment.id).where(
            RoleAssignment.school_id == user.school_id,
            RoleAssignment.user_id == user.id,
            RoleAssignment.role == "directivo",
            RoleAssignment.course_id.is_(None),
        )
    ):
        raise HTTPException(403, "Se requiere autorización de dirección para toda la escuela.")
