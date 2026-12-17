# Build from the repository root so the runtime receives the checked-in
# checkpoints under models/production:
# docker build -f backend/Dockerfile -t ecovision-api .
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# libgomp is required by the CPU PyTorch runtime on Debian-based images.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

COPY backend/requirements.txt /tmp/requirements.txt
RUN pip install --upgrade pip && pip install -r /tmp/requirements.txt

COPY backend /app/backend
COPY models/production /app/models/production

WORKDIR /app/backend

# Prisma Client Python is generated inside the Linux image, not copied from Windows.
RUN python -m prisma generate --schema prisma/schema.prisma

EXPOSE 8000

# Render, Railway, and most Docker hosts provide PORT at runtime.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]

