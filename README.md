# Confidex

**Build Knowledge. Gain Confidence.**

Confidex is a local-first, web-based knowledge and quiz application. Users choose a knowledge
category, configure a quiz, answer multiple-choice questions with immediate feedback, and review their
results and mistakes. Everything runs locally with Docker Compose; no cloud services are needed.

**Version:** 0.1.0 (MVP) - see [Release notes](#release-notes-and-known-limitations).

## Features

- **Dashboard:** category tree with question counts, difficulty (Easy / Medium / Hard / All) and a
  question count (1-50) validated against the number of available questions.
- **Gameplay:** one question at a time, four options, one answer per question, backend-validated
  answers, immediate correct/incorrect feedback with explanation, progress indicator. Reloading the page
  resumes the same quiz.
- **Results:** score, percentage, duration, review of every incorrect answer, retry with the same
  settings or return to the dashboard.
- **Data-driven content:** categories and questions live in PostgreSQL and are loaded from JSON seed files.

## Technology

| Area                  | Technology                                                |
| --------------------- | --------------------------------------------------------- |
| Frontend              | React 18, TypeScript, Vite, React Router, plain CSS       |
| Backend               | Node.js 22, TypeScript, Fastify 5, Zod                    |
| Database              | PostgreSQL 16, Prisma (migrations and client)             |
| Tests                 | `node --test` + tsx (backend), Vitest (frontend), Playwright (end-to-end) |
| Containers            | Docker, Docker Compose, nginx (serves the built frontend) |
| Lint / format         | ESLint, Prettier                                          |

## Project structure

```text
confidex/
  backend/         Fastify API, Prisma schema + migrations, seed CLI, backend tests
  frontend/        React SPA (pages, services/api.ts client, lib/ pure logic + unit tests)
  database/        Seed data (database/seed/*.json) and database notes
  docker/          Dockerfiles and nginx.conf (SPA fallback)
  e2e/             Playwright end-to-end tests
  docs/            Design (confidex.md), MVP spec, roadmap, specs
  docker-compose.yml, .env.example
```

See [docs/confidex.md](./docs/confidex.md) for the architecture, data model and API design and
[database/README.md](./database/README.md) for schema/seed details.

## Quick start (clean machine)

Requirements: Docker (with Compose) and Node.js 22+ (for the one-off migration/seed step).

```bash
cp .env.example .env              # PowerShell: copy .env.example .env
# edit .env and set POSTGRES_PASSWORD
docker compose up -d --build      # database, backend, frontend

# apply migrations and load the question bank (once; seeding is idempotent)
cd backend
npm ci
export DATABASE_URL="postgresql://confidex:<password>@localhost:5432/confidex"   # PowerShell: $env:DATABASE_URL = "..."
npm run db:migrate
npm run db:seed
```

Open http://localhost:3000.

| Service      | URL                          |
| ------------ | ---------------------------- |
| Frontend     | http://localhost:3000        |
| Backend API  | http://localhost:4000/api    |
| Health check | http://localhost:4000/health |
| PostgreSQL   | localhost:5432               |

Stop with `docker compose down` (data is kept in the named volume `confidex-db-data`).
`docker compose down -v` **deletes the database volume and all its data**.

## Configuration

All settings are environment variables in `.env` (template: `.env.example`; `.env` is git-ignored).

| Variable                          | Default                 | Purpose                                      |
| --------------------------------- | ----------------------- | -------------------------------------------- |
| `POSTGRES_USER` / `POSTGRES_DB`   | `confidex`              | Database user / name                         |
| `POSTGRES_PASSWORD`               | (required)              | Database password - choose your own          |
| `DATABASE_PORT`                   | `5432`                  | Host port of PostgreSQL                      |
| `BACKEND_PORT`                    | `4000`                  | Host port of the API                         |
| `LOG_LEVEL`                       | `info`                  | Backend log level (structured JSON logs)     |
| `FRONTEND_ORIGIN`                 | `http://localhost:3000` | Allowed CORS origin                          |
| `FRONTEND_PORT`                   | `3000`                  | Host port of the frontend                    |
| `VITE_API_URL`                    | `http://localhost:4000` | API URL as seen by the browser (build-time)  |

If you change `FRONTEND_PORT`/`BACKEND_PORT`, update `FRONTEND_ORIGIN` and `VITE_API_URL` to match and
rebuild (`docker compose up -d --build`).

## Database operations

Run from `backend/` with `DATABASE_URL` set:

```bash
npm run db:migrate        # apply versioned migrations (safe for existing data)
npm run db:seed           # idempotent seed; never deletes rows
npm run db:seed:validate  # validate seed files without touching the database
```

**Backup** (while the stack is running):

```bash
docker compose exec -T confidex-database pg_dump -U confidex -d confidex > confidex-backup.sql
```

**Restore** into a migrated, empty database:

```bash
docker compose exec -T confidex-database psql -U confidex -d confidex < confidex-backup.sql
```

**Reset** (destroys all data - local development only): `docker compose down -v`, then start the
stack and run migrate + seed again.

## Question bank

Each question has a category, a difficulty (`EASY`, `MEDIUM`, `HARD`), text, exactly four answers with
exactly one correct, an optional explanation and an active flag. Rules are enforced by database
constraints and by seed validation. Add content by editing/adding files in `database/seed/` and running
`npm run db:seed`; retire a question by setting `is_active = false`.

## Development and testing

```bash
npm install                  # root: lint/format tooling
npm run lint                 # ESLint
npm run format:check         # Prettier (some pre-existing files still need formatting)

cd backend  && npm ci && npm test && npm run test:api   # unit + API integration (needs DATABASE_URL, migrated + seeded DB)
cd frontend && npm ci && npm run typecheck && npm test && npm run build
cd e2e      && npm ci && npx playwright install chromium && npm test
```

The e2e suite starts the backend and the Vite dev server itself (ports 4100/3100, against `DATABASE_URL`),
or runs against an existing stack with `E2E_BASE_URL` and `E2E_API_URL`. CI (`.github/workflows/ci.yml`)
runs all of the above with a PostgreSQL service.

## Release notes and known limitations

**0.1.0 - MVP.** Dashboard, quiz gameplay with backend answer validation, results and mistake review,
Docker Compose deployment, seed data (4 categories, 9 questions - a development dataset, not the full
content target), automated tests.

Known limitations / follow-ups:

- The stack does not run migrations or seeding automatically; run them once as described above.
- No OpenAPI/Swagger documentation, and no Tailwind (plain CSS) - both were proposals in the original design.
- Seed content is small; the target of 50-100 questions per category is not met.
- No authentication, quiz history or statistics (anonymous, single-user MVP).
- Accessibility was built in (labels, focus, ARIA progress) but has not been formally audited.
- The CI workflow was added without having run on GitHub yet.

### Release checklist

- [ ] `docker compose up -d --build` starts all services; health checks are `healthy`.
- [ ] `npm run db:migrate` and `npm run db:seed` succeed on a fresh database.
- [ ] A quiz can be completed and mistakes reviewed (`e2e` suite green).
- [ ] Data survives `docker compose restart` / `down` + `up` (volume `confidex-db-data`).
- [ ] No secrets committed; `.env` is untracked.
- [ ] Tag the release: `git tag -a v0.1.0 -m "Confidex MVP"` after merging to `main`.

## Future enhancements

User profiles and authentication, quiz history and statistics, progress per category, daily challenges,
achievements, timed quizzes, adaptive difficulty, bookmarks, AI-assisted question generation and
question administration / bulk import.
