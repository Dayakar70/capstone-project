from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

_ROOT_ENV = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(_ROOT_ENV, ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "SmartSupport AI"
    app_version: str = "1.0.0"
    environment: str = "development"

    database_url: str = "postgresql+psycopg://opsdesk:opsdesk_pass@localhost:5432/opsdesk"
    cors_origins: str = "http://localhost:5173,http://localhost:3000,http://localhost:80,http://localhost"

    # LLM configuration: auto | gemini | openai | demo
    llm_provider: Literal["auto", "gemini", "openai", "demo"] = "auto"
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str | None = None
    openai_model: str = "gpt-4o-mini"

    # LangGraph memory backend: auto | postgres | memory
    checkpointer_backend: Literal["auto", "postgres", "memory"] = "auto"

    seed_on_startup: bool = True
    jwt_secret: str = "smartsupport-dev-secret-change-in-production-2027"
    jwt_expire_minutes: int = 720

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def effective_provider(self) -> str:
        if self.llm_provider == "gemini" and self.gemini_api_key:
            return "gemini"
        if self.llm_provider == "openai" and self.openai_api_key:
            return "openai"
        if self.llm_provider == "demo":
            return "demo"
        if self.llm_provider == "auto":
            if self.gemini_api_key:
                return "gemini"
            if self.openai_api_key:
                return "openai"
        return "demo"

    @property
    def is_postgres(self) -> bool:
        return self.database_url.startswith(("postgres://", "postgresql://", "postgresql+"))

    @property
    def sqlalchemy_database_url(self) -> str:
        """Normalize cloud provider postgres:// or postgresql:// URLs to psycopg v3."""
        if self.database_url.startswith("postgres://"):
            return "postgresql+psycopg://" + self.database_url[len("postgres://") :]
        if self.database_url.startswith("postgresql://"):
            return "postgresql+psycopg://" + self.database_url[len("postgresql://") :]
        return self.database_url

    @property
    def psycopg_dsn(self) -> str:
        """Convert SQLAlchemy / cloud URLs to plain postgresql:// DSN for psycopg."""
        url = self.database_url
        if url.startswith("postgres://"):
            return "postgresql://" + url[len("postgres://") :]
        return url.replace("postgresql+psycopg://", "postgresql://").replace(
            "postgresql+psycopg2://", "postgresql://"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
