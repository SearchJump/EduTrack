from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LoginIn(Strict):
    username: str = Field(min_length=1, max_length=40)
    password: str = Field(min_length=1, max_length=128)


class AttendanceEntry(Strict):
    student_id: int
    status: Literal["presente", "ausente", "tarde", "justificado"]


class AttendanceSave(Strict):
    version: int = Field(ge=0)
    records: list[AttendanceEntry] = Field(min_length=1, max_length=100)
    reason: str = Field(default="Carga diaria verificada", min_length=5, max_length=500)


class AssessmentIn(Strict):
    course_id: int
    subject_id: int
    title: str = Field(min_length=3, max_length=150)
    day: date


class GradeIn(Strict):
    student_id: int
    assessment_id: int
    value: float = Field(ge=1, le=10)


class GradeEdit(Strict):
    version: int
    value: float = Field(ge=1, le=10)
    reason: str = Field(min_length=10, max_length=500)


class NoteIn(Strict):
    student_id: int
    course_id: int
    text: str = Field(min_length=3, max_length=2000)
    visibility: Literal["familia", "personal"] = "familia"


class NoteEdit(Strict):
    version: int
    text: str = Field(min_length=3, max_length=2000)
    reason: str = Field(min_length=10, max_length=500)


class AssignmentIn(Strict):
    course_id: int
    subject_id: int
    title: str = Field(min_length=3, max_length=150)
    due: date


class DueEdit(Strict):
    version: int
    due: date
    reason: str = Field(min_length=10, max_length=500)


class SubmissionIn(Strict):
    version: int
    status: Literal["pendiente", "presentado"]


class CorrectionIn(Strict):
    record_type: Literal["grade", "note", "attendance"]
    record_id: int
    reason: str = Field(min_length=10, max_length=2000)
    proposal: dict


class ReviewIn(Strict):
    version: int
    approve: bool
    reason: str = Field(min_length=10, max_length=2000)


class InterventionIn(Strict):
    student_id: int
    assigned_id: int
    action: Literal["llamada", "reunion", "aviso", "conversacion"]
    reason: str = Field(min_length=10, max_length=2000)
    recipient_ids: list[int] = Field(default_factory=list, max_length=20)
    scheduled_at: datetime | None = None


class InterventionEdit(Strict):
    version: int
    status: Literal["aprobada", "programada", "completada", "cancelada"]
    follow_up: str = Field(min_length=10, max_length=2000)
    scheduled_at: datetime | None = None


class EvaluationIn(Strict):
    eligibility_id: int
    score: int = Field(ge=1, le=5, strict=True)
    comment: str = Field(default="", max_length=1000)


class ResponseIn(Strict):
    course_id: int
    term_id: int
    text: str = Field(min_length=10, max_length=1000)


class ModerateIn(Strict):
    approve: bool
    screened_text: str = Field(default="", max_length=1000)


class MessageIn(Strict):
    recipient_ids: list[int] = Field(min_length=1, max_length=20)
    title: str = Field(min_length=3, max_length=150)
    body: str = Field(min_length=10, max_length=2000)
    email: bool = False


class MisconductIn(Strict):
    student_id: int
    evidence: str = Field(min_length=20, max_length=2000)


class MisconductReview(Strict):
    version: int
    status: Literal["confirmado", "rechazado", "apelado", "revocado"]
    reason: str = Field(min_length=20, max_length=2000)
    resource_reviewed: bool = False
    apply_demo_adjustment: bool = False


class NoticeIn(Strict):
    title: str = Field(min_length=3, max_length=150)
    body: str = Field(min_length=10, max_length=2000)


class IdentityOut(BaseModel):
    id: int
    username: str
    name: str
    role: str
    school: str
    synthetic: bool
    timezone: str
    course_ids: list[int]
    server_now: datetime
    simulated_clock: bool


class LoginOut(BaseModel):
    csrf: str
    user: IdentityOut


class CourseOut(BaseModel):
    id: int
    name: str


class MetricOut(BaseModel):
    percentage: float | None
    present: int
    eligible: int
    recorded: int
    excused: int
    late: int
    formula: str
    from_: date | None = Field(alias="from")
    to: date | None
    updated_at: datetime | None


class CourseMetricOut(MetricOut, CourseOut):
    pass
