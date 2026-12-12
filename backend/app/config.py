import os
from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "JobBot AI"
    api_prefix: str = "/api"
    debug: bool = False
    database_url: str = Field(default="sqlite:///./jobbot.db")
    redis_url: str = Field(default="redis://localhost:6379/0")
    jwt_secret: str = Field(default="change-me-in-production")
    jwt_algorithm: str = "HS256"
    upload_dir: str = Field(default="uploads")
    openai_api_key: str = ""
    rapidapi_key: str = ""
    adzuna_app_id: str = ""
    adzuna_app_key: str = ""
    adzuna_country: str = "in"
    selenium_remote_url: str = ""
    cors_origins: str = (
        "http://localhost:5173,http://127.0.0.1:5173,"
        "http://localhost:5174,http://127.0.0.1:5174"
    )
    max_upload_size_mb: int = 10
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    frontend_url: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", case_sensitive=False)

    @field_validator("debug", mode="before")
    @classmethod
    def parse_debug(cls, value):
        if isinstance(value, str):
            normalized = value.strip().lower()
            if normalized in {"release", "prod", "production", "false", "0", "no", "off"}:
                return False
            if normalized in {"debug", "dev", "development", "true", "1", "yes", "on"}:
                return True
        return value

    @property
    def cors_origins_list(self):
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


BASE_DIR = Path(__file__).resolve().parent.parent


def resolve_upload_dir() -> Path:
    raw = get_settings().upload_dir
    if os.name == "nt" and raw.startswith(("/tmp/", "/tmp", "/app/")):
        target = BASE_DIR / "uploads"
    else:
        path = Path(raw)
        target = path if path.is_absolute() else (BASE_DIR / path)
    target.mkdir(parents=True, exist_ok=True)
    return target


UPLOAD_DIR = resolve_upload_dir()
