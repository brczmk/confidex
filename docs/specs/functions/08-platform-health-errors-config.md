# FN-08 — Platform: Health, Error Format and Configuration

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Module | Backend platform / Docker |
| Interfaces | `GET /health`, error envelope, environment configuration, API docs |
| Source | HLD §3, §8, §9; roadmap Phases 1, 3, 8 |

## 2. What it does

Provides the foundation every other function relies on: a health endpoint, one consistent error response format, validated configuration and runtime orchestration with Docker Compose.

## 3. How it works

### 3.1 Health — `GET /health` (path provisional; may live under `/api`)

Returns `200 {"status":"ok","database":"up"}` when the API runs and can reach PostgreSQL; `503 {"status":"degraded","database":"down"}` otherwise. No sensitive info (no connection strings/versions).

### 3.2 Error envelope (all endpoints)

```json
{
  "error": {
    "code": "INSUFFICIENT_QUESTIONS",
    "message": "Only 5 questions are available.",
    "details": { "availableCount": 5 },
    "requestId": "uuid"
  }
}
```

| HTTP | Typical codes |
|---|---|
| 400 | `VALIDATION_ERROR` |
| 404 | `NOT_FOUND` |
| 409 | `QUIZ_COMPLETED`, `ALREADY_ANSWERED`, `QUIZ_INCOMPLETE`, `QUIZ_NOT_COMPLETED` |
| 422 | `INSUFFICIENT_QUESTIONS`, `QUESTION_NOT_IN_QUIZ`, `ANSWER_NOT_FOR_QUESTION` |
| 500 | `INTERNAL_ERROR` (generic message, details only in logs) |

### 3.3 Configuration

Environment variables validated at startup (Zod): database URL, backend port (default 4000), frontend origin for CORS, log level. `.env.example` documents all variables with no real secrets. Missing/invalid configuration → process exits with a clear message.

### 3.4 Runtime (Docker Compose)

Three services: `confidex-frontend` (3000), `confidex-backend` (4000), `confidex-database` (PostgreSQL 5432). Backend waits for a healthy database (health check). PostgreSQL data on a named volume. API docs at `/docs` (OpenAPI/Swagger).

## 4. Business / platform rules

| ID | Rule |
|---|---|
| BR-PLT-01 | Every error response uses the envelope; no raw framework/DB errors or stack traces reach the client. |
| BR-PLT-02 | Validation errors list the offending fields in `details`. |
| BR-PLT-03 | Each request has a request id, returned in the error body and logged. |
| BR-PLT-04 | Logs are structured (JSON) and never contain secrets. |
| BR-PLT-05 | CORS allows only the configured frontend origin. |
| BR-PLT-06 | Database data survives container restarts; `docker compose down -v` is the only documented way to wipe it. |
| BR-PLT-07 | OpenAPI documentation reflects the implemented contracts. |

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-PLT-01 | Health endpoint distinguishes API up/DB down. |
| FR-PLT-02 | Compose health checks use the health endpoint / `pg_isready`. |
| FR-PLT-03 | `docker compose up -d --build` brings the full system up from a clean checkout. |
| FR-PLT-04 | Unhandled exceptions are mapped to `500 INTERNAL_ERROR` and logged with the request id. |
| FR-PLT-05 | Unknown routes return `404 NOT_FOUND` in the envelope. |
| FR-PLT-06 | Migrations are applied by a documented command (and optionally on backend start in development). |

## 6. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-PLT-01 | Given a running stack, `GET /health` → 200 with database up. |
| AC-PLT-02 | Given the DB stopped, health → 503 and other endpoints return 500 `INTERNAL_ERROR` without internal details. |
| AC-PLT-03 | Any 4xx/5xx response conforms to the envelope schema. |
| AC-PLT-04 | Invalid `DATABASE_URL` → backend exits with a configuration error message. |
| AC-PLT-05 | `docker compose restart` → previously created quizzes are still retrievable. |
| AC-PLT-06 | A thrown internal error does not expose a stack trace in the response. |
| AC-PLT-07 | Request from a non-allowed origin is not granted CORS access. |

## 7. Edge cases

Database starts slower than backend (retry/health dependency); port conflicts on 3000/4000/5432 (configurable ports); oversized request bodies (reject with 413/400).

## 8. Open questions

Final health path and whether a readiness vs. liveness split is needed; logging library (Fastify's pino assumed); production/hosting deployment is out of scope (HLD is local-first).
