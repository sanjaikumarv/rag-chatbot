# API Documentation

Base URL: `http://localhost:3001/api` (health routes at `/health/live` and `/health/ready`).
All routes except `/auth/register`, `/auth/login`, `/`, and `/health/*` require `Authorization: Bearer <jwt>` (or `?token=<jwt>` on SSE endpoints).

## Authentication & Tenants
- `POST /api/auth/register` — Create user, default tenant workspace (`OWNER`), and issue JWT.
- `POST /api/auth/login` — Authenticate and receive JWT + memberships.
- `POST /api/auth/switch-tenant` — Issue scoped JWT for another tenant membership.
- `GET /api/auth/me` — Current user context & memberships.
- `GET /api/tenants/current` — Active tenant & `corpus_version`.
- `GET /api/tenants/settings` / `PATCH /api/tenants/settings` (`OWNER | ADMIN`) — Tenant RAG & cache settings (no secrets returned).
- `GET /api/tenants/members` / `POST /api/tenants/members` (`OWNER | ADMIN`) — List or upsert workspace members.

## Documents & Real-Time Progress
- `POST /api/documents/upload` (`OWNER | ADMIN | MEMBER`) — Multipart `file`, optional `title`, `priority`.
- `GET /api/documents?page=1&limit=20` — Paginated tenant document list.
- `GET /api/documents/:id` — Document details, versions, latest job, and ingestion history.
- `GET /api/documents/:id/status` & `GET /api/documents/:id/history` — Ingestion status & history.
- `POST /api/documents/:id/cancel` | `retry` | `reprocess` (`OWNER | ADMIN | MEMBER`).
- `DELETE /api/documents/:id` (`OWNER | ADMIN | MEMBER`) — Soft delete + cache invalidation + async cleanup.
- `GET /api/events/documents` & `GET /api/events/documents/:id` — SSE stream (`text/event-stream`).

## Conversations, Chat & Analytics
- `POST /api/conversations`, `GET /api/conversations`, `GET /api/conversations/:id`, `PATCH /api/conversations/:id`, `DELETE /api/conversations/:id`.
- `POST /api/chat/stream` — SSE stream (`meta`, `delta`, `done`, `error`).
- `POST /api/chat/ask` — Non-streaming JSON RAG answer with citations and usage.
- `GET /api/analytics/overview` & `GET /api/analytics/cache` — Dashboard metrics & 7-layer cache stats.
