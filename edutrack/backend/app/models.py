from datetime import date, datetime, time
from sqlalchemy import ForeignKey, UniqueConstraint, CheckConstraint, JSON, Text
from sqlalchemy.orm import Mapped, mapped_column
from .db import Base
from .config import real_now


class Row:
    id: Mapped[int] = mapped_column(primary_key=True)


class Tenant(Row):
    school_id: Mapped[int] = mapped_column(ForeignKey("schools.id"), index=True)


class Version:
    version: Mapped[int] = mapped_column(default=1)
    created_at: Mapped[datetime] = mapped_column(default=real_now)
    updated_at: Mapped[datetime] = mapped_column(default=real_now)


class School(Row, Base):
    __tablename__ = "schools"
    name: Mapped[str]
    timezone: Mapped[str] = mapped_column(default="America/Argentina/Buenos_Aires")
    synthetic: Mapped[bool] = mapped_column(default=True)
    policies: Mapped[dict] = mapped_column(JSON, default=dict)


class SchoolYear(Tenant, Base):
    __tablename__ = "school_years"
    year: Mapped[int]
    __table_args__ = (UniqueConstraint("school_id", "year"),)


class Term(Tenant, Base):
    __tablename__ = "terms"
    school_year_id: Mapped[int] = mapped_column(ForeignKey("school_years.id"))
    name: Mapped[str]
    starts: Mapped[date]
    ends: Mapped[date]


class Role(Base):
    __tablename__ = "roles"
    name: Mapped[str] = mapped_column(primary_key=True)


class User(Tenant, Base):
    __tablename__ = "users"
    username: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    email: Mapped[str]
    role: Mapped[str] = mapped_column(ForeignKey("roles.name"))
    password_hash: Mapped[str]
    active: Mapped[bool] = mapped_column(default=True)
    zone: Mapped[str | None]


class Course(Tenant, Base):
    __tablename__ = "courses"
    name: Mapped[str]
    school_year_id: Mapped[int] = mapped_column(ForeignKey("school_years.id"))
    __table_args__ = (UniqueConstraint("school_id", "name", "school_year_id"),)


class RoleAssignment(Tenant, Base):
    __tablename__ = "role_assignments"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    role: Mapped[str] = mapped_column(ForeignKey("roles.name"))
    course_id: Mapped[int | None] = mapped_column(ForeignKey("courses.id"))
    __table_args__ = (UniqueConstraint("user_id", "course_id", "role"),)


class GuardianLink(Tenant, Base):
    __tablename__ = "guardian_student_links"
    guardian_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    __table_args__ = (UniqueConstraint("guardian_id", "student_id"),)


class SupportGrant(Tenant, Base):
    __tablename__ = "support_grants"
    staff_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    purpose: Mapped[str]
    expires: Mapped[date]
    __table_args__ = (UniqueConstraint("staff_id", "student_id"),)


class CourseSchedule(Tenant, Base):
    __tablename__ = "course_schedules"
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    weekday: Mapped[int]
    starts: Mapped[time]
    ends: Mapped[time]
    __table_args__ = (
        UniqueConstraint("course_id", "weekday"),
        CheckConstraint("weekday BETWEEN 0 AND 6"),
    )


class CalendarException(Tenant, Base):
    __tablename__ = "calendar_exceptions"
    course_id: Mapped[int | None] = mapped_column(ForeignKey("courses.id"))
    day: Mapped[date]
    closed: Mapped[bool] = mapped_column(default=True)
    end_time: Mapped[time | None]
    reason: Mapped[str]


class Subject(Tenant, Base):
    __tablename__ = "subjects"
    name: Mapped[str]


class TeacherAssignment(Tenant, Base):
    __tablename__ = "teacher_assignments"
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id"))
    term_id: Mapped[int] = mapped_column(ForeignKey("terms.id"))
    __table_args__ = (UniqueConstraint("teacher_id", "course_id", "subject_id", "term_id"),)


class Enrollment(Tenant, Base):
    __tablename__ = "enrollments"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    starts: Mapped[date]
    ends: Mapped[date]
    __table_args__ = (UniqueConstraint("course_id", "student_id"),)


class Assignment(Tenant, Version, Base):
    __tablename__ = "assignments"
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id"))
    title: Mapped[str]
    due: Mapped[date]


class Submission(Tenant, Version, Base):
    __tablename__ = "submissions"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id"))
    status: Mapped[str] = mapped_column(default="pendiente")
    submitted_at: Mapped[datetime | None]
    __table_args__ = (
        UniqueConstraint("assignment_id", "student_id"),
        CheckConstraint("status IN ('pendiente','presentado')"),
    )


class Assessment(Tenant, Version, Base):
    __tablename__ = "assessments"
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id"))
    title: Mapped[str]
    day: Mapped[date]


class Grade(Tenant, Version, Base):
    __tablename__ = "grades"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    assessment_id: Mapped[int] = mapped_column(ForeignKey("assessments.id"))
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    value: Mapped[float]
    __table_args__ = (
        UniqueConstraint("student_id", "assessment_id"),
        CheckConstraint("value BETWEEN 1 AND 10"),
    )


class TeacherNote(Tenant, Version, Base):
    __tablename__ = "teacher_notes"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    text: Mapped[str] = mapped_column(Text)
    visibility: Mapped[str] = mapped_column(default="familia")
    __table_args__ = (CheckConstraint("visibility IN ('familia','personal')"),)


class AttendanceSession(Tenant, Version, Base):
    __tablename__ = "attendance_sessions"
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    day: Mapped[date]
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    __table_args__ = (UniqueConstraint("school_id", "course_id", "day"),)


