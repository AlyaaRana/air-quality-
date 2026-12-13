from functools import lru_cache

from ..core.config import get_settings
from ..services.cache import InMemoryTTLCache
from ..services.forecast_service import ForecastService
from ..services.model_service import ModelService


@lru_cache
def get_forecast_service() -> ForecastService:
    settings = get_settings()
    return ForecastService(
        InMemoryTTLCache(settings.cache_ttl_seconds),
        snapshot_path=settings.model_snapshot_path or None,
        strict=settings.model_strict,
        stale_grace_days=settings.model_stale_grace_days,
    )


@lru_cache
def get_model_service() -> ModelService:
    settings = get_settings()
    return ModelService(
        snapshot_path=settings.model_snapshot_path or None,
        strict=settings.model_strict,
        stale_grace_days=settings.model_stale_grace_days,
    )
