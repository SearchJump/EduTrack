import os
from dataclasses import dataclass, field


@dataclass
class Config:
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", ""))
    mode: str = field(default_factory=lambda: os.getenv("APP_ENV", "hosted"))
    origin: str = field(
        default_factory=lambda: os.getenv("APP_ORIGIN", os.getenv("RENDER_EXTERNAL_URL", "")).rstrip("/")
    )
    bootstrap_user: str = field(default_factory=lambda: os.getenv("BOOTSTRAP_USER", "coordinacion"))
    bootstrap_password: str = field(default_factory=lambda: os.getenv("BOOTSTRAP_PASSWORD", ""))
    groq_key: str = field(default_factory=lambda: os.getenv("GROQ_API_KEY", ""))
    groq_model: str = field(default_factory=lambda: os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b"))
    groq_guide_model: str = field(
        default_factory=lambda: os.getenv("GROQ_GUIDE_MODEL", "openai/gpt-oss-20b")
    )
    groq_guide_fallback: str = field(
        default_factory=lambda: os.getenv("GROQ_GUIDE_FALLBACK", "openai/gpt-oss-120b")
    )
    guide_daily_limit: int = field(
        default_factory=lambda: min(100, max(1, int(os.getenv("GUIDE_DAILY_LIMIT", "40"))))
    )
    chat_daily_limit: int = field(
        default_factory=lambda: min(200, max(1, int(os.getenv("CHAT_DAILY_LIMIT", "80"))))
    )
    ai_enabled: bool = field(default_factory=lambda: os.getenv("AI_ENABLED", "false").lower() == "true")
    ai_privacy_confirmed: bool = field(
        default_factory=lambda: os.getenv("GROQ_ZDR_CONFIRMED", "false").lower() == "true"
    )
    ai_daily_limit: int = field(
        default_factory=lambda: min(50, max(1, int(os.getenv("AI_DAILY_LIMIT", "20"))))
    )
    supabase_url: str = field(default_factory=lambda: os.getenv("SUPABASE_URL", "").rstrip("/"))
    supabase_secret: str = field(default_factory=lambda: os.getenv("SUPABASE_SECRET_KEY", ""))
    bucket: str = "edutrack-originals"
    document_limit: int = 100
    total_bytes_limit: int = 50 * 1024 * 1024

    @property
    def ai_ready(self):
        return bool(self.ai_enabled and self.groq_key and self.ai_privacy_confirmed)

    def validate(self):
        if self.mode not in {"hosted", "test", "development"}:
            raise RuntimeError("APP_ENV inválido")
        if self.mode == "hosted" and self.database_url:
            if not self.database_url.startswith(("postgres://", "postgresql://", "postgresql+psycopg://")):
                raise RuntimeError("El modo alojado requiere PostgreSQL persistente")
            if not self.origin.startswith("https://"):
                raise RuntimeError("APP_ORIGIN debe ser el origen HTTPS de Render")
        if bool(self.supabase_url) != bool(self.supabase_secret):
            raise RuntimeError("Configure SUPABASE_URL y SUPABASE_SECRET_KEY juntos")
        if self.supabase_url and not self.supabase_url.startswith("https://"):
            raise RuntimeError("Storage requiere HTTPS")
