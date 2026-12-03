import secrets
from datetime import timedelta
from pathlib import Path
from fastapi import FastAPI, Request, Response, Depends, HTTPException
from fastapi.responses import JSONResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from .config import settings, now, real_now
from .db import get_db, SessionLocal
from .models import User, School, LoginSession
from .security import current_user, sha, verify, DUMMY_HASH, rate_limit
from .schemas import LoginIn, LoginOut, IdentityOut
from .policy import course_ids
from .services import audit
from .routes import attendance, academics, workflows, feedback, reports, administration

app = FastAPI(
    title="EduTrack · Piloto local sintético",
    version="0.1.0",
    docs_url=None,
    openapi_url="/api/openapi.json",
    redoc_url=None,
)
for module in [attendance, academics, workflows, feedback, reports, administration]:
    app.include_router(module.router, prefix="/api")

app.mount(
    "/api/doc-assets",
    StaticFiles(directory=Path(__file__).resolve().parents[1] / "vendor/swagger"),
    name="doc-assets",
)


@app.get("/api/docs", response_class=HTMLResponse, include_in_schema=False)
def api_docs():
    return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>EduTrack API</title><link rel="stylesheet" href="/api/doc-assets/swagger-ui.css"></head><body><div id="swagger-ui"></div><script src="/api/doc-assets/swagger-ui-bundle.js"></script><script src="/api/doc-assets/init.js"></script></body></html>'


@app.middleware("http")
async def controls(request: Request, call_next):
    if request.method not in {"GET", "HEAD", "OPTIONS"} or request.url.path.startswith(
        "/api/reports/"
    ):
        limit, seconds = (30, 300) if request.url.path == "/api/auth/login" else (120, 60)
        if request.url.path in {"/api/messages", "/api/evaluations", "/api/misconduct"}:
            limit, seconds = 20, 3600
        key = sha(
            (
                None
                if request.url.path == "/api/auth/login"
                else request.cookies.get("edutrack_session")
            )
            or (request.client.host if request.client else "unknown")
        )
        try:
            await run_in_threadpool(
                rate_limit,
                request.url.path + ":" + key,
                10000 if settings.app_env == "test" else limit,
                seconds,
            )
        except HTTPException as exc:
            return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)
    response = await call_next(request)
    response.headers.update(
        {
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "Cache-Control": "no-store",
            "X-Frame-Options": "DENY",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        }
    )
    if response.status_code in {403, 404, 409, 423} and hasattr(request.state, "actor_id"):
        await run_in_threadpool(
            record_denial, request.state.actor_id, request.url.path, response.status_code
        )
    return response


def record_denial(actor_id, path, status):
    with SessionLocal.begin() as db:
        audit(db, db.get(User, actor_id), "denegado", "api", data={"path": path, "status": status})


@app.exception_handler(IntegrityError)
async def integrity(request, exc):
    return JSONResponse(
        {"detail": "Conflicto con un registro existente. Recargue y compruebe sus datos."},
        status_code=409,
    )


def identity(db, user):
    school = db.get(School, user.school_id)
    return dict(
        id=user.id,
        username=user.username,
        name=user.name,
        role=user.role,
        school=school.name,
        synthetic=school.synthetic,
        timezone=school.timezone,
        course_ids=course_ids(db, user),
        server_now=now(),
        simulated_clock=bool(settings.dev_clock),
    )


@app.get("/api/health")
def health(db=Depends(get_db, scope="function")):
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "mode": settings.app_env,
        "synthetic": True,
        "server_now": now(),
        "simulated_clock": bool(settings.dev_clock),
    }


@app.post("/api/auth/login", response_model=LoginOut)
def login(
    payload: LoginIn, request: Request, response: Response, db=Depends(get_db, scope="function")
):
    if request.headers.get("origin") != settings.allowed_origin:
        raise HTTPException(403, "Origen no permitido.")
    user = db.scalar(select(User).where(User.username == payload.username))
    valid = verify(user.password_hash if user else DUMMY_HASH, payload.password)
    if not user or not valid or not user.active:
        raise HTTPException(401, "Usuario o contraseña incorrectos.")
    token = secrets.token_urlsafe(32)
    csrf = secrets.token_urlsafe(32)
    db.add(
        LoginSession(
            school_id=user.school_id,
            user_id=user.id,
            token_hash=sha(token),
            csrf_hash=sha(csrf),
            expires=real_now() + timedelta(hours=settings.session_hours),
        )
    )
    response.set_cookie(
        "edutrack_session",
        token,
        httponly=True,
        samesite="strict",
        secure=settings.allowed_origin.startswith("https://"),
        max_age=settings.session_hours * 3600,
        path="/api",
    )
    audit(db, user, "login", "users", user.id)
    return {"csrf": csrf, "user": identity(db, user)}


@app.get("/api/auth/me", response_model=IdentityOut)
def me(user=Depends(current_user), db=Depends(get_db, scope="function")):
    return identity(db, user)


@app.post("/api/auth/logout")
def logout(
    request: Request,
    response: Response,
    user=Depends(current_user),
    db=Depends(get_db, scope="function"),
):
    db.delete(request.state.session)
    response.delete_cookie("edutrack_session", path="/api")
    return {"message": "Sesión cerrada."}
