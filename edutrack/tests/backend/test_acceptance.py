import uuid
import json
import subprocess
import time
import os
from datetime import datetime, timedelta, date, timezone
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import urllib.request
import pytest
from fastapi import HTTPException
from sqlalchemy import select, text, update
from sqlalchemy.exc import DBAPIError
from app.config import settings, real_now
from app.db import SessionLocal
from app.models import (
    School,
    CalendarException,
    TeacherEvaluation,
    Outbox,
    AuditEvent,
    Term,
    LoginSession,
)
from app.services import attendance_metric, risk_rule, digest
from app.security import rate_limit
from app.policy import note_deadline
from app.worker import deliver_batch


def save(c, cid, status="presente", version=None, key=None, entries=None):
    s = c.get(f"/api/attendance/{cid}").json()
    return c.put(
        f"/api/attendance/{cid}",
        json={
            "version": s["version"] if version is None else version,
            "records": entries
            or [{"student_id": r["student_id"], "status": status} for r in s["rows"]],
        },
        headers={"Idempotency-Key": key or str(uuid.uuid4())},
    )


@pytest.mark.parametrize(
    "role,expected",
    [
        ("preceptor1", [90, 95, 85]),
        ("directivo1", [90, 95, 85]),
        ("docente1", [90, 95]),
        ("docente2", [85]),
    ],
)
def test_seed_percentages_and_course_scope(client, role, expected):
    r = client(role).get("/api/attendance/summary")
    assert r.status_code == 200
    assert [x["percentage"] for x in r.json()] == expected
    assert all(x["eligible"] == 40 for x in r.json())


@pytest.mark.parametrize(
    "statuses,policies,expected",
    [
        ([], {}, (0, 0, None)),
        (["presente", "tarde", "ausente", "justificado"], {}, (2, 3, 66.7)),
        (["justificado"], {}, (0, 0, None)),
        (["tarde", "ausente"], {"late_is_present": False}, (0, 2, 0)),
        (["presente", "justificado"], {"excused_excluded": False}, (1, 2, 50)),
    ],
)
def test_attendance_formula(statuses, policies, expected):
    m = attendance_metric(statuses, policies)
    assert (m["present"], m["eligible"], m["percentage"]) == expected


def test_attendance_atomic_idempotent_ownership_and_replay(client, courses, users):
    c = client("preceptor1")
    cid = courses["6to A"].id
    r = save(c, cid, key="first")
    assert r.status_code == 200, r.text
    s = c.get(f"/api/attendance/{cid}").json()
    assert all(row["record"]["status"] == "presente" for row in s["rows"])
    assert [x["percentage"] for x in c.get("/api/attendance/summary").json()] == [
        93.3,
        95,
        85,
    ]
    assert save(c, cid, version=0, key="stale").status_code == 409
    assert save(c, cid, version=0, key="first").status_code == 200
    assert save(c, cid, "ausente", version=0, key="first").status_code == 409
    entries = [{"student_id": r["student_id"], "status": "presente"} for r in s["rows"]]
    entries[-1]["student_id"] = users["alumno21"].id
    assert save(c, cid, entries=entries).status_code == 422
    assert c.get(f"/api/attendance/{cid}").json()["version"] == s["version"]
    for role in [
        "docente1",
        "directivo1",
        "orientacion1",
        "alumno1",
        "tutor1",
        "admin1",
    ]:
        assert (
            client(role)
            .put(
                f"/api/attendance/{cid}",
                json={
                    "version": 1,
                    "records": [{"student_id": users["alumno1"].id, "status": "presente"}],
                },
                headers={"Idempotency-Key": "forged"},
            )
            .status_code
            == 403
        )
    assert client("preceptor2").get(f"/api/attendance/{cid}").status_code == 404
    assert client("docente1").get(f"/api/attendance/{cid}").status_code == 403


@pytest.mark.parametrize(
    "instant,expected",
    [
        ("2026-09-29T12:59:59-03:00", 200),
        ("2026-09-29T13:00:00-03:00", 423),
        ("2026-09-29T13:00:01-03:00", 423),
        ("2026-09-30T02:00:00Z", 423),
    ],
)
def test_cutoff_exclusive_server_timezone_and_shift(client, courses, instant, expected):
    settings.dev_clock = instant
    c = client("preceptor1")
    assert save(c, courses["6to A"].id).status_code == expected
    if "13:00" in instant:
        assert save(c, courses["6to B"].id).status_code == 200


