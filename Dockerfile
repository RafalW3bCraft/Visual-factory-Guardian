FROM node:24-bookworm-slim AS assets
WORKDIR /ui
COPY frontend/package*.json ./
RUN npm ci --no-fund --no-audit
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 VFG_VISION_BACKEND=synthetic
WORKDIR /app
COPY requirements-render.txt ./
RUN pip install --no-cache-dir -r requirements-render.txt
COPY backend/ backend/
COPY configs/ configs/
COPY data/knowledge/ data/knowledge/
COPY data/manuals/ data/manuals/
COPY --from=assets /ui/dist/ frontend/dist/
USER 10001:10001
EXPOSE 10000
CMD ["sh", "-c", "exec python -m uvicorn backend.api.hosted:app --host 0.0.0.0 --port ${PORT:-10000} --limit-concurrency 48 --timeout-keep-alive 5 --no-access-log"]
