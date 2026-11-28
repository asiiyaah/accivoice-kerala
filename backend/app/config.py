"""Application settings loaded from environment variables and .env files."""

from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "AcciVoice Kerala API"
    database_url: str = "sqlite:///./accivoice.db"
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:5173,http://127.0.0.1:5173"
    jwt_secret_key: str = Field(min_length=32)
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = Field(default=60, gt=0)
    demo_police_name: str = "Demo Police Officer"
    demo_police_email: str = "police@accivoice.demo"
    demo_police_password: str | None = None
    admin_name: str = "AcciVoice Administrator"
    admin_email: str = "admin@accivoice.local"
    admin_password: str | None = None
    reporter_claim_token_expire_minutes: int = Field(default=1440, gt=0)
    email_mode: Literal["mock", "smtp"] = "mock"
    public_app_url: str = "http://localhost:3000"
    smtp_host: str | None = None
    smtp_port: int = Field(default=587, gt=0, le=65535)
    smtp_username: str | None = None
    smtp_password: str | None = None
    smtp_from_email: str = "no-reply@accivoice.local"
    smtp_starttls: bool = True

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