def test_client_clock_holiday_and_tenant(client, courses, users):
    c = client("preceptor1")
    cid = courses["6to A"].id
    r = c.put(
        f"/api/attendance/{cid}",
        json={
            "version": 0,
            "records": [{"student_id": users["alumno1"].id, "status": "presente"}],
            "client_now": "2026-09-29T08:00:00-03:00",
        },
        headers={"Idempotency-Key": "fakeclock"},
    )
    assert r.status_code == 422
    with SessionLocal.begin() as db:
        db.add(
            CalendarException(
                school_id=1,
                course_id=cid,
                day=date(2026, 9, 29),
                closed=True,
                reason="Cierre escolar",
            )
        )
    assert save(c, cid).status_code == 423
    assert save(c, courses["6to B"].id).status_code == 200
    assert c.get("/api/attendance/" + str(courses["6to X"].id)).status_code == 404


def test_concurrent_stale_writers_one_wins(client, courses):
    first = client("preceptor1")
    second = client("preceptor1")
    cid = courses["6to A"].id
    s = first.get(f"/api/attendance/{cid}").json()
    payload = {
        "version": 0,
        "records": [{"student_id": r["student_id"], "status": "presente"} for r in s["rows"]],
    }
    with ThreadPoolExecutor(2) as executor:
        results = list(
            executor.map(
                lambda item: (
                    item[0]
                    .put(
                        f"/api/attendance/{cid}",
                        json=payload,
                        headers={"Idempotency-Key": item[1]},
                    )
                    .status_code
                ),
                [(first, "one"), (second, "two")],
            )
        )
    assert sorted(results) == [200, 409]


def test_all_roles_isolation_and_privacy(client, users):
    sid = users["alumno1"].id
    assert client("alumno1").get(f"/api/students/{sid}").status_code == 200
    assert client("alumno1").get("/api/students/" + str(users["alumno2"].id)).status_code == 404
    assert {s["id"] for s in client("tutor1").get("/api/students").json()} == {
        sid,
        users["alumno21"].id,
    }
    for role, s in [
        ("tutor1", "alumno2"),
        ("docente1", "alumno41"),
        ("orientacion1", "alumno2"),
    ]:
        assert client(role).get("/api/students/" + str(users[s].id)).status_code == 404
    assert client("admin1").get("/api/students").json() == []
    for role in [
        "alumno1",
        "tutor1",
        "docente1",
        "preceptor1",
        "directivo1",
        "orientacion1",
        "admin1",
    ]:
        assert client(role).get("/api/students/" + str(users["externo1"].id)).status_code == 404
    assert client("preceptor1").get("/api/feedback/moderation").status_code == 403
    assert client("directivo1").get("/api/feedback/moderation").status_code == 403


def test_note_window_ownership_correction_revision(client, users):
    t = client("docente1")
    p = t.get("/api/students/" + str(users["alumno1"].id)).json()
    n = next(n for n in p["notes"] if n["visibility"] == "familia")
    assert (
        t.patch(
            "/api/notes/" + str(n["id"]),
            json={
                "version": n["version"],
                "text": "Actividad de apoyo actualizada.",
                "reason": "Aclaración del plan de clase.",
            },
        ).status_code
        == 200
    )
    assert (
        t.patch(
            "/api/notes/" + str(n["id"]),
            json={
                "version": n["version"],
                "text": "Intento desactualizado.",
                "reason": "Revisión simultánea.",
            },
        ).status_code
        == 409
    )
    assert client("docente2").patch(
        "/api/notes/" + str(n["id"]),
        json={"version": 2, "text": "Cambio ajeno.", "reason": "Intento lateral."},
    ).status_code in {403, 404}
    old = t.get("/api/students/" + str(users["alumno2"].id)).json()["notes"][0]
    assert not old["editable"]
    assert (
        t.patch(
            "/api/notes/" + str(old["id"]),
            json={
                "version": 1,
                "text": "Cambio fuera del plazo.",
                "reason": "Corregir el original.",
            },
        ).status_code
        == 423
    )
    r = t.post(
        "/api/corrections",
        json={
            "record_type": "note",
            "record_id": old["id"],
            "reason": "Error comprobable en el texto original.",
            "proposal": {"text": "Texto revisado y corregido."},
        },
    )
    assert r.status_code == 201, r.text
    c = r.json()
    d = client("directivo1")
    assert (
        d.post(
            f"/api/corrections/{c['id']}/review",
            json={
                "version": 1,
                "approve": True,
                "reason": "Verificado con el registro de clase.",
            },
        ).status_code
        == 200
    )
    history = d.get(f"/api/records/note/{old['id']}/history").json()
    assert history[-1]["before"]["text"] == old["text"]
    assert history[-1]["after"]["text"] == "Texto revisado y corregido."


