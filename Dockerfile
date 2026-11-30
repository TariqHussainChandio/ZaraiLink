# syntax=docker/dockerfile:1
# The API image for hosts that only build a Dockerfile at the repository root and give the build none of the
# runtime variables (SnapDeploy). backend/Dockerfile is the one for compose and for hosts that can pass build
# arguments; keep the two in step. The difference: the disease-model weights (not in git, finding C5) are fetched
# from the private ml-models bucket when the container starts, with MODEL_WEIGHTS_URL from the environment.

FROM python:3.12-slim AS builder
COPY --from=ghcr.io/astral-sh/uv:0.12.18 /uv /usr/local/bin/uv
WORKDIR /app/backend
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY backend/pyproject.toml backend/uv.lock ./
# Production dependencies only; the lock is honoured exactly.
RUN uv sync --frozen --no-dev --no-install-project

FROM python:3.12-slim
RUN useradd --create-home --shell /usr/sbin/nologin appuser
WORKDIR /app/backend
COPY --from=builder --chown=appuser:appuser /app/backend/.venv /app/backend/.venv
COPY --chown=appuser:appuser backend/app ./app
COPY --chown=appuser:appuser scripts/fetch_model_weights.py /app/scripts/fetch_model_weights.py
ENV PATH="/app/backend/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER appuser
EXPOSE 8000
# `;` not `&&`: if the download fails the API still starts and only the leaf scan is unavailable (SRDS failure
# isolation). The download checks the pinned checksum.
CMD ["sh", "-c", "python /app/scripts/fetch_model_weights.py; exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
