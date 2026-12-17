# Confidex

**Build Knowledge. Gain Confidence.**

Confidex is a local-first, web-based knowledge and quiz application.
Users choose a knowledge category, configure a quiz, answer
multiple-choice questions, and review their results and mistakes.

## Goals

-   Improve general knowledge through interactive quizzes.
-   Cover multiple knowledge domains and difficulty levels.
-   Let users configure quiz length and difficulty.
-   Provide immediate feedback and explanations.
-   Maintain an expandable question bank.
-   Run locally using Docker Compose without cloud dependencies.

## Initial knowledge categories

-   History
-   Geography
-   Mathematics
-   Biology
-   Physics
-   Chemistry
-   Literature
-   Art & Culture
-   Science
-   Technology
-   Sports
-   General Knowledge

Categories should be data-driven and expandable without code changes.

## Core features

### Dashboard and quiz setup

-   Browse categories and descriptions.
-   See the number of available questions per category.
-   Select a category or mixed-category mode.
-   Select Easy, Medium, Hard, or all difficulty levels.
-   Configure the number of questions.
-   Validate that enough questions are available before starting.

Suggested defaults: 10 questions, all difficulty levels, one category.

### Quiz gameplay

-   Show one question at a time.
-   Present exactly four answer options.
-   Allow one answer per question.
-   Show progress and question numbering.
-   Validate answers on the backend.
-   Give immediate correct/incorrect feedback.
-   Highlight the correct answer and show an explanation when available.

### Results and review

-   Show total, correct and incorrect answers.
-   Calculate the percentage score.
-   Show quiz duration when available.
-   Review every incorrect answer, including the user's answer, the
    correct answer and an explanation.
-   Allow retrying the configuration or returning to the dashboard.

## Recommended technology stack

  Area                     Technology
  ------------------------ ------------------------------
  Frontend                 React, TypeScript, Vite
  Styling                  Tailwind CSS
  Backend                  Node.js, TypeScript, Fastify
  Database                 PostgreSQL
  ORM and migrations       Prisma
  Request validation       Zod
  API documentation        OpenAPI / Swagger
  Containers               Docker, Docker Compose
  Unit/integration tests   Vitest
  End-to-end tests         Playwright

## Project structure

``` text
confidex/
├── frontend/
├── backend/
├── database/
│   ├── migrations/
│   └── seed/
├── docker/
│   ├── frontend.Dockerfile
│   └── backend.Dockerfile
├── docker-compose.yml
├── .env.example
├── .gitignore
├── README.md
└── confidex.md
```

## Run locally

### Requirements

-   Docker Desktop or Docker Engine
-   Docker Compose

### Start

``` bash
docker compose up -d --build
```

### Stop

``` bash
docker compose down
```

### Stop and delete persisted database data

``` bash
docker compose down -v
```

> Warning: `docker compose down -v` removes the database volume and its
> data.

Suggested local endpoints:

  Service             URL
  ------------------- ----------------------------
  Frontend            http://localhost:3000
  Backend API         http://localhost:4000
  API documentation   http://localhost:4000/docs
  PostgreSQL          localhost:5432

The database must use a named Docker volume so that data survives
container restarts.

## Question bank requirements

Each question should have:

-   A category.
-   A difficulty level: `EASY`, `MEDIUM` or `HARD`.
-   Question text.
-   Exactly four answer options.
-   Exactly one correct answer.
-   An optional explanation.
-   An active/inactive status.

Questions should be stored in PostgreSQL, not hardcoded in frontend
source files. Seed data should be provided for initial development.

Suggested initial content target: 10--12 categories, 3 difficulty levels
and 50--100 questions per category. This is a content target, not a
technical limit.

## MVP scope

-   [ ] Docker Compose environment
-   [ ] PostgreSQL schema and migrations
-   [ ] Initial question seed data
-   [ ] Category selection
-   [ ] Difficulty selection
-   [ ] Configurable question count
-   [ ] Random question selection without replacement
-   [ ] Four-option multiple-choice questions
-   [ ] Backend answer validation
-   [ ] Immediate feedback and explanations
-   [ ] Quiz progress indicator
-   [ ] Results summary and score calculation
-   [ ] Incorrect answer review
-   [ ] Retry and return-to-dashboard actions
-   [ ] Automated tests

## Future enhancements

-   User profiles and authentication
-   Quiz history and performance statistics
-   Progress tracking by category
-   Daily challenges and streaks
-   Achievements and badges
-   Timed quizzes
-   Adaptive difficulty
-   Bookmarked questions
-   Weak-area tracking
-   AI-assisted question generation
-   Question administration and bulk import

See [confidex.md](./confidex.md) for the high-level architecture, components, data
model and API design.

## Local development

```powershell
copy .env.example .env   # set POSTGRES_PASSWORD
npm install             # lint/format tooling
npm run dev             # docker compose up -d --build
npm run logs            # follow container logs
npm run stop            # docker compose down (data kept; add -v to wipe)
```

Frontend: http://localhost:3000 - Backend health: http://localhost:4000/health

Database migrations and seed data (see [database/README.md](./database/README.md)):

```powershell
cd backend
npm install
$env:DATABASE_URL = "postgresql://confidex:<password>@localhost:5432/confidex"
npm run db:migrate   # apply migrations to a fresh database
npm run db:seed      # idempotent seed of the curated dev dataset
npm test             # unit tests (add DATABASE_URL for the DB constraint tests)
```
