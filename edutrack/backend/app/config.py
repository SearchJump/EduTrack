from datetime import datetime, timezone
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")
    database_url: str = "postgresql+psycopg://edutrack:local@127.0.0.1:5432/edutrack"
    app_env: str = "local"
    synthetic_data: bool = True
    dev_clock: str | None = None
    allowed_origin: str = "http://localhost:8080"
    smtp_host: str = "mailpit"
    smtp_port: int = 1025
    email_enabled: bool = True
    session_hours: int = 8


settings = Settings()
if settings.app_env not in {"local", "test"} or not settings.synthetic_data:
    raise RuntimeError("This build is restricted to an isolated local synthetic pilot.")


def now():
    value = (
        datetime.fromisoformat(settings.dev_clock)
        if settings.dev_clock
        else datetime.now(timezone.utc)
    )
    if value.tzinfo is None:
        raise RuntimeError("DEV_CLOCK requires an explicit offset")
    return value.astimezone(timezone.utc)


def real_now():
    return datetime.now(timezone.utc)
