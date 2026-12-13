from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppError(Exception):
    """Base application error rendered as `{"error": {"code", "message"}}`."""

    status_code = 500
    code = "INTERNAL_ERROR"
    message = "Terjadi kesalahan internal."

    def __init__(
        self,
        message: str | None = None,
        *,
        code: str | None = None,
        status_code: int | None = None,
    ) -> None:
        self.message = message or self.message
        if code is not None:
            self.code = code
        if status_code is not None:
            self.status_code = status_code
        super().__init__(self.message)


class InvalidRequestError(AppError):
    status_code = 400
    code = "INVALID_REQUEST"
    message = "Parameter permintaan tidak valid."


class NotFoundError(AppError):
    status_code = 404
    code = "NOT_FOUND"
    message = "Data tidak ditemukan."


class ModelUnavailableError(AppError):
    status_code = 503
    code = "MODEL_UNAVAILABLE"
    message = "Snapshot model prakiraan tidak tersedia."


def error_payload(code: str, message: str) -> dict[str, dict[str, str]]:
    return {"error": {"code": code, "message": message}}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_payload(exc.code, exc.message),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = exc.errors()
        first = errors[0] if errors else {}
        location = ".".join(
            str(part) for part in first.get("loc", []) if part not in ("query", "body", "path")
        )
        message = str(first.get("msg", "Parameter permintaan tidak valid."))
        if location:
            message = f"Parameter '{location}': {message}"
        return JSONResponse(
            status_code=400,
            content=error_payload("INVALID_REQUEST", message),
        )