def test_calendar_five_business_days():
    with SessionLocal.begin() as db:
        school = db.get(School, 1)
        created = datetime(2026, 9, 18, 14, tzinfo=timezone.utc)
        assert note_deadline(db, school, created).date() == date(2026, 9, 25)
        db.add(CalendarException(school_id=1, day=date(2026, 9, 21), closed=True, reason="Feriado"))
        db.flush()
        assert note_deadline(db, school, created).date() == date(2026, 9, 28)


def test_exception_after_attendance_cutoff_keeps_original(client, courses):
    c = client("preceptor1")
    cid = courses["6to A"].id
    assert save(c, cid).status_code == 200
    record = c.get(f"/api/attendance/{cid}").json()["rows"][0]["record"]
    settings.dev_clock = "2026-09-29T13:00:00-03:00"
    assert save(c, cid, "ausente").status_code == 423
    r = c.post(
        "/api/corrections",
        json={
            "record_type": "attendance",
            "record_id": record["id"],
            "reason": "Ingreso posterior a la carga original verificado.",
            "proposal": {"status": "tarde"},
        },
    )
    assert r.status_code == 201
    req = r.json()
    d = client("directivo1")
    assert (
        d.post(
            f"/api/corrections/{req['id']}/review",
            json={
                "version": 1,
                "approve": True,
                "reason": "Se comprobó con el registro de ingreso.",
            },
        ).status_code
        == 200
    )
    trail = d.get(f"/api/records/attendance/{record['id']}/history").json()
    assert trail[-1]["before"] == {"status": "presente"}
    assert trail[-1]["after"] == {"status": "tarde"}


def test_private_note_review_only_assigned_director(client, users):
    t = client("docente1")
    n = next(
        n
        for n in t.get("/api/students/" + str(users["alumno1"].id)).json()["notes"]
        if n["visibility"] == "personal"
    )
    r = t.post(
        "/api/corrections",
        json={
            "record_type": "note",
            "record_id": n["id"],
            "reason": "Autorizo revisar esta nota privada con el revisor asignado.",
            "proposal": {"text": "Material de apoyo actualizado."},
        },
    )
    assert r.status_code == 201
    rid = r.json()["id"]
    assert client("directivo2").get("/api/corrections").json() == []
    assert (
        client("directivo2")
        .post(
            f"/api/corrections/{rid}/review",
            json={
                "version": 1,
                "approve": True,
                "reason": "Revisor distinto del asignado.",
            },
        )
        .status_code
        == 403
    )
    d = client("directivo1")
    assert (
        d.post(
            f"/api/corrections/{rid}/review",
            json={
                "version": 1,
                "approve": True,
                "reason": "Se comprobó la propuesta con el docente.",
            },
        ).status_code
        == 200
    )
    assert d.get(f"/api/records/note/{n['id']}/history").status_code == 403


def test_tp_grade_risk_and_thresholds(client, users):
    t = client("docente1")
    sid = users["alumno1"].id
    p = t.get(f"/api/students/{sid}").json()
    assert p["risk"]["metrics"]["missing_tp"] == 4
    assert sum(w["overdue"] for w in p["work"]) == 4
    for w in p["work"]:
        assert (
            t.patch(
                "/api/submissions/" + str(w["id"]),
                json={"version": w["version"], "status": "presentado"},
            ).status_code
            == 200
        )
    g = p["grades"][-1]
    assert (
        t.patch(
            "/api/grades/" + str(g["id"]),
            json={
                "version": g["version"],
                "value": 9,
                "reason": "Corrección verificada durante el plazo.",
            },
        ).status_code
        == 200
    )
    after = t.get(f"/api/students/{sid}").json()
    assert after["risk"]["metrics"]["missing_tp"] == 0
    assert after["risk"]["metrics"]["decline"] == 0
    assert all(
        n["visibility"] == "familia"
        for n in client("alumno1").get(f"/api/students/{sid}").json()["notes"]
    )
    for args, level in [
        ((8, 0, 100, 0, {}), "Bajo"),
        ((5.9, 0, 100, 0, {}), "Medio"),
        ((5.9, 0, 84.9, 0, {}), "Alto"),
        ((6, 0, 85, 1, {}), "Bajo"),
    ]:
        assert risk_rule(*args)[0] == level
    assert risk_rule(8, 0, 95, 0, {}, 15)[0] == "Medio"


