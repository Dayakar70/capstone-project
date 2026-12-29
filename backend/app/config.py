from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "OpsDesk AI"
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
    def psycopg_dsn(self) -> str:
        """Convert SQLAlchemy postgresql+psycopg:// URL to plain postgresql:// DSN."""
        return self.database_url.replace("postgresql+psycopg://", "postgresql://").replace(
            "postgresql+psycopg2://", "postgresql://"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()
