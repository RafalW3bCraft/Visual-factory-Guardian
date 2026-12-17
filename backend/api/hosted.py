"""Same-origin production entry point. The standalone simulation API stays available."""

import os
from pathlib import Path

from fastapi import HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import support, workspace
from .app import create_app
from .inspection import router

app = create_app()
app.include_router(router)
app.include_router(workspace.router)
app.include_router(support.router)


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, exc):
    return JSONResponse(
        {
            "detail": "Check your input. Use a valid email and a password of 15 to 128 characters."
            if request.url.path in ("/api/work/register", "/api/work/login")
            else "Invalid request fields."
        },
        422,
    )


DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@app.middleware("http")
async def boundaries(request: Request, call_next):
    canonical = os.getenv("VENTURO_ORIGIN")
    if (
        canonical
        and request.method == "GET"
        and request.url.path in ("/account", "/admin", "/inspect")
        and "https://" + request.headers.get("host", "") != canonical
    ):
        return RedirectResponse(canonical + request.url.path, 307)
    if request.url.path.startswith("/api/work/") and request.method != "GET":
        origin = os.getenv("VENTURO_ORIGIN") or str(request.base_url).rstrip("/")
        if (
            request.headers.get("origin") != origin
            or request.headers.get("content-type", "").split(";")[0]
            != "application/json"
        ):
            return JSONResponse(
                {"detail": "Use the workspace on the primary domain."}, 403
            )
        size = request.headers.get("content-length", "")
        if (
            not size.isdigit()
            or len(size) > 7
            or int(size) > 320000
            or "transfer-encoding" in request.headers
        ):
            return JSONResponse(
                {"detail": "Request exceeds the inspection limit."}, 413
            )
    if request.url.path == "/api/v1/review" and os.getenv("VENTURO_ORIGIN"):
        return JSONResponse({"detail": "Sign in as an operator."}, 403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = (
        "camera=(self), microphone=(), geolocation=()"
    )
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; "
        "script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
        "connect-src 'self' https:; media-src 'self' blob: https:; worker-src 'self' blob:; form-action 'self'"
    )
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/readyz", include_in_schema=False)
def readiness(request: Request):
    if not (DIST / "index.html").is_file() or request.app.state.backend is None:
        raise HTTPException(503, "Waiting for frontend or analysis service")
    return {"ready": True, "simulation": request.app.state.backend_kind}


@app.get("/account", include_in_schema=False)
@app.get("/admin", include_in_schema=False)
@app.get("/dashboard", include_in_schema=False)
@app.get("/inspect", include_in_schema=False)
def dashboard():
    return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})


app.mount("/", StaticFiles(directory=DIST, html=True, check_dir=False), name="ui")