def test_evaluation_selected_rating_privacy_and_moderated_reply(client, users):
    s = client("alumno1")
    e = s.get("/api/evaluations/eligibility").json()[0]
    r = s.post(
        "/api/evaluations",
        json={
            "eligibility_id": e["id"],
            "score": 2,
            "comment": "Más tiempo para practicar los ejemplos.",
        },
    )
    assert r.status_code == 201
    assert "receipt" in r.json() and "id" not in r.json()
    assert (
        s.post("/api/evaluations", json={"eligibility_id": e["id"], "score": 5}).status_code == 409
    )
    assert (
        client("alumno2")
        .post("/api/evaluations", json={"eligibility_id": e["id"], "score": 5})
        .status_code
        == 404
    )
    with SessionLocal() as db:
        answer = db.scalar(
            select(TeacherEvaluation).where(TeacherEvaluation.comment.like("Más tiempo%"))
        )
        assert answer.score == 2
        assert not hasattr(answer, "student_id")
    t = client("docente1")
    groups = t.get("/api/feedback").json()["groups"]
    assert all(g["teacher_id"] == users["docente1"].id for g in groups)
    assert all(
        not g["comments"] for g in client("preceptor1").get("/api/feedback").json()["groups"]
    )
    assert any(
        g["suppressed"] and g["score"] is None
        for g in client("directivo1").get("/api/feedback").json()["groups"]
    )
    d = client("directivo2")
    raw = d.get("/api/feedback/moderation").json()["comments"][0]
    assert (
        d.post(
            f"/api/feedback/moderation/comment/{raw['id']}",
            json={"approve": True, "screened_text": "Más tiempo para practicar."},
        ).status_code
        == 200
    )
    g = next(g for g in groups if g["term"] == "Período piloto")
    reply = t.post(
        "/api/feedback/responses",
        json={
            "course_id": g["course_id"],
            "term_id": g["term_id"],
            "text": "Reservaremos diez minutos para consultas.",
        },
    )
    assert reply.status_code == 201
    assert all(not g["responses"] for g in t.get("/api/feedback").json()["groups"])
    rid = reply.json()["id"]
    assert (
        d.post(
            f"/api/feedback/moderation/response/{rid}",
            json={
                "approve": True,
                "screened_text": "Reservaremos diez minutos para consultas.",
            },
        ).status_code
        == 200
    )
    assert s.get("/api/evaluations/eligibility").json()[0]["responses"]
    assert not client("alumno41").get("/api/evaluations/eligibility").json()[0]["responses"]


@pytest.mark.parametrize(
    "role,action,expected",
    [
        ("preceptor1", "llamada", 201),
        ("preceptor1", "reunion", 201),
        ("preceptor1", "aviso", 201),
        ("preceptor1", "conversacion", 201),
        ("directivo1", "conversacion", 403),
        ("orientacion1", "conversacion", 403),
        ("directivo1", "llamada", 201),
        ("orientacion1", "reunion", 201),
        ("docente1", "aviso", 403),
        ("alumno1", "llamada", 403),
        ("tutor1", "reunion", 403),
    ],
)
def test_intervention_roles(client, users, role, action, expected):
    r = client(role).post(
        "/api/interventions",
        json={
            "student_id": users["alumno1"].id,
            "assigned_id": users[role].id,
            "action": action,
            "reason": "Acordar apoyos concretos para las próximas actividades.",
            "recipient_ids": [],
        },
        headers={"Idempotency-Key": "propose"},
    )
    assert r.status_code == expected, r.text


def test_intervention_state_history_and_outbox(client, users):
    c = client("preceptor1")
    r = c.post(
        "/api/interventions",
        json={
            "student_id": users["alumno1"].id,
            "assigned_id": users["preceptor1"].id,
            "action": "llamada",
            "reason": "Revisar organización de próximas entregas con la familia.",
            "recipient_ids": [users["tutor1"].id],
        },
        headers={"Idempotency-Key": "call"},
    )
    assert r.status_code == 201
    item = r.json()
    assert item["status"] == "propuesta"
    assert (
        c.patch(
            "/api/interventions/" + str(item["id"]),
            json={
                "version": 1,
                "status": "completada",
                "follow_up": "No se puede saltar la aprobación.",
            },
        ).status_code
        == 409
    )
    assert (
        c.patch(
            "/api/interventions/" + str(item["id"]),
            json={
                "version": 1,
                "status": "aprobada",
                "follow_up": "Propuesta revisada por preceptoría y aprobada.",
            },
        ).status_code
        == 200
    )
    events = c.get("/api/interventions").json()[0]["events"]
    assert [e["after"] for e in events] == ["propuesta", "aprobada"]
    with SessionLocal() as db:
        out = db.scalar(select(Outbox))
        assert out.status == "pendiente" and out.accepted_at is None


