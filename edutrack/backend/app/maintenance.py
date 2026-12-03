"""Local operator retention job and canonical audit verification. Never delete school history."""

import argparse
from datetime import timezone
from sqlalchemy import select, delete
from .db import SessionLocal
from .models import AuditEvent, LoginSession, RateBucket, DisciplinaryReport
from .config import real_now, now
from .services import digest


def verify(db):
    previous = {}
    count = 0
    for e in db.scalars(select(AuditEvent).order_by(AuditEvent.school_id, AuditEvent.id)):
        payload = {
            k: getattr(e, k)
            for k in (
                "actor_id",
                "school_id",
                "action",
                "record_type",
                "record_id",
                "data",
                "previous_hash",
            )
        }
        payload["at"] = e.at.astimezone(timezone.utc).isoformat()
        if e.previous_hash != previous.get(e.school_id, "0" * 64) or digest(payload) != e.digest:
            raise RuntimeError(f"Audit integrity failure at event {e.id}")
        previous[e.school_id] = e.digest
        count += 1
    return count


def retain(db):
    db.execute(delete(LoginSession).where(LoginSession.expires < real_now()))
    db.execute(delete(RateBucket).where(RateBucket.expires < real_now()))
    count = 0
    for row in db.scalars(
        select(DisciplinaryReport).where(DisciplinaryReport.expires < now().date())
    ):
        row.evidence = "Contenido retirado por vencimiento de retención."
        row.review_reason = "Contenido retirado por vencimiento de retención."
        row.adjustment = 0
        count += 1
    return count


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--retain", action="store_true")
    args = p.parse_args()
    with SessionLocal.begin() as db:
        print(f"Verified {verify(db)} audit events (UTC canonical timestamps).")
        if args.retain:
            print(
                f"Retention applied to {retain(db)} expired incidents and expired sessions/rate buckets."
            )
