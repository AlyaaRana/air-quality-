from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, loaded from environment variables or `.env`."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "NafasKota Forecast API"
    app_env: str = "development"
    cors_origins: str = "http://localhost:5173"
    cache_ttl_seconds: int = 300

    # AI model snapshot (empty path uses the packaged seed snapshot).
    model_snapshot_path: str = ""
    model_strict: bool = False
    model_stale_grace_days: int = 0

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
