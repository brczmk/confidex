# Confidex – Development Roadmap

**Based on:** `confidex.md`  
**Target:** Local-first MVP  
**Approach:** Dependency-driven implementation, delivering a working vertical slice early

This roadmap turns the HLD into an actionable development sequence. Complete each phase's exit criteria before moving to the next phase. The order intentionally establishes the data and API foundations before building the full user experience, then validates the complete application end to end.

---

## Roadmap at a glance

| Phase | Focus | Main outcome |
|---|---|---|
| 0 | Scope and decisions | MVP scope and technical contracts agreed |
| 1 | Repository and runtime foundation | Frontend, backend and database start in Docker |
| 2 | Data model and question bank | Migrations and valid seed questions |
| 3 | Backend foundations | Category and question read APIs |
| 4 | Quiz domain and API | Complete backend quiz lifecycle |
| 5 | Frontend foundation and dashboard | User can configure and start a quiz |
| 6 | Gameplay | User can answer questions and receive feedback |
| 7 | Results and review | User can see score and learn from mistakes |
| 8 | Integration, quality and hardening | Reliable, tested MVP |
| 9 | Release and handover | Documented local release |

## Phase 0 – Confirm scope and technical contracts

**Goal:** Resolve decisions that would otherwise cause rework during implementation.

Decisions are recorded in [`mvp-spec.md`](mvp-spec.md).

### Tasks

- [x] Confirm the MVP excludes authentication and user profiles.
- [x] Confirm the first quiz modes: single category and optionally mixed categories.
- [x] Confirm difficulty values: `EASY`, `MEDIUM`, `HARD`.
- [x] Define allowed quiz question-count range and default (suggested default: 10).
- [x] Define behavior when fewer questions are available than requested.
- [x] Decide whether feedback is shown after every answer (recommended) or only at the end.
- [x] Define whether explanations are optional in the question bank.
- [x] Define quiz session lifecycle: `IN_PROGRESS`, `COMPLETED`, and any expiration/abandonment behavior.
- [x] Agree REST request/response contracts and shared TypeScript types.
- [x] Decide how initial questions will be authored and reviewed.

### Design clarification

The HLD describes persisting the selected question set for each quiz. Implement this explicitly with a join entity such as `QuizSessionQuestions` containing `quiz_session_id`, `question_id` and `display_order`. This ensures the quiz order and membership remain stable if the question bank changes.

### Exit criteria

- [x] MVP behavior is unambiguous.
- [x] API contracts are agreed before frontend/backend integration.
- [x] No unresolved data-model decision blocks implementation.

---

## Phase 1 – Repository and runtime foundation

**Goal:** Establish a reproducible local development environment.

### Tasks

- [ ] Create the repository and initial branch strategy.
- [ ] Create `frontend/`, `backend/`, `database/` and `docker/` directories.
- [ ] Initialize the React + TypeScript + Vite frontend.
- [ ] Initialize the Node.js + TypeScript + Fastify backend.
- [ ] Add shared linting, formatting and TypeScript configuration.
- [ ] Add environment-variable handling and `.env.example`.
- [ ] Create frontend and backend Dockerfiles.
- [ ] Create `docker-compose.yml` with frontend, backend and PostgreSQL services.
- [ ] Add PostgreSQL health check and backend dependency on database readiness.
- [ ] Configure a named volume for PostgreSQL data.
- [ ] Add basic health endpoints and a simple frontend landing page.
- [ ] Add a consistent development command and container logs workflow.

### Exit criteria

- [ ] `docker compose up -d --build` starts all services.
- [ ] Frontend is reachable at the configured local URL.
- [ ] Backend health endpoint responds successfully.
- [ ] Backend can connect to PostgreSQL.
- [ ] Database data survives container restart.
- [ ] `.env.example` documents required configuration without real secrets.

---

## Phase 2 – Database model, migrations and seed data

**Goal:** Build a reliable, testable source of truth for quiz content and sessions.

### Tasks

- [ ] Add Prisma to the backend and configure the PostgreSQL connection.
- [ ] Define `Category` with optional self-referencing parent category.
- [ ] Define `Question` with category, difficulty, text, explanation and active status.
- [ ] Define `Answer` with text, correctness and display order.
- [ ] Define `QuizSession` with status, timestamps and result fields.
- [ ] Define `QuizSessionQuestion` to persist question membership and order.
- [ ] Define `QuizResponse` to persist submitted answers.
- [ ] Add foreign keys, indexes and unique constraints.
- [ ] Enforce one response per question per quiz session.
- [ ] Add application-level validation for exactly four options and exactly one correct option per question.
- [ ] Create and run the first Prisma migration.
- [ ] Implement repeatable seed scripts for categories and sample questions.
- [ ] Seed a small, curated dataset for development and tests.
- [ ] Add a larger initial content set only after the import/validation process is established.

