# Confidex — Design Specifications

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft — for review |
| Version | 0.1 |
| Source of truth | `docs/confidex.md` (HLD v1.0), `docs/roadmap.md` |
| Scope | Local-first MVP (no authentication, no user accounts) |

Every GUI page and every backend function of the MVP has its own design spec. Each spec describes **what it does, how it works, rules, validation/errors, acceptance criteria and open questions**.

> Classification used in all specs: **Confirmed** = stated in the HLD/roadmap; **Assumption** = proposed, needs confirmation; **Open question** = decision required (see §5 and the "Open questions" section of each spec).
> Requirement IDs are prefixed per spec (e.g. `FR-DASH-01`, `BR-QZ-02`, `AC-ANS-03`) so they stay unique across the folder.

## 2. Index

### GUI pages

| Spec | Route (proposed) | Purpose |
|---|---|---|
| [PAGE-01 Dashboard](pages/01-dashboard-page.md) | `/` | Pick category, difficulty, question count; start a quiz |
| [PAGE-02 Quiz](pages/02-quiz-page.md) | `/quiz/:quizId` | Answer questions one by one with immediate feedback |
| [PAGE-03 Results](pages/03-results-page.md) | `/quiz/:quizId/results` | Score summary and incorrect-answer review |
| [PAGE-04 Shared UI states and layout](pages/04-shared-ui-states.md) | — | Layout, loading / empty / error states, responsiveness, accessibility |

### Functions (backend and supporting)

| Spec | API | Purpose |
|---|---|---|
| [FN-01 List and get categories](functions/01-categories.md) | `GET /api/categories`, `GET /api/categories/:id` | Category catalogue |
| [FN-02 Category statistics and question counts](functions/02-category-stats-and-counts.md) | `GET /api/categories/:id/stats`, `GET /api/questions/count` | Availability per category/difficulty |
| [FN-03 Create quiz](functions/03-create-quiz.md) | `POST /api/quizzes` | Validate config, select questions, persist session |
| [FN-04 Get quiz state](functions/04-get-quiz-state.md) | `GET /api/quizzes/:id` | Restore session on refresh / re-entry |
| [FN-05 Submit answer](functions/05-submit-answer.md) | `POST /api/quizzes/:id/answers` | Validate and score a single answer |
| [FN-06 Complete quiz and results](functions/06-complete-quiz-and-results.md) | `POST /api/quizzes/:id/complete`, `GET /api/quizzes/:id/results` | Final score and review |
| [FN-07 Question bank integrity and seeding](functions/07-question-bank-and-seed.md) | seed script, DB constraints | Valid content, repeatable seed |
| [FN-08 Platform: health, errors, config](functions/08-platform-health-errors-config.md) | `GET /health`, error envelope | Runtime foundation |

## 3. End-to-end flow

```mermaid
flowchart LR
    D[PAGE-01 Dashboard] -->|FN-01, FN-02| D
    D -->|FN-03 create quiz| Q[PAGE-02 Quiz]
    Q -->|FN-04 restore| Q
    Q -->|FN-05 submit answer| Q
    Q -->|FN-06 complete| R[PAGE-03 Results]
    R -->|Retry: FN-03 same config| Q
    R -->|Return| D
```

## 4. Cross-cutting rules

| ID | Rule | Source |
|---|---|---|
| BR-X-01 | The backend is authoritative for correctness, scoring and session state; the frontend never computes scores. | HLD §7.2, §12.7 |
| BR-X-02 | The correct answer / `is_correct` is never sent to the client before the answer to that question has been submitted. | HLD §6.4 |
| BR-X-03 | The question set of a quiz is persisted at creation and never changes afterwards, even if the question bank changes. | HLD §7.1, roadmap Phase 0 |
| BR-X-04 | Exactly one submitted answer per question per quiz session. | HLD §2.2, §5.5 |
| BR-X-05 | Every active question has exactly four answers and exactly one is correct. | HLD §5.3 |
| BR-X-06 | The MVP has no authentication; quiz IDs (UUID) are the only handle to a session. | HLD §12.9 |
| BR-X-07 | All scores are integers (counts); `scorePercentage` is derived once on the backend (rounding rule: see open question OQ-03). | HLD §5.4 |
| BR-X-08 | Timestamps are stored in UTC and rendered in the browser's locale. | Assumption |
| NFR-X-01 | UI supports desktop and mobile browsers and is keyboard-accessible. | HLD §9 |
| NFR-X-02 | All request bodies/queries are validated at the API boundary (Zod). | HLD §3.2, §9 |

## 5. Open questions affecting multiple specs

These come from roadmap Phase 0 and remain **unresolved** until the product owner decides. Each spec states the temporary assumption it uses.

| ID | Question | Temporary assumption used in specs | Affects |
|---|---|---|---|
| OQ-01 | Allowed question-count range and default | 1–50, default 10 (default confirmed in HLD; range is an assumption) | PAGE-01, FN-03 |
| OQ-02 | Behaviour when fewer questions are available than requested | Reject with `422 INSUFFICIENT_QUESTIONS` including the available count; no silent shrinking | PAGE-01, FN-03 |
| OQ-03 | Percentage rounding | Round half up to a whole number | PAGE-03, FN-06 |
| OQ-04 | Mixed-category quiz in MVP | Supported by omitting `categoryId` (HLD §2.1 lists it; §10 lists it as future) | PAGE-01, FN-03 |
| OQ-05 | Selecting a parent category includes its child categories | Yes (descendants included) | FN-01, FN-02, FN-03 |
| OQ-06 | Abandoned `IN_PROGRESS` sessions: expiry/cleanup | No expiry in MVP | FN-03, FN-04 |
| OQ-07 | Quiz duration tracking | Tracked: `completed_at - started_at` | PAGE-03, FN-06 |
| OQ-08 | Is a question's `explanation` mandatory | Optional (HLD §5.2 nullable) | PAGE-02, FN-07 |
| OQ-09 | Whether completing is a separate user action or automatic after the last answer | Automatic call by the frontend after the final answer | PAGE-02, FN-06 |

## 6. Traceability to HLD

| HLD section | Covered by |
|---|---|
| §2.1 Dashboard and quiz configuration | PAGE-01, FN-01, FN-02, FN-03 |
| §2.2 Gameplay | PAGE-02, FN-04, FN-05 |
| §2.3 Results | PAGE-03, FN-06 |
| §5 Data model | FN-01…FN-07 (data sections) |
| §6 API design | FN-01…FN-06 |
| §7 Quiz lifecycle | FN-03, FN-05, FN-06 |
| §8 Deployment / §9 NFR | FN-08, PAGE-04 |