def test_misconduct_separate_indicator_appeal(client, users):
    t = client("docente1")
    before = t.get("/api/feedback").json()
    r = t.post(
        "/api/misconduct",
        json={
            "student_id": users["alumno1"].id,
            "evidence": "Descripción sintética revisable de una situación de aula.",
        },
    )
    assert r.status_code == 201
    rid = r.json()["id"]
    d = client("directivo1")
    assert "reservada" in d.get("/api/misconduct").json()[0]["evidence"]
    review = {
        "version": 1,
        "status": "confirmado",
        "reason": "Revisión documentada con docente y equipo de apoyo.",
        "resource_reviewed": True,
        "apply_demo_adjustment": True,
    }
    assert d.post(f"/api/misconduct/{rid}/review", json=review).status_code == 200
    after = t.get("/api/feedback").json()
    assert after["classroom_adjustment"] == -0.5 and before["groups"] == after["groups"]
    assert (
        t.post(
            f"/api/misconduct/{rid}/review",
            json={
                **review,
                "version": 2,
                "status": "apelado",
                "apply_demo_adjustment": False,
            },
        ).status_code
        == 200
    )
    assert t.get("/api/feedback").json()["classroom_adjustment"] == 0


def test_exports_and_suppression(client):
    t = client("docente1")
    r = t.get("/api/reports/attendance.csv")
    assert r.status_code == 200 and "6to A" in r.text and "6to F" not in r.text
    pdf = t.get("/api/reports/attendance.pdf")
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    Path("../../docs/edutrack/evidence/attendance-synthetic.pdf").write_bytes(pdf.content)
    for role in ["alumno1", "admin1"]:
        assert client(role).get("/api/reports/attendance.csv").status_code == 403
    assert client("preceptor1").get("/api/sociology").status_code == 403
    zones = client("directivo1").get("/api/sociology").json()["zones"]
    assert all(z["sample"] >= 5 for z in zones if not z["suppressed"])
    assert all(
        z["suppressed"] for z in client("orientacion1").get("/api/sociology").json()["zones"]
    )


def test_csrf_xss_mass_assignment_expiry_rate_audit_and_expired_grants(client, users):
    t = client("docente1")
    data = {
        "student_id": users["alumno1"].id,
        "course_id": 1,
        "text": '<script>alert("x")</script>',
    }
    assert (
        t.post("/api/notes", json=data, headers={"Origin": "https://untrusted.invalid"}).status_code
        == 403
    )
    assert t.post("/api/notes", json={**data, "author_id": 6}).status_code == 422
    assert t.post("/api/notes", json=data, headers={"X-CSRF-Token": "wrong"}).status_code == 403
    assert t.post("/api/notes", json=data).json()["text"] == data["text"]
    for _ in range(2):
        rate_limit("test-limit", 2, 60)
    with pytest.raises(HTTPException) as exc:
        rate_limit("test-limit", 2, 60)
    assert exc.value.status_code == 429
    with SessionLocal.begin() as db:
        db.execute(update(Term).values(ends=date(2026, 9, 28)))
    assert t.get("/api/courses").json() == []
    assert t.get("/api/students").json() == []
    with SessionLocal.begin() as db:
        db.execute(update(LoginSession).values(expires=real_now() - timedelta(seconds=1)))
    assert t.get("/api/auth/me").status_code == 401
    with SessionLocal() as db:
        with pytest.raises(DBAPIError):
            db.execute(text("UPDATE audit_events SET action='tamper' WHERE id=1"))
            db.flush()
        db.rollback()
        previous = "0" * 64
        for e in db.scalars(
            select(AuditEvent).where(AuditEvent.school_id == 1).order_by(AuditEvent.id)
        ):
            assert e.previous_hash == previous
            payload = {
                k: getattr(e, k)
                for k in [
                    "actor_id",
                    "school_id",
                    "action",
                    "record_type",
                    "record_id",
                    "data",
                    "previous_hash",
                ]
            }
            payload["at"] = e.at.astimezone(timezone.utc).isoformat()
            assert digest(payload) == e.digest
            previous = e.digest