### Suggested indexes

- `Question(category_id, difficulty, is_active)`
- `Answer(question_id)`
- `QuizSession(status, started_at)`
- `QuizResponse(quiz_session_id, question_id)` with uniqueness

### Exit criteria

- [ ] Fresh database can be created from migrations.
- [ ] Seed command populates categories and questions.
- [ ] Invalid questions (not four options or not exactly one correct answer) are rejected.
- [ ] Foreign keys and unique constraints behave as expected.
- [ ] Seed command can be run predictably in a development environment.

---

## Phase 3 – Backend foundations: categories and question bank

**Goal:** Expose the content needed by the dashboard and quiz setup.

### Tasks

- [x] Add Zod schemas for category and question query parameters.
- [x] Implement `GET /api/categories`.
- [x] Implement `GET /api/categories/:id`.
- [x] Implement `GET /api/categories/:id/stats`.
- [x] Implement `GET /api/questions/count` with category and difficulty filters.
- [x] Add consistent error response format and HTTP status handling.
- [x] Add pagination to any endpoint that returns question lists (N/A: no question-list endpoint in the MVP, see FN-02).
- [x] Add OpenAPI documentation.
- [x] Add unit and integration tests for filters, inactive records and empty categories.

### Exit criteria

- [x] Dashboard can retrieve active categories.
- [x] UI can display question availability by category and difficulty.
- [x] Invalid category IDs and invalid filters return predictable errors.
- [x] Counts match the seeded database content.
- [x] API documentation reflects the implemented contracts.

---

## Phase 4 – Quiz domain and backend API

**Goal:** Implement the complete quiz lifecycle independently of the frontend.

### Tasks

- [x] Implement quiz creation request validation.
- [x] Validate category, difficulty and question count.
- [x] Check that enough active questions match the selected filters.
- [x] Randomly select questions without replacement.
- [x] Persist the quiz session and its ordered question set in a transaction.
- [x] Return questions and four answer options without correctness metadata.
- [x] Implement `GET /api/quizzes/:id` to retrieve current quiz state.
- [x] Implement `POST /api/quizzes/:id/answers`.
- [x] Verify session is active, question belongs to session and answer belongs to question.
- [x] Reject duplicate answers and submissions to completed sessions.
- [x] Compare the selected answer with the stored correct answer on the backend.
- [x] Persist the response and return correctness, correct answer and explanation.
- [x] Implement quiz completion and result calculation.
- [x] Implement `GET /api/quizzes/:id/results`.
- [x] Return incorrect-answer review data.
- [x] Make completion idempotent or safely reject repeated completion requests.
- [x] Add tests for normal flow, insufficient questions, invalid IDs, duplicate submissions and out-of-order requests.

### Important implementation rule

The create-quiz and get-current-question responses must never expose `is_correct` or the correct answer ID. Reveal correctness only after that question has been submitted.

### Exit criteria

- [x] A quiz can be created through the API.
- [x] The selected question set and order remain stable.
- [x] Correct and incorrect answers are validated by the backend.
- [x] Duplicate and invalid submissions are rejected.
- [x] Results and incorrect-answer review are calculated correctly.
- [x] Backend integration tests cover the complete quiz lifecycle.

---

## Phase 5 – Frontend foundation and dashboard

**Goal:** Let a user configure a quiz and start a backend-created session.

### Tasks

- [ ] Set up routing and application layout.
- [ ] Create reusable UI components and basic design tokens.
- [ ] Implement typed API client and error handling.
- [ ] Create category cards/list.
- [ ] Display category descriptions and question counts.
- [ ] Implement category selection.
- [ ] Implement difficulty selection.
- [ ] Implement question-count control.
- [ ] Show validation when the requested number of questions is unavailable.
- [ ] Implement loading, empty and error states.
- [ ] Connect Start Quiz to `POST /api/quizzes`.
- [ ] Navigate to the quiz page using the returned quiz ID.

### Exit criteria

- [ ] User can see available categories and question counts.
- [ ] User can configure category, difficulty and question count.
- [ ] Invalid or unavailable configurations are explained clearly.
- [ ] Starting a quiz creates a real backend session and navigates to it.

---

## Phase 6 – Gameplay and answer feedback

**Goal:** Complete the central quiz experience.

### Tasks

- [ ] Implement `QuizPage`.
- [ ] Display one question and exactly four answer options.
- [ ] Display question number and progress.
- [ ] Implement answer selection and submission state.
- [ ] Disable answer controls while a submission is pending.
- [ ] Submit the answer to the backend.
- [ ] Display correct/incorrect feedback from the API response.
- [ ] Highlight the selected answer and correct answer after submission.
- [ ] Display the explanation when available.
- [ ] Prevent multiple submissions for the same question.
- [ ] Implement Next Question navigation.
- [ ] Handle refresh/re-entry by loading the quiz state from the backend.
- [ ] Handle network errors without silently losing the current session.

