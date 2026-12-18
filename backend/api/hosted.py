"""Production service. The simulation app is never imported."""

import os
from contextlib import asynccontextmanager
from pathlib import Path
from threading import Thread

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import credits, support, workspace
from .inspection import router


@asynccontextmanager
async def lifespan(app: FastAPI):
    if os.getenv("VENTURO_PROVIDER_CHECK"):
        from .checks import probe

        Thread(target=probe, daemon=True).start()
    yield


app = FastAPI(
    title="Venturo Tech",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
app.include_router(workspace.auth_router)
# Require a live session by default, including for provider metadata and local review.
# FastAPI reuses this dependency for the existing operator/admin role checks.
for protected in (router, workspace.router, support.router, credits.router):
    app.include_router(protected, dependencies=[Depends(workspace.session)])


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
        and request.url.path in ("/", "/dashboard", "/account", "/admin", "/inspect")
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
        "camera=(self), microphone=(self), geolocation=()"
        if request.url.path == "/inspect" and os.getenv("VENTURO_DICTATION") == "1"
        else "camera=(self), microphone=(), geolocation=()"
    )
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; "
        "script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
        "connect-src 'self' https: wss://streaming.assemblyai.com; media-src 'self' blob: https:; worker-src 'self' blob:; form-action 'self'"
    )
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/readyz", include_in_schema=False)
def readiness():
    if not (DIST / "index.html").is_file() or not any(
        (DIST / "assets").glob("index-*.js")
    ):
        raise HTTPException(503, "Waiting for the inspection workspace")
    return {"ready": True}


@app.get("/api/work/session")
def current_member(request: Request):
    if workspace.COOKIE not in request.cookies:
        return None
    try:
        return workspace.profile(workspace.session(request))
    except HTTPException as exc:
        if exc.status_code == 401:
            return None
        raise


@app.get("/account", include_in_schema=False)
def account():
    return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-store"})


@app.get("/", include_in_schema=False)
@app.get("/admin", include_in_schema=False)
@app.get("/dashboard", include_in_schema=False)
@app.get("/inspect", include_in_schema=False)
def dashboard(request: Request):
    member = current_member(request)
    path = request.url.path
    if not member:
        target = "/account?next=" + (path.lstrip("/") or "dashboard")
        source = request.query_params.get("source")
        if path == "/inspect" and source in ("file", "camera", "gateway"):
            target += "&source=" + source
        return RedirectResponse(target, 303, headers={"Cache-Control": "no-store"})
    if path == "/admin":
        workspace.admin(member)
    return account()


@app.get("/favicon.svg", include_in_schema=False)
def favicon():
    return FileResponse(DIST / "favicon.svg")


for folder in ("assets", "images", "licenses"):
    app.mount(
        "/" + folder, StaticFiles(directory=DIST / folder, check_dir=False), name=folder
    )