def test_real_mailpit_acceptance_retry_and_idempotency(client, users):
    binary = Path("../.local/mailpit/mailpit")
    external = os.environ.get("MAILPIT_API")
    base = external or "http://127.0.0.1:8025"
    process = None
    if not external:
        if not binary.exists():
            pytest.skip("Mailpit binary or MAILPIT_API required")
        process = subprocess.Popen(
            [
                str(binary.resolve()),
                "--listen",
                "127.0.0.1:8025",
                "--smtp",
                "127.0.0.1:1025",
                "--disable-version-check",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    try:
        for _ in range(100):
            try:
                with urllib.request.urlopen(base + "/api/v1/messages", timeout=1):
                    break
            except OSError:
                time.sleep(0.1)
        c = client("preceptor1")
        body = {
            "recipient_ids": [users["tutor1"].id],
            "title": "Prueba SMTP sintética",
            "body": "Reunión de acompañamiento del piloto local.",
            "email": True,
        }
        r = c.post("/api/messages", json=body, headers={"Idempotency-Key": "mail-once"})
        assert r.status_code == 201
        assert (
            c.post("/api/messages", json=body, headers={"Idempotency-Key": "mail-once"}).json()[
                "ids"
            ]
            == r.json()["ids"]
        )
        assert (
            c.post(
                "/api/messages",
                json={**body, "recipient_ids": [users["externo1"].id]},
                headers={"Idempotency-Key": "bad"},
            ).status_code
            == 403
        )
        settings.smtp_port = 19999
        assert deliver_batch() == 1
        with SessionLocal.begin() as db:
            out = db.scalar(select(Outbox))
            oid = out.id
            assert out.status == "error" and out.accepted_at is None
            out.status = "fallido"
            out.attempts = 5
        retry = c.post(f"/api/outbox/{oid}/retry")
        assert retry.status_code == 200 and retry.json()["attempts"] == 0
        settings.smtp_port = 1025
        assert deliver_batch() == 1
        assert deliver_batch() == 0
        with SessionLocal() as db:
            out = db.get(Outbox, oid)
            assert out.status == "aceptado" and out.accepted_at
        with urllib.request.urlopen(base + "/api/v1/messages") as response:
            messages = json.load(response)
        assert any(m["Subject"] == "Prueba SMTP sintética" for m in messages["messages"])
        Path("../../docs/edutrack/evidence/mailpit.json").write_text(
            json.dumps(
                {
                    "actual_smtp_acceptance": True,
                    "outbox_status": "aceptado",
                    "transient_failure_retry": True,
                    "idempotency": True,
                },
                indent=2,
            )
        )
    finally:
        if process:
            process.terminate()
            process.wait(5)


def test_management_activation_revocation_and_course_limited_director(client, users):
    from app.models import RoleAssignment

    admin = client("admin1")
    director = client("directivo1")
    data = {
        "username": "newteacher",
        "name": "Docente ficticio nuevo",
        "role": "docente",
        "password": "SyntheticCreated!2026",
    }
    created = admin.post("/api/accounts", json=data)
    assert created.status_code == 201 and created.json()["active"] is False
    uid = created.json()["id"]
    assert admin.get("/api/students").json() == []
    assert (
        director.post(
            f"/api/accounts/{uid}/assignments",
            json={
                "course_id": 1,
                "subject_id": 1,
                "term_id": 1,
                "reason": "Asignación docente autorizada para prueba",
            },
        ).status_code
        == 200
    )
    assignments = director.get("/api/school/config").json()["teacher_assignments"]
    grant = next(a for a in assignments if a["teacher_id"] == uid)
    assert (
        director.post(
            f"/api/school/grants/teaching/{grant['id']}/revoke",
            json={"reason": "Finaliza la asignación ficticia"},
        ).status_code
        == 200
    )
    with SessionLocal.begin() as db:
        db.execute(
            update(RoleAssignment)
            .where(
                RoleAssignment.user_id == users["directivo2"].id,
                RoleAssignment.role == "directivo",
            )
            .values(course_id=1)
        )
    limited = client("directivo2")
    for path in ["/api/school/config", "/api/audit", "/api/accounts"]:
        assert limited.get(path).status_code == 403
    assert (
        limited.post(
            "/api/notices",
            json={
                "title": "Aviso ficticio",
                "body": "No tiene alcance de escuela completa",
            },
        ).status_code
        == 403
    )