class AttendanceRecord(Tenant, Version, Base):
    __tablename__ = "attendance_records"
    session_id: Mapped[int] = mapped_column(ForeignKey("attendance_sessions.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str]
    __table_args__ = (
        UniqueConstraint("session_id", "student_id"),
        CheckConstraint("status IN ('presente','ausente','tarde','justificado')"),
    )


class Correction(Tenant, Version, Base):
    __tablename__ = "correction_requests"
    record_type: Mapped[str]
    record_id: Mapped[int]
    target_version: Mapped[int]
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    reporter_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    reviewer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    reason: Mapped[str]
    proposal: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(default="pendiente")
    decision_reason: Mapped[str] = mapped_column(default="")


class Revision(Tenant, Base):
    __tablename__ = "record_revisions"
    record_type: Mapped[str]
    record_id: Mapped[int]
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    before: Mapped[dict] = mapped_column(JSON)
    after: Mapped[dict] = mapped_column(JSON)
    reason: Mapped[str]
    at: Mapped[datetime]


class RiskSnapshot(Tenant, Base):
    __tablename__ = "risk_snapshots"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    severity: Mapped[str]
    factors: Mapped[list] = mapped_column(JSON)
    metrics: Mapped[dict] = mapped_column(JSON)
    calculated_at: Mapped[datetime]


class Alert(Tenant, Version, Base):
    __tablename__ = "alerts"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    fingerprint: Mapped[str] = mapped_column(unique=True)
    severity: Mapped[str]
    active: Mapped[bool] = mapped_column(default=True)
    acknowledged_by: Mapped[int | None] = mapped_column(ForeignKey("users.id"))


class Intervention(Tenant, Version, Base):
    __tablename__ = "interventions"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    assigned_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str]
    reason: Mapped[str]
    status: Mapped[str] = mapped_column(default="propuesta")
    recipient_ids: Mapped[list] = mapped_column(JSON, default=list)
    scheduled_at: Mapped[datetime | None]
    follow_up: Mapped[str] = mapped_column(default="")


class InterventionEvent(Tenant, Base):
    __tablename__ = "intervention_events"
    intervention_id: Mapped[int] = mapped_column(ForeignKey("interventions.id"))
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    before: Mapped[str]
    after: Mapped[str]
    note: Mapped[str]
    at: Mapped[datetime]


class DisciplinaryReport(Tenant, Version, Base):
    __tablename__ = "disciplinary_reports"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    evidence: Mapped[str]
    status: Mapped[str] = mapped_column(default="pendiente")
    review_reason: Mapped[str] = mapped_column(default="")
    resource_reviewed: Mapped[bool] = mapped_column(default=False)
    adjustment: Mapped[float] = mapped_column(default=0)
    expires: Mapped[date]


class EvaluationEligibility(Tenant, Base):
    __tablename__ = "teacher_evaluation_eligibility"
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    term_id: Mapped[int] = mapped_column(ForeignKey("terms.id"))
    used: Mapped[bool] = mapped_column(default=False)
    __table_args__ = (UniqueConstraint("student_id", "teacher_id", "course_id", "term_id"),)


class TeacherEvaluation(Tenant, Base):
    __tablename__ = "teacher_evaluations"
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    term_id: Mapped[int] = mapped_column(ForeignKey("terms.id"))
    score: Mapped[int]
    comment: Mapped[str] = mapped_column(default="")
    approved_comment: Mapped[str] = mapped_column(default="")
    moderation: Mapped[str] = mapped_column(default="pendiente")
    __table_args__ = (CheckConstraint("score BETWEEN 1 AND 5"),)


class TeacherResponse(Tenant, Version, Base):
    __tablename__ = "teacher_responses"
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    course_id: Mapped[int] = mapped_column(ForeignKey("courses.id"))
    term_id: Mapped[int] = mapped_column(ForeignKey("terms.id"))
    text: Mapped[str]
    status: Mapped[str] = mapped_column(default="pendiente")


class Notification(Tenant, Base):
    __tablename__ = "notifications"
    recipient_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    sender_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str]
    body: Mapped[str]
    at: Mapped[datetime]
    read: Mapped[bool] = mapped_column(default=False)


class Outbox(Tenant, Version, Base):
    __tablename__ = "notification_outbox"
    notification_id: Mapped[int] = mapped_column(ForeignKey("notifications.id"), unique=True)
    message_id: Mapped[str] = mapped_column(unique=True)
    status: Mapped[str] = mapped_column(default="pendiente")
    attempts: Mapped[int] = mapped_column(default=0)
    next_attempt: Mapped[datetime] = mapped_column(default=real_now)
    accepted_at: Mapped[datetime | None]
    error: Mapped[str | None]


class AuditEvent(Tenant, Base):
    __tablename__ = "audit_events"
    actor_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    action: Mapped[str]
    record_type: Mapped[str]
    record_id: Mapped[int | None]
    data: Mapped[dict] = mapped_column(JSON)
    at: Mapped[datetime]
    previous_hash: Mapped[str]
    digest: Mapped[str]


class LoginSession(Tenant, Base):
    __tablename__ = "login_sessions"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    token_hash: Mapped[str] = mapped_column(unique=True)
    csrf_hash: Mapped[str]
    expires: Mapped[datetime]


class RateBucket(Base):
    __tablename__ = "rate_buckets"
    key: Mapped[str] = mapped_column(primary_key=True)
    count: Mapped[int]
    expires: Mapped[datetime]


class Idempotency(Tenant, Base):
    __tablename__ = "idempotency_keys"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    key: Mapped[str]
    request_hash: Mapped[str]
    response: Mapped[dict] = mapped_column(JSON)
    __table_args__ = (UniqueConstraint("user_id", "key"),)


class Notice(Tenant, Base):
    __tablename__ = "institutional_notices"
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str]
    body: Mapped[str]
    at: Mapped[datetime]
