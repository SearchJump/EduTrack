import pathlib
import secrets
import time
import zipfile
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, FastAPI, File, HTTPException, Request, Response, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, func, select, text, tuple_
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from . import ai
from .chat import ChatAsk, PublicChat, VERSION as CHAT_VERSION
from .guide import PORTAL_ORIGIN
from .public_guide import PublicGuide, VERSION as GUIDE_VERSION
from .config import Config
from .limits import BodyLimitMiddleware
from .db import Audit, Counter, Document, Grade, Job, Session, User, audit, connect, initialize
from .domain import (
    CSV_FIELDS,
    Draft,
    DraftRow,
    csv_text,
    grade_dict,
    normalize,
    numeric,
    problems,
    row_key,
    summarize,
)
from .security import DUMMY, check_password, counter, digest, hasher, identify, require_role, revoke, throttle
from .storage import MAX_BATCH, Storage, unpack

BASE = "/Edutrack/api"
COOKIE = "edutrack_session"
WEB = pathlib.Path(__file__).resolve().parent.parent / "web"
PORTAL = WEB.parent / "portal" / "dist-demo"


class Login(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=200)


class SaveDraft(BaseModel):
    version: int = Field(ge=1)
    draft: Draft


class Approval(BaseModel):
    version: int = Field(ge=1)
    confirmed: Literal[True]


class NewUser(BaseModel):
    username: str = Field(min_length=3, max_length=80, pattern=r"^[a-zA-Z0-9_.-]+$")
    name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=14, max_length=200)
    role: Literal["owner", "reviewer", "viewer"]


class UserChange(BaseModel):
    active: bool | None = None
    password: str | None = Field(default=None, min_length=14, max_length=200)


class PasswordChange(BaseModel):
    current: str = Field(max_length=200)
    new: str = Field(min_length=14, max_length=200)


class Correction(BaseModel):
    version: int = Field(ge=1)
    kind: Literal["numeric", "code", "blank"]
    raw_value: str = Field(max_length=120)
    reason: str = Field(min_length=10, max_length=500)


class Ask(BaseModel):
    model_config = ConfigDict(extra="forbid")
    action: Literal["summary", "changes", "pending", "explain"] = "summary"
    question: str = Field(default="Explica los datos disponibles y sus límites.", max_length=1200)


class GuideAsk(BaseModel):
    model_config = ConfigDict(extra="forbid")
    topic: str = Field(max_length=30)


def public_user(user):
    return {
        "id": user.id,
        "username": user.username,
        "name": user.name,
        "role": user.role,
        "active": user.active,
    }


def document_dict(doc, detail=False):
    data = {
        k: getattr(doc, k)
        for k in ("id", "filename", "source", "sha256", "mime", "size", "status", "version", "created_at")
    }
    data["row_count"] = len(doc.draft.get("rows", []))
    if detail:
        data["draft"] = doc.draft
        data["problems"] = problems(Draft.model_validate(doc.draft)) if doc.status == "draft" else []
    return data


