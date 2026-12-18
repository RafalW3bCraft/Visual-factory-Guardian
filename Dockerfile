FROM node:24-bookworm-slim AS assets
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --no-fund --no-audit
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
WORKDIR /app
COPY requirements-render.txt ./
RUN pip install --no-cache-dir -r requirements-render.txt
COPY backend/__init__.py backend/
COPY backend/api/__init__.py backend/api/hosted.py backend/api/credits.py backend/api/workspace.py backend/api/support.py backend/api/checks.py backend/api/inspection.py backend/api/
COPY --from=assets /ui/dist/ frontend/dist/
USER 10001:10001
EXPOSE 10000
CMD ["sh", "-c", "exec python -m uvicorn backend.api.hosted:app --host 0.0.0.0 --port ${PORT:-10000} --limit-concurrency 48 --timeout-keep-alive 5 --no-access-log"]
