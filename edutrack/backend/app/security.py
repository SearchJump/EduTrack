import hashlib
import secrets
from datetime import timedelta
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from .config import settings, real_now
from .db import get_db, SessionLocal
from .models import User, LoginSession, RateBucket, School

passwords = PasswordHasher()
DUMMY_HASH = passwords.hash(secrets.token_urlsafe(32))


def sha(value):
    return hashlib.sha256(value.encode()).hexdigest()


def verify(encoded, password):
    try:
        return passwords.verify(encoded, password)
    except (VerificationError, ValueError):
        return False


def rate_limit(key, limit, seconds):
    with SessionLocal.begin() as db:
        db.execute(
            insert(RateBucket)
            .values(key=key, count=0, expires=real_now() + timedelta(seconds=seconds))
            .on_conflict_do_nothing(index_elements=["key"])
        )
        bucket = db.scalar(select(RateBucket).where(RateBucket.key == key).with_for_update())
        if bucket.expires <= real_now():
            bucket.count = 0
            bucket.expires = real_now() + timedelta(seconds=seconds)
        bucket.count += 1
        over = bucket.count > limit
    if over:
        raise HTTPException(429, "Demasiados intentos. Espere antes de reintentar.")


def current_user(request: Request, db=Depends(get_db, scope="function")):
    session = db.scalar(
        select(LoginSession).where(
            LoginSession.token_hash == sha(request.cookies.get("edutrack_session", "")),
            LoginSession.expires > real_now(),
        )
    )
    if not session:
        raise HTTPException(401, "Inicie sesión para continuar.")
    user = db.get(User, session.user_id)
    if not user or not user.active or user.school_id != session.school_id:
        raise HTTPException(401, "Sesión no válida.")
    request.state.actor_id = user.id
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        db.scalar(select(School).where(School.id == user.school_id).with_for_update())
    if request.method not in {"GET", "HEAD", "OPTIONS"}:
        if request.headers.get("origin") != settings.allowed_origin:
            raise HTTPException(403, "Origen no permitido.")
        if not secrets.compare_digest(
            sha(request.headers.get("x-csrf-token", "")), session.csrf_hash
        ):
            raise HTTPException(403, "Token CSRF no válido. Inicie sesión de nuevo.")
    request.state.session = session
    return user


def require_role(user, *roles):
    if user.role not in roles:
        raise HTTPException(403, "Su rol no permite esta acción.")


def tenant_row(db, model, row_id, user, lock=False):
    q = select(model).where(model.id == row_id, model.school_id == user.school_id)
    row = db.scalar(q.with_for_update() if lock else q)
    if not row:
        raise HTTPException(404, "Registro no disponible en su ámbito.")
    return row


def school_for(db, user):
    return db.get(School, user.school_id)
