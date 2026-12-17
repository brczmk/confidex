# database

PostgreSQL runs from the `postgres:16-alpine` image defined in `docker-compose.yml`; data lives in the
named volume `confidex-db-data`.

## Schema and migrations

The schema is defined with Prisma in `backend/prisma/schema.prisma`; versioned SQL migrations live in
`backend/prisma/migrations/`. The first migration also contains raw SQL for rules Prisma cannot express:

- exactly one correct answer per question (partial unique index) and answer `display_order` 1-4;
- exactly four answers and one correct answer for every active question (deferred constraint trigger,
  checked at commit so a question and its answers are written in one transaction);
- a response must reference a question of its own session and an answer of that question (composite
  foreign keys); one response per question per session (unique);
- questions and answers referenced by responses cannot be deleted (`ON DELETE RESTRICT`).

Commands (run from `backend/` with `DATABASE_URL` set, e.g.
`postgresql://confidex:<password>@localhost:5432/confidex`):

```powershell
npm run db:migrate        # prisma migrate deploy - creates/updates a database from migrations
npm run db:migrate:dev    # prisma migrate dev - create a new migration (development only)
npm run db:seed:validate  # validate seed files without touching the database
npm run db:seed           # validate + idempotent seed (single transaction)
npm run test:db           # constraint/seed integration tests (needs a migrated database)
```

Never run `db:migrate:dev` or `prisma migrate reset` against anything but a disposable development database.

## Seed data

Seed files are version-controlled JSON in `database/seed/` (one file per top-level category), each with
`categories` and `questions` using fixed UUIDs so re-runs update rows instead of duplicating them. Every
question needs exactly four answers with exactly one `isCorrect`, distinct answer texts and non-blank text.
Invalid data aborts the seed with a non-zero exit code and nothing is imported. Seeding never deletes rows;
retire a question by setting `is_active = false`.

`docker compose down -v` is the only documented way to wipe the data.
