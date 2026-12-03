import time
import uuid

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    Float,
    ForeignKey,
    Integer,
    LargeBinary,
    MetaData,
    String,
    Text,
    UniqueConstraint,
    create_engine,
    text,
)
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.pool import StaticPool

SCHEMA = "edutrack_private"
Base = declarative_base(metadata=MetaData(schema=SCHEMA))


def uid():
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"
    id = Column(String, primary_key=True, default=uid)
    username = Column(String(80), unique=True, nullable=False)
    name = Column(String(120), nullable=False)
    password_hash = Column(Text, nullable=False)
    role = Column(String(20), nullable=False)
    active = Column(Boolean, nullable=False, default=True)


class Session(Base):
    __tablename__ = "sessions"
    token_hash = Column(String(64), primary_key=True)
    user_id = Column(String, ForeignKey(f"{SCHEMA}.users.id"), nullable=False, index=True)
    csrf = Column(String(64), nullable=False)
    expires = Column(Float, nullable=False, index=True)


class Document(Base):
    __tablename__ = "documents"
    id = Column(String, primary_key=True, default=uid)
    filename = Column(String(240), nullable=False)
    source = Column(String(240), nullable=False, default="")
    sha256 = Column(String(64), unique=True, nullable=False)
    mime = Column(String(40), nullable=False)
    size = Column(Integer, nullable=False)
    blob = Column(LargeBinary, nullable=True)
    storage_key = Column(String(160), nullable=True)
    status = Column(String(20), nullable=False, default="draft", index=True)
    draft = Column(JSON, nullable=False, default=dict)
    version = Column(Integer, nullable=False, default=1)
    created_at = Column(Float, nullable=False, default=time.time)
    created_by = Column(String, ForeignKey(f"{SCHEMA}.users.id"), nullable=False)


class Grade(Base):
    __tablename__ = "grades"
    id = Column(String, primary_key=True, default=uid)
    document_id = Column(String, ForeignKey(f"{SCHEMA}.documents.id"), nullable=False, index=True)
    student_key = Column(String(100), nullable=False)
    student_name = Column(String(140), nullable=False)
    year = Column(Integer, nullable=False)
    course = Column(String(40), nullable=False)
    division = Column(String(40), nullable=False)
    subject = Column(String(120), nullable=False)
    term = Column(Integer, nullable=False)
    kind = Column(String(20), nullable=False)
    raw_value = Column(String(120), nullable=False)
    value = Column(Float, nullable=True)
    notes = Column(String(500), nullable=False, default="")
    version = Column(Integer, nullable=False, default=1)
    approved_by = Column(String, ForeignKey(f"{SCHEMA}.users.id"), nullable=False)
    approved_at = Column(Float, nullable=False, default=time.time)
    __table_args__ = (UniqueConstraint("student_key", "year", "course", "division", "subject", "term"),)


class Audit(Base):
    __tablename__ = "audit"
    id = Column(String, primary_key=True, default=uid)
    at = Column(Float, nullable=False, default=time.time, index=True)
    actor = Column(String, nullable=False)
    action = Column(String(80), nullable=False)
    target = Column(String, nullable=False)
    details = Column(JSON, nullable=False, default=dict)


class Job(Base):
    __tablename__ = "jobs"
    id = Column(String, primary_key=True, default=uid)
    document_id = Column(String, ForeignKey(f"{SCHEMA}.documents.id"), unique=True, nullable=False)
    status = Column(String(20), nullable=False, default="pending")
    attempts = Column(Integer, nullable=False, default=0)
    updated_at = Column(Float, nullable=False, default=time.time)
    retry_at = Column(Float, nullable=False, default=0)
    error = Column(String(300), nullable=False, default="")
    actor = Column(String, nullable=False)


class Counter(Base):
    __tablename__ = "counters"
    key = Column(String(160), primary_key=True)
    value = Column(Integer, nullable=False, default=0)
    expires = Column(Float, nullable=False, default=0, index=True)


class GuideAnswer(Base):
    """Only fixed public guide topics; never student or authenticated content."""
    __tablename__ = "guide_answers"
    key = Column(String(64), primary_key=True)
    answer = Column(Text, nullable=False)
    model = Column(String(120), nullable=False)
    expires = Column(Float, nullable=False, index=True)


def connect(config):
    url = config.database_url.replace("postgres://", "postgresql+psycopg://", 1).replace(
        "postgresql://", "postgresql+psycopg://", 1
    )
    if url.startswith("sqlite"):
        engine = create_engine(
            url,
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
            execution_options={"schema_translate_map": {SCHEMA: None}},
        )
    else:
        engine = create_engine(
            url,
            pool_size=2,
            max_overflow=0,
            pool_pre_ping=True,
            pool_recycle=180,
            connect_args={
                "sslmode": "disable" if config.mode == "test" else "require",
                "connect_timeout": 10,
                "prepare_threshold": None,
            },
            hide_parameters=True,
        )
    return engine, sessionmaker(engine, expire_on_commit=False)


def initialize(engine):
    if engine.dialect.name == "postgresql":
        with engine.begin() as conn:
            # PostgreSQL checks database CREATE privileges even with IF NOT EXISTS.
            # A hosted runtime owns its existing schema, not the whole database.
            exists = conn.scalar(
                text("SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = :schema)"),
                {"schema": SCHEMA},
            )
            if not exists:
                conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {SCHEMA}"))
            conn.execute(text(f"REVOKE ALL ON SCHEMA {SCHEMA} FROM PUBLIC, anon, authenticated"))
    Base.metadata.create_all(engine)
    if engine.dialect.name == "postgresql":
        with engine.begin() as conn:
            for table in Base.metadata.sorted_tables:
                conn.execute(text(f'ALTER TABLE {SCHEMA}."{table.name}" ENABLE ROW LEVEL SECURITY'))
            conn.execute(
                text(f"REVOKE ALL ON ALL TABLES IN SCHEMA {SCHEMA} FROM PUBLIC, anon, authenticated")
            )


def audit(db, user, action, target, **details):
    db.add(Audit(actor=user.username, action=action, target=target, details=details))
