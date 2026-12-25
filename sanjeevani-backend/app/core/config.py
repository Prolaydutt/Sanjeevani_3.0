from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"
    data_dir: str = "../data"

    database_url: str = "postgresql+asyncpg://sanjeevani:sanjeevani_secret@localhost:5432/sanjeevani"

    jwt_secret: str
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    cookie_secure: bool = False
    cookie_samesite: str = "lax"

    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/auth/google/callback"
    frontend_url: str = "http://localhost:3000"

    cors_origins: str = "http://localhost,http://localhost:3000"

    google_genai_api_key: str = ""
    geoapify_key: str = ""
    geoapify_api_key: str = ""

    # Email: Resend HTTPS API (production) & Mailpit SMTP (local dev)
    resend_api_key: str = ""
    smtp_user: str = ""
    smtp_pass: str = ""
    smtp_host: str = ""
    smtp_port: int = 0
    smtp_secure: bool | None = None
    from_email: str = ""
    support_email: str = ""

    @field_validator("smtp_port", mode="before")
    @classmethod
    def _empty_port_to_zero(cls, v: object) -> object:
        if v == "" or v is None:
            return 0
        return v

    @field_validator("smtp_secure", mode="before")
    @classmethod
    def _empty_secure_to_none(cls, v: object) -> object:
        if v == "":
            return None
        return v

    @property
    def resolved_geoapify_key(self) -> str:
        return self.geoapify_key.strip() or self.geoapify_api_key.strip()

    @property
    def resolved_data_dir(self) -> Path:
        p = Path(self.data_dir)
        if p.is_absolute():
            return p
        # Resolve relative to backend root or cwd
        backend_relative = Path(__file__).resolve().parents[2] / self.data_dir
        if backend_relative.exists():
            return backend_relative.resolve()
        return (Path.cwd() / self.data_dir).resolve()

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