### Exit criteria

- [ ] User can complete a quiz from the first question to the last.
- [ ] Feedback always reflects the backend response.
- [ ] A question cannot be answered twice.
- [ ] Progress remains consistent with the backend session.
- [ ] Refreshing the page does not create a different question set.

---

## Phase 7 – Results and incorrect-answer review

**Goal:** Turn quiz completion into a useful learning outcome.

### Tasks

- [ ] Detect the final answered question.
- [ ] Call the quiz completion endpoint.
- [ ] Implement `ResultsPage`.
- [ ] Display total, correct and incorrect answers.
- [ ] Display percentage score.
- [ ] Display duration if reliable timing is available.
- [ ] List incorrect questions.
- [ ] For each incorrect question, show the user's answer, correct answer and explanation.
- [ ] Provide Retry with the same configuration (creates a new quiz session).
- [ ] Provide Return to Dashboard.
- [ ] Add empty review state when all answers are correct.

### Exit criteria

- [ ] Final score matches persisted responses.
- [ ] Every incorrect answer is explained in the review.
- [ ] A perfect score displays correctly without an empty/error state.
- [ ] Retry starts a new session rather than mutating the completed session.

---

## Phase 8 – Integration, testing and hardening

**Goal:** Verify that the complete product is reliable and usable.

### Tasks

- [ ] Add unit tests for quiz selection, scoring and validation logic.
- [ ] Add API integration tests against a test database.
- [ ] Add Playwright end-to-end tests for the main user journey.
- [ ] Test all difficulty levels and category filters.
- [ ] Test insufficient question availability.
- [ ] Test all-correct, all-incorrect and mixed-result quizzes.
- [ ] Test duplicate answer submissions and invalid answer IDs.
- [ ] Test browser refresh during an active quiz.
- [ ] Test backend/database restart behavior.
- [ ] Test responsive layout on desktop and mobile viewport sizes.
- [ ] Review accessibility: keyboard navigation, focus states, labels and contrast.
- [ ] Review loading, empty and error states.
- [ ] Verify no correct-answer metadata leaks before submission.
- [ ] Verify database volume persistence.
- [ ] Add structured logs and useful error messages.

### Minimum end-to-end scenarios

1. Select a category, choose difficulty and question count, start and complete a quiz.
2. Submit a wrong answer and verify the correct answer and explanation.
3. Complete a quiz with all correct answers.
4. Request more questions than are available and verify a helpful error.
5. Attempt to submit the same answer twice and verify rejection.
6. Refresh an active quiz and verify the session is restored.

### Exit criteria

- [ ] Critical user journeys pass automatically.
- [ ] No known critical defects remain.
- [ ] Backend validation and answer secrecy are verified.
- [ ] The app works from a clean Docker Compose startup.

---

## Phase 9 – MVP release and handover

**Goal:** Make the application straightforward to run and maintain locally.

### Tasks

- [ ] Review and finalize `README.md`.
- [ ] Ensure `confidex.md` matches the implemented architecture.
- [ ] Document environment variables in `.env.example`.
- [ ] Document database migration and seed commands.
- [ ] Document backup/reset behavior for the local database.
- [ ] Verify clean installation using only documented steps.
- [ ] Pin or lock dependency versions.
- [ ] Add a release tag or version number.
- [ ] Capture known limitations and follow-up work.

### Release checklist

- [ ] `docker compose up -d --build` starts the application.
- [ ] Frontend, backend and database health checks pass.
- [ ] Seed questions are available.
- [ ] A user can complete a quiz and review mistakes.
- [ ] Data persists across container restarts.
- [ ] README setup instructions work on a clean machine.
- [ ] No secrets are committed to the repository.

---

## Recommended implementation order inside each feature

Use a vertical-slice workflow to reduce integration risk:

1. Define the data model and API contract.
2. Implement backend domain logic.
3. Add backend tests.
4. Implement the frontend component/page.
5. Integrate frontend with the API.
6. Add end-to-end coverage.
7. Update README/HLD if behavior or architecture changed.

Avoid building every backend endpoint first and leaving all frontend integration until the end. Complete and verify small user-visible slices as the project progresses.

## MVP definition of done

The MVP is complete when a user can:

1. Open Confidex locally in a browser.
2. Select a knowledge category.
3. Choose difficulty and question count.
4. Start a quiz containing a randomized set of questions.
5. Answer each question once and receive immediate feedback.
6. Finish the quiz and see an accurate score.
7. Review incorrect answers with the correct answer and explanation.
8. Retry or return to the dashboard.

All of this must work using the documented Docker Compose setup, with quiz and question data persisted in PostgreSQL.
