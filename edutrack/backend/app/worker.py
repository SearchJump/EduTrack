"""At-least-once SMTP outbox; stable Message-ID does not promise exactly-once delivery."""

import smtplib
import time
from datetime import timedelta
from email.message import EmailMessage
from sqlalchemy import select
from .db import SessionLocal
from .models import Outbox, Notification, User, School
from .config import settings, real_now


def deliver_batch():
    with SessionLocal.begin() as db:
        rows = list(
            db.scalars(
                select(Outbox)
                .where(
                    Outbox.status.in_(["pendiente", "error"]),
                    Outbox.next_attempt <= real_now(),
                    Outbox.attempts < 5,
                )
                .with_for_update(skip_locked=True)
                .limit(20)
            )
        )
        for out in rows:
            n = db.get(Notification, out.notification_id)
            u = db.get(User, n.recipient_id)
            school = db.get(School, out.school_id)
            out.attempts += 1
            try:
                if (
                    not settings.email_enabled
                    or not school.synthetic
                    or settings.smtp_host not in {"mailpit", "localhost", "127.0.0.1"}
                    or not u.email.endswith(".invalid")
                ):
                    raise ValueError("Solo Mailpit local y destinatarios ficticios")
                msg = EmailMessage()
                msg["From"] = "edutrack@school.invalid"
                msg["To"] = u.email
                msg["Subject"] = n.title
                msg["Message-ID"] = out.message_id
                msg.set_content(n.body)
                with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=5) as smtp:
                    if smtp.send_message(msg):
                        raise ValueError("Rechazo SMTP")
                out.status = "aceptado"
                out.accepted_at = real_now()
                out.error = None
            except (OSError, smtplib.SMTPException, ValueError) as exc:
                out.status = "fallido" if out.attempts >= 5 else "error"
                out.error = (
                    f"Entrega no aceptada ({type(exc).__name__}). Revise Mailpit/configuración."
                )
                out.next_attempt = real_now() + timedelta(seconds=min(300, 2**out.attempts * 5))
            out.version += 1
            out.updated_at = real_now()
    return len(rows)


if __name__ == "__main__":
    while True:
        deliver_batch()
        time.sleep(3)
