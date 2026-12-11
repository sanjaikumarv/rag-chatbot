# Deployment Guide

## Prerequisites
- Node.js 22+ / 24+
- PostgreSQL 16+, Redis 7+, Qdrant 1.x (provided via root `docker-compose.yml`)

## 1. Infrastructure
```bash
docker compose up -d
```

## 2. Backend Build, Migration, API, and Worker
```bash
cd backend
pnpm install --frozen-lockfile
cp .env.example .env
# Set JWT_SECRET, DATABASE_URL, REDIS_HOST, QDRANT_URL, and LLM/Embedding API keys
pnpm run migrate
pnpm run build

# Process 1: API Server
pnpm run start:prod

# Process 2: Independent Ingestion Worker (scale horizontally as needed)
pnpm run worker:prod
```

## 3. Frontend Build & Run
```bash
cd frontend
npm ci
cp .env.example .env.local
# Set NEXT_PUBLIC_API_URL to your public API /api base URL
npm run build
npm run start
```

## 4. Object Storage Switch (Local → S3/Cloud)
Update `backend/.env`:
```env
STORAGE_PROVIDER=s3
S3_BUCKET=your-rag-bucket
S3_REGION=us-east-1
S3_ENDPOINT=https://s3.amazonaws.com
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
```
No application code changes are required (`StorageProviderFactory` selects `S3StorageAdapter`).

## 5. Health Probes
- Liveness: `GET /health/live`
- Readiness: `GET /health/ready` (verifies PostgreSQL, Redis, and Qdrant connectivity)
