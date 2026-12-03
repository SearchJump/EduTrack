import hashlib
import secrets
import time

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import HTTPException
from sqlalchemy import delete, select

from .db import Counter, Session, User

hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)
DUMMY = hasher.hash(secrets.token_urlsafe(24))


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def check_password(encoded, password):
    try:
        return hasher.verify(encoded, password)
    except (VerificationError, InvalidHashError):
        return False


def counter(db, key):
    # Atomic insert + row lock also works when two requests arrive together.
    from sqlalchemy.dialects.postgresql import insert as pg_insert
    from sqlalchemy.dialects.sqlite import insert as sqlite_insert

    insert = pg_insert if db.bind.dialect.name == "postgresql" else sqlite_insert
    db.execute(insert(Counter).values(key=key, value=0).on_conflict_do_nothing(index_elements=["key"]))
    return db.scalar(select(Counter).where(Counter.key == key).with_for_update())


def throttle(db, key, limit, window):
    db.execute(delete(Counter).where(Counter.expires > 0, Counter.expires < time.time()))
    c = counter(db, f"{key}:{int(time.time() // window)}")
    if c.value >= limit:
        db.commit()
        raise HTTPException(
            429, "Límite temporal alcanzado. Intente más tarde.", headers={"Retry-After": str(window)}
        )
    c.value += 1
    c.expires = time.time() + 2 * window
    db.commit()


def identify(db, token):
    session = db.get(Session, digest(token or ""))
    user = db.get(User, session.user_id) if session and session.expires > time.time() else None
    if not user or not user.active:
        raise HTTPException(401, "Inicie sesión con una cuenta autorizada.")
    return user, session


def revoke(db, user_id):
    db.execute(delete(Session).where(Session.user_id == user_id))


def require_role(user, *roles):
    if user.role not in roles:
        raise HTTPException(403, "Su cuenta no tiene permiso para esta acción.")
