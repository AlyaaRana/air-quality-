from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import __version__
from .api import routes_catalog, routes_forecast, routes_health, routes_model, routes_root
from .core.config import get_settings
from .core.errors import register_exception_handlers


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        version=__version__,
        description=(
            "Backend prakiraan kualitas udara NafasKota. Milestone 1 menyajikan "
            "data sintetis yang mengikuti kontrak frontend."
        ),
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            *settings.cors_origin_list,
            "https://air-quality-6ljv.vercel.app",
        ],        
        allow_credentials=False,
        allow_methods=["GET", "OPTIONS"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)

    app.include_router(routes_root.router)
    app.include_router(routes_health.router)
    app.include_router(routes_forecast.router)
    app.include_router(routes_model.router)
    app.include_router(routes_catalog.router)

    return app


app = create_app()
