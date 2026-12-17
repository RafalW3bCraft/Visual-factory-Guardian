"""Same-origin production entry point. The standalone simulation API stays available."""

from pathlib import Path

from fastapi import HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .app import create_app
from .inspection import router

app = create_app()
app.include_router(router)
DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@app.middleware("http")
async def boundaries(request: Request, call_next):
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


@app.get("/dashboard", include_in_schema=False)
@app.get("/inspect", include_in_schema=False)
def dashboard():
    return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})


app.mount("/", StaticFiles(directory=DIST, html=True, check_dir=False), name="ui")
