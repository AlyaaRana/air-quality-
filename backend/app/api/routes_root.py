from fastapi import APIRouter

from .. import __version__
from ..core.config import get_settings

router = APIRouter(tags=["meta"])


@router.get("/")
def root() -> dict[str, str]:
    settings = get_settings()
    return {
        "service": settings.app_name,
        "version": __version__,
        "status": "ok",
        "docs": "/docs",
        "openapi": "/openapi.json",
    }
