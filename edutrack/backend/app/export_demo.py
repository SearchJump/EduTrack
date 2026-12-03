"""Export only synthetic showcase tables. Never export sessions, hashes, logs or outboxes."""

import json
from pathlib import Path
from sqlalchemy import select
from .db import Base, SessionLocal
from .models import School
from .config import settings, now
from .services import encode


def export():
    allowed = {
        "schools",
        "users",
        "courses",
        "role_assignments",
        "teacher_assignments",
        "terms",
        "guardian_student_links",
        "support_grants",
        "enrollments",
        "course_schedules",
        "attendance_sessions",
        "attendance_records",
        "assessments",
        "grades",
        "teacher_notes",
        "assignments",
        "submissions",
        "teacher_evaluation_eligibility",
        "teacher_evaluations",
        "institutional_notices",
        "subjects",
    }
    with SessionLocal() as db:
        schools = list(db.scalars(select(School)))
        if not settings.synthetic_data or not schools or not all(s.synthetic for s in schools):
            raise RuntimeError("Refusing a non-synthetic export")
        result = {"clock": now().isoformat()}
        for mapper in Base.registry.mappers:
            cls = mapper.class_
            if cls.__tablename__ not in allowed:
                continue
            records = [
                encode(r, exclude=("password_hash", "email")) for r in db.scalars(select(cls))
            ]
            if cls.__tablename__ == "teacher_evaluations":
                for r in records:
                    r["comment"] = ""
            result[cls.__tablename__] = records
    Path("../frontend/src/demo-fixture.json").write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n"
    )
    print("Synthetic browser fixture exported without credentials.")


if __name__ == "__main__":
    export()