def create_app(config=None):
    config = config or Config()
    config.validate()
    engine, factory = connect(config) if config.database_url else (None, None)
    storage = Storage(config)
    public_guide_service = PublicGuide(config, factory)
    public_chat_service = PublicChat(config, factory)

    @asynccontextmanager
    async def lifespan(app):
        if engine:
            initialize(engine)
            with factory() as db:
                if not db.scalar(select(User.id).limit(1)):
                    if len(config.bootstrap_password) >= 14:
                        db.add(
                            User(
                                username=config.bootstrap_user,
                                name="Coordinación",
                                role="owner",
                                password_hash=hasher.hash(config.bootstrap_password),
                            )
                        )
                        db.commit()
                db.execute(delete(Session).where(Session.expires < time.time()))
                db.execute(delete(Counter).where(Counter.expires > 0, Counter.expires < time.time()))
                db.commit()
        yield
        if engine:
            engine.dispose()

    app = FastAPI(
        title="EduTrack · prueba alojada", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None
    )
    app.state.factory, app.state.config = factory, config
    app.state.public_guide = public_guide_service
    app.state.public_chat = public_chat_service
    app.add_middleware(BodyLimitMiddleware, max_bytes=MAX_BATCH + 65536)

    @app.middleware("http")
    async def protections(request, call_next):
        public_guide = request.url.path in {BASE + "/guide", BASE + "/chat", BASE + "/demo-extract"}
        request_origin = request.headers.get("origin", "")
        guide_origin = request_origin in {config.origin, PORTAL_ORIGIN}
        if public_guide and request.method == "OPTIONS" and guide_origin:
            return Response(status_code=204, headers={
                "Access-Control-Allow-Origin": request_origin,
                "Access-Control-Allow-Methods": "POST, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type",
                "Vary": "Origin",
            })
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            if request_origin != config.origin and not (public_guide and guide_origin):
                return JSONResponse({"detail": "Origen no autorizado."}, 403)
            length = request.headers.get("content-length", "")
            if not length.isdigit() or int(length) > MAX_BATCH + 65536:
                return JSONResponse({"detail": "Carga demasiado grande o sin tamaño declarado."}, 413)
        response = await call_next(request)
        if public_guide and guide_origin:
            response.headers["Access-Control-Allow-Origin"] = request_origin
            response.headers["Vary"] = "Origin"
        response.headers.update(
            {
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
                "Referrer-Policy": "no-referrer",
                "X-Frame-Options": "DENY",
                "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
                "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; "
                "img-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
            }
        )
        if config.mode == "hosted":
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        if request.url.path.startswith("/Edutrack/demo/"):
            # The React demo uses inline numeric chart styles; scripts remain self-only.
            response.headers["Content-Security-Policy"] = response.headers["Content-Security-Policy"].replace(
                "style-src 'self';", "style-src 'self' 'unsafe-inline';"
            )
        return response

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return JSONResponse({"detail": "Datos inválidos. Revise los campos y sus límites."}, 422)

    @app.exception_handler(IntegrityError)
    async def conflict(request, exc):
        return JSONResponse(
            {"detail": "Ya existe un registro con esa identidad. No se aplicaron cambios."}, 409
        )

    @app.exception_handler(SQLAlchemyError)
    async def database_error(request, exc):
        # Do not leak DB URLs, bound parameters, student records or credentials into responses.
        return JSONResponse(
            {"detail": "La base no está disponible. Espere a que se reactive y reintente."}, 503
        )

    def database():
        if factory is None:
            raise HTTPException(503, "Falta conectar PostgreSQL. Configure DATABASE_URL en Render.")
        with factory() as db:
            yield db

    def auth(request: Request, db=Depends(database)):
        user, session = identify(db, request.cookies.get(COOKIE))
        if request.method not in {"GET", "HEAD"} and not secrets.compare_digest(
            session.csrf, request.headers.get("x-csrf-token", "")
        ):
            raise HTTPException(403, "Sesión desactualizada. Recargue la página.")
        return user

    def doc_for(db, id, user, lock=False):
        require_role(user, "owner", "reviewer")
        query = select(Document).where(Document.id == id)
        doc = db.scalar(query.with_for_update() if lock else query)
        if not doc:
            raise HTTPException(404, "Documento no encontrado.")
        return doc

    def ai_budget(db):
        if not config.ai_ready:
            raise HTTPException(
                503, "La ayuda de IA no está disponible ahora. Podés continuar con la revisión manual."
            )
        throttle(db, "rate:ai:minute", 1, 60)
        throttle(db, "rate:ai:day", config.ai_daily_limit, 86400)

    @app.get("/healthz")
    def health():
        if factory:
            with factory() as db:
                db.execute(text("SELECT 1"))
        return {"status": "ok", "database_configured": bool(engine)}

    @app.get(BASE + "/status")
    def status():
        return {
            "database_configured": bool(engine),
            "ai_ready": config.ai_ready,
            "ai_key_configured": bool(config.groq_key),
            "ai_enabled": config.ai_enabled,
            "privacy_confirmed": config.ai_privacy_confirmed,
            "guide_ready": bool(config.groq_key and config.ai_enabled),
            "guide_model": config.groq_guide_model,
            "guide_fallback_model": config.groq_guide_fallback,
            "guide_version": GUIDE_VERSION,
            "chat_ready": config.ai_ready,
            "chat_version": CHAT_VERSION,
            "mode": "Prueba alojada" if config.mode == "hosted" else "Prueba local",
        }

    @app.post(BASE + "/guide")
    def guide(payload: GuideAsk):
        return public_guide_service.answer(payload.topic)

    @app.post(BASE + "/chat")
    def chat(payload: ChatAsk):
        return public_chat_service.answer(payload)

    @app.post(BASE + "/demo-extract")
    def demo_extract(payload: GuideAsk, db=Depends(database)):
        if payload.topic != "synthetic-sheet":
            raise HTTPException(422, "Esta prueba usa únicamente la planilla simulada incluida.")
        ai_budget(db)
        try:
            draft = ai.extract(config, (WEB / "demo-planilla.png").read_bytes(), "image/png")
            return {"draft": draft, "simulated": True, "mode": "ai_transcription"}
        except ai.ProviderError:
            raise HTTPException(503, "No pudimos preparar el borrador con IA. Podés reintentar más tarde o cargar el ejemplo manual.") from None

    @app.post(BASE + "/login")
    def login(payload: Login, request: Request, response: Response, db=Depends(database)):
        username = normalize(payload.username)
        throttle(db, "rate:login:global", 100, 900)
        throttle(db, "rate:login:user:" + digest(username), 10, 900)
        user = db.scalar(select(User).where(User.username == username))
        valid = check_password(user.password_hash if user else DUMMY, payload.password)
        if not user or not valid or not user.active:
            raise HTTPException(401, "Usuario o contraseña incorrectos.")
        token, csrf = secrets.token_urlsafe(40), secrets.token_urlsafe(32)
        db.add(Session(token_hash=digest(token), user_id=user.id, csrf=csrf, expires=time.time() + 8 * 3600))
        audit(db, user, "login", user.id)
        db.commit()
        response.set_cookie(
            COOKIE,
            token,
            max_age=8 * 3600,
            httponly=True,
            secure=config.mode == "hosted",
            samesite="strict",
            path="/Edutrack",
        )
        return {"user": public_user(user), "csrf": csrf}

    @app.get(BASE + "/me")
    def me(request: Request, user=Depends(auth), db=Depends(database)):
        _, session = identify(db, request.cookies.get(COOKIE))
        return {"user": public_user(user), "csrf": session.csrf}

    @app.post(BASE + "/logout")
    def logout(request: Request, response: Response, user=Depends(auth), db=Depends(database)):
        db.execute(delete(Session).where(Session.token_hash == digest(request.cookies.get(COOKIE, ""))))
        db.commit()
        response.delete_cookie(COOKIE, path="/Edutrack")
        return {"ok": True}

    @app.post(BASE + "/password")
    def password(payload: PasswordChange, user=Depends(auth), db=Depends(database)):
        if not check_password(user.password_hash, payload.current):
            raise HTTPException(403, "La contraseña actual no coincide.")
        user.password_hash = hasher.hash(payload.new)
        revoke(db, user.id)
        audit(db, user, "password_changed", user.id)
        db.commit()
        return {"ok": True}

    @app.get(BASE + "/users")
    def users(user=Depends(auth), db=Depends(database)):
        require_role(user, "owner")
        return [public_user(u) for u in db.scalars(select(User).order_by(User.username))]

    @app.post(BASE + "/users", status_code=201)
    def create_user(payload: NewUser, user=Depends(auth), db=Depends(database)):
        require_role(user, "owner")
        new = User(
            username=normalize(payload.username),
            name=payload.name,
            role=payload.role,
            password_hash=hasher.hash(payload.password),
        )
        db.add(new)
        db.flush()
        audit(db, user, "user_created", new.id, role=new.role)
        db.commit()
        return public_user(new)

    @app.patch(BASE + "/users/{id}")
    def change_user(id: str, payload: UserChange, user=Depends(auth), db=Depends(database)):
        require_role(user, "owner")
        target = db.get(User, id)
        if not target:
            raise HTTPException(404, "Cuenta no encontrada.")
        if target.role == "owner" and payload.active is False:
            raise HTTPException(409, "Las cuentas de coordinación no se desactivan desde este piloto.")
        if payload.active is not None:
            target.active = payload.active
        if payload.password:
            target.password_hash = hasher.hash(payload.password)
        revoke(db, target.id)
        audit(db, user, "user_updated", id, active=target.active, password_reset=bool(payload.password))
        db.commit()
        return public_user(target)

    @app.get(BASE + "/documents")
    def documents(user=Depends(auth), db=Depends(database)):
        require_role(user, "owner", "reviewer")
        return [document_dict(d) for d in db.scalars(select(Document).order_by(Document.created_at.desc()))]

    @app.post(BASE + "/documents", status_code=201)
    def upload(file: UploadFile = File(...), user=Depends(auth), db=Depends(database)):
        require_role(user, "owner", "reviewer")
        data = file.file.read(MAX_BATCH + 1)
        try:
            files = unpack(file.filename or "archivo", data)
        except (ValueError, OSError, zipfile.BadZipFile, RuntimeError) as exc:
            raise HTTPException(422, "Archivo inválido: " + str(exc)[:180]) from None
        counter(db, "storage-lock")
        used = db.scalar(select(func.coalesce(func.sum(Document.size), 0)))
        count = db.scalar(select(func.count()).select_from(Document))
        unique = {item["sha256"]: item for item in files}
        known = set(db.scalars(select(Document.sha256).where(Document.sha256.in_(unique))))
        new_files = [v for k, v in unique.items() if k not in known]
        if (
            count + len(new_files) > config.document_limit
            or used + sum(f["size"] for f in new_files) > config.total_bytes_limit
        ):
            raise HTTPException(
                413, "Límite del piloto: 100 originales y 50 MB. No se amplía con servicios pagos."
            )
        created = []
        for item in new_files:
            if config.supabase_url:
                key = "originals/" + item["sha256"]
                storage.put(key, item["blob"], item["mime"])
                item["storage_key"], item["blob"] = key, None
            doc = Document(**item, created_by=user.id)
            db.add(doc)
            db.flush()
            audit(db, user, "document_uploaded", doc.id, sha256=doc.sha256, bytes=doc.size)
            created.append(document_dict(doc))
        db.commit()
        return {"created": created, "duplicates": len(files) - len(new_files)}

    @app.get(BASE + "/documents/{id}")
    def document(id: str, user=Depends(auth), db=Depends(database)):
        doc = doc_for(db, id, user)
        data = document_dict(doc, True)
        job = db.scalar(select(Job).where(Job.document_id == id))
        data["job"] = (
            {k: getattr(job, k) for k in ("id", "status", "attempts", "retry_at", "error")} if job else None
        )
        return data

    @app.get(BASE + "/documents/{id}/original")
    def original(id: str, user=Depends(auth), db=Depends(database)):
        doc = doc_for(db, id, user)
        return Response(
            storage.get(doc),
            media_type=doc.mime,
            headers={
                "Content-Disposition": 'inline; filename="original'
                + ('.csv"' if doc.mime == "text/csv" else '.jpg"')
            },
        )

    @app.put(BASE + "/documents/{id}/draft")
    def save_draft(id: str, payload: SaveDraft, user=Depends(auth), db=Depends(database)):
        doc = doc_for(db, id, user, True)
        if doc.status != "draft" or doc.version != payload.version:
            raise HTTPException(409, "Otra persona modificó o aprobó el documento. Recargue antes de editar.")
        doc.draft, doc.version = payload.draft.model_dump(), doc.version + 1
        audit(db, user, "draft_saved", id, version=doc.version, rows=len(payload.draft.rows))
        db.commit()
        return document_dict(doc, True)

    @app.post(BASE + "/documents/{id}/approve")
    def approve(id: str, payload: Approval, user=Depends(auth), db=Depends(database)):
        doc = doc_for(db, id, user, True)
        if doc.status == "approved":
            return {"status": "approved", "already_approved": True}
        if doc.version != payload.version:
            raise HTTPException(409, "La versión cambió. Recargue y revise nuevamente.")
        draft = Draft.model_validate(doc.draft)
        errors = problems(draft)
        if errors:
            raise HTTPException(422, {"message": "La revisión todavía tiene pendientes.", "problems": errors})
        # Serialize the short approval transaction, then report a useful conflict before inserting.
        # The database unique constraint remains the final integrity backstop.
        counter(db, "approval-lock")
        keys = [row_key(row) for row in draft.rows]
        duplicate = db.scalar(
            select(Grade.id)
            .where(
                tuple_(
                    Grade.student_key, Grade.year, Grade.course, Grade.division, Grade.subject, Grade.term
                ).in_(keys)
            )
            .limit(1)
        )
        if duplicate:
            raise HTTPException(
                409,
                "Una de las notas ya fue aprobada en otro documento. "
                "Quite la fila repetida o solicite una corrección; no se incorporó ninguna fila.",
            )
        for row in draft.rows:
            key, year, course, division, subject, term = row_key(row)
            db.add(
                Grade(
                    document_id=id,
                    student_key=key,
                    student_name=row.student_name,
                    year=year,
                    course=course,
                    division=division,
                    subject=subject,
                    term=term,
                    kind=row.kind,
                    raw_value=row.raw_value,
                    value=numeric(row),
                    notes=row.notes,
                    approved_by=user.id,
                )
            )
        db.flush()  # A conflicting grade rejects the WHOLE transaction; never overwrite existing marks.
        doc.status, doc.version = "approved", doc.version + 1
        audit(db, user, "document_approved", id, version=doc.version, rows=len(draft.rows))
        db.commit()
        return {"status": "approved", "rows": len(draft.rows), "already_approved": False}

    @app.post(BASE + "/documents/{id}/extract")
    def extract(id: str, user=Depends(auth), db=Depends(database)):
        doc = doc_for(db, id, user, True)
        if doc.status != "draft" or doc.draft.get("rows"):
            raise HTTPException(
                409, "La IA solo puede iniciar un borrador vacío; conserva el trabajo ya revisado."
            )
        if doc.mime not in {"image/jpeg", "image/png"}:
            raise HTTPException(422, "El CSV ya contiene su borrador. La IA se usa para imágenes.")
        if not config.ai_ready:
            raise HTTPException(503, "La IA está desactivada. Puede continuar la revisión manual.")
        job = db.scalar(select(Job).where(Job.document_id == id).with_for_update())
        now = time.time()
        if job and (job.retry_at > now or (job.status == "running" and now - job.updated_at < 120)):
            raise HTTPException(409, "Extracción en curso o esperando su plazo de reintento.")
        if job and job.attempts >= 3:
            raise HTTPException(409, "Se alcanzaron tres intentos. Continúe con transcripción manual.")
        if not job:
            job = Job(document_id=id, actor=user.username)
            db.add(job)
            db.flush()
        job.status, job.updated_at = "pending", now
        db.commit()
        ai_budget(db)
        # Re-acquire the locks after budget transactions; a second request cannot start the same job.
        doc = doc_for(db, id, user, True)
        job = db.scalar(select(Job).where(Job.document_id == id).with_for_update())
        if doc.draft.get("rows") or (job.status == "running" and now - job.updated_at < 120):
            raise HTTPException(409, "El documento ya está en proceso.")
        job.status, job.attempts, job.updated_at, job.error = "running", job.attempts + 1, time.time(), ""
        version = doc.version
        db.commit()
        try:
            output = ai.extract(config, storage.get(doc), doc.mime)
            db.expire_all()
            doc = doc_for(db, id, user, True)
            job = db.scalar(select(Job).where(Job.document_id == id).with_for_update())
            if doc.version != version or doc.status != "draft":
                raise ai.ProviderError(
                    "Se guardaron cambios manuales durante la extracción. Se conservaron esos cambios."
                )
            doc.draft, doc.version = output, doc.version + 1
            job.status, job.error, job.updated_at = "done", "", time.time()
            audit(db, user, "ai_draft_created", id, model=config.groq_model, version=doc.version)
            db.commit()
        except (ai.ProviderError, HTTPException) as exc:
            db.rollback()
            job = db.scalar(select(Job).where(Job.document_id == id).with_for_update())
            job.status, job.error = "error", str(exc)[:300]
            job.retry_at, job.updated_at = time.time() + getattr(exc, "retry_after", 60), time.time()
            db.commit()
            raise HTTPException(503, {"message": job.error, "retry_at": job.retry_at}) from None
        return document_dict(doc, True)

    def filtered(db, year=None, course="", division="", subject="", search=""):
        q = select(Grade)
        for key, value in (("year", year), ("course", course), ("division", division), ("subject", subject)):
            if value:
                q = q.where(getattr(Grade, key) == (normalize(value) if isinstance(value, str) else value))
        if search:
            # Escape SQL LIKE wildcards; parameters are always bound.
            q = q.where(
                Grade.student_name.ilike(
                    "%" + search.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%",
                    escape="\\",
                )
            )
        return list(db.scalars(q.order_by(Grade.student_name, Grade.subject, Grade.term)))

    @app.get(BASE + "/grades")
    def grades(
        year: int | None = None,
        course: str = "",
        division: str = "",
        subject: str = "",
        search: str = "",
        user=Depends(auth),
        db=Depends(database),
    ):
        return [grade_dict(g) for g in filtered(db, year, course, division, subject, search)]

    @app.get(BASE + "/dashboard")
    def dashboard(
        year: int | None = None,
        course: str = "",
        division: str = "",
        subject: str = "",
        user=Depends(auth),
        db=Depends(database),
    ):
        result = summarize(filtered(db, year, course, division, subject))
        result["documents"] = db.scalar(select(func.count()).select_from(Document))
        result["pending"] = db.scalar(
            select(func.count()).select_from(Document).where(Document.status == "draft")
        )
        return result

    @app.patch(BASE + "/grades/{id}")
    def correct(id: str, payload: Correction, user=Depends(auth), db=Depends(database)):
        require_role(user, "owner")
        grade = db.scalar(select(Grade).where(Grade.id == id).with_for_update())
        if not grade:
            raise HTTPException(404, "Registro no encontrado.")
        if grade.version != payload.version:
            raise HTTPException(409, "La nota cambió. Recargue antes de corregir.")
        row = DraftRow(kind=payload.kind, raw_value=payload.raw_value)
        if (
            row.kind == "numeric"
            and numeric(row) is None
            or row.kind == "blank"
            and row.raw_value
            or row.kind == "code"
            and not row.raw_value
        ):
            raise HTTPException(422, "El valor no corresponde al tipo de registro.")
        before = {"kind": grade.kind, "raw_value": grade.raw_value, "value": grade.value}
        grade.kind, grade.raw_value, grade.value, grade.version = (
            row.kind,
            row.raw_value,
            numeric(row),
            grade.version + 1,
        )
        audit(
            db,
            user,
            "grade_corrected",
            id,
            before=before,
            after={"kind": grade.kind, "raw_value": grade.raw_value, "value": grade.value},
            reason=payload.reason,
        )
        db.commit()
        return grade_dict(grade)

    @app.get(BASE + "/export.csv")
    def export(
        year: int | None = None,
        course: str = "",
        division: str = "",
        subject: str = "",
        search: str = "",
        user=Depends(auth),
        db=Depends(database),
    ):
        rows = [grade_dict(g) for g in filtered(db, year, course, division, subject, search)]
        audit(db, user, "csv_exported", "grades", rows=len(rows))
        db.commit()
        fields = [k for k in CSV_FIELDS if k != "checked"] + ["id", "document_id", "value", "version"]
        return Response(
            csv_text(rows, fields),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="edutrack-notas-verificadas.csv"'},
        )

    @app.get(BASE + "/template.csv")
    def template(user=Depends(auth)):
        row = {
            "student_key": "DEMO-001",
            "student_name": "Estudiante de ejemplo",
            "year": 2026,
            "course": "6",
            "division": "C",
            "subject": "Matemática",
            "term": 1,
            "kind": "numeric",
            "raw_value": "8",
            "notes": "Ejemplo ficticio; reemplazar",
            "checked": False,
        }
        return Response(
            csv_text([row], CSV_FIELDS),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="plantilla-edutrack.csv"'},
        )

    @app.post(BASE + "/assistant")
    def assistant(payload: Ask, user=Depends(auth), db=Depends(database)):
        summary = summarize(filtered(db))
        if payload.action == "changes":
            return {
                "mode": "verified",
                "text": "Comparaciones verificadas de la misma materia entre trimestres consecutivos.",
                "evidence": summary["changes"],
                "coverage_note": summary["coverage_note"],
            }
        if payload.action == "pending":
            require_role(user, "owner", "reviewer")
            docs = list(db.scalars(select(Document).where(Document.status == "draft")))
            return {
                "mode": "verified",
                "text": f"Hay {len(docs)} documentos pendientes de revisión.",
                "evidence": [
                    {"id": d.id, "filename": d.filename, "problems": problems(Draft.model_validate(d.draft))}
                    for d in docs
                ],
            }
        if payload.action == "explain":
            ai_budget(db)
            try:
                answer = ai.explain(config, payload.question, summary)
            except ai.ProviderError as exc:
                raise HTTPException(503, str(exc)) from None
            audit(db, user, "ai_summary_requested", "aggregate", model=config.groq_model)
            db.commit()
            return {
                "mode": "ai_draft",
                "text": answer,
                "evidence": summary,
                "coverage_note": summary["coverage_note"],
            }
        return {
            "mode": "verified",
            "text": f"{summary['students']} estudiantes con {summary['records']} registros aprobados. "
            f"{summary['numeric_records']} notas numéricas, {summary['blank_records']} blancos y {summary['code_records']} códigos.",
            "evidence": summary,
            "coverage_note": summary["coverage_note"],
        }

    @app.get(BASE + "/audit")
    def history(user=Depends(auth), db=Depends(database)):
        require_role(user, "owner")
        return [
            {k: getattr(a, k) for k in ("id", "at", "actor", "action", "target", "details")}
            for a in db.scalars(select(Audit).order_by(Audit.at.desc()).limit(300))
        ]

    @app.get(BASE + "/settings")
    def settings(user=Depends(auth), db=Depends(database)):
        require_role(user, "owner")
        db.execute(text("SELECT 1"))
        return {
            "database": "connected",
            "storage": "Supabase Storage privado" if config.supabase_url else "PostgreSQL privado",
            "ai_ready": config.ai_ready,
            "key_configured": bool(config.groq_key),
            "ai_enabled": config.ai_enabled,
            "privacy_confirmed": config.ai_privacy_confirmed,
            "ai_daily_limit": config.ai_daily_limit,
            "documents": db.scalar(select(func.count()).select_from(Document)),
            "bytes_used": db.scalar(select(func.coalesce(func.sum(Document.size), 0))),
            "document_limit": config.document_limit,
            "bytes_limit": config.total_bytes_limit,
        }

    @app.get("/")
    @app.get("/Edutrack")
    def redirect():
        return RedirectResponse("/Edutrack/")

    @app.get("/Edutrack/")
    def index():
        return FileResponse(WEB / "index.html")

    if PORTAL.is_dir():
        app.mount("/Edutrack/demo", StaticFiles(directory=PORTAL, html=True), name="demo")
    app.mount("/Edutrack/assets", StaticFiles(directory=WEB), name="assets")
    return app


app = create_app()
