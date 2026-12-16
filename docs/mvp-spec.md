# Confidex – MVP Scope and Technical Contracts (Milestone 0)

**Status:** Agreed baseline for implementation
**Sources:** `confidex.md` (HLD), `roadmap.md` (Phase 0)

This document resolves the Phase 0 decisions. Where it differs from the HLD, this document wins; the HLD should be updated when implementation starts.

## 1. Scope decisions

| # | Decision | Outcome |
|---|---|---|
| 1 | Authentication / user profiles | **Out of MVP.** No login, no user identity. Quiz sessions are anonymous and identified only by an unguessable UUID. Schema stays extensible (a nullable `user_id` can be added later). |
| 2 | Quiz modes | **Single category** only in MVP. Selecting a parent category (e.g. Science) includes all active descendant categories. Mixed multi-category quizzes are deferred; the request uses `categoryId` so a `categoryIds` field can be added without breaking clients. |
| 3 | Difficulty values | `EASY`, `MEDIUM`, `HARD`. A quiz may select one, several, or all (omitted/empty = all). |
| 4 | Question count | Integer **5–30**, default **10**. |
| 5 | Fewer questions available than requested | **Reject, never silently shrink.** `409 INSUFFICIENT_QUESTIONS` with `available` and `requested`. The dashboard shows per-category/difficulty counts so the UI can cap the input up front. |
| 6 | Feedback timing | **After every answer.** The submit-answer response returns correctness, correct answer and explanation. |
| 7 | Explanations | **Optional** in the question bank (`explanation` nullable). The API returns `null` and the UI hides the block. Seed content should include explanations wherever possible. |
| 8 | Session lifecycle | `IN_PROGRESS` → `COMPLETED`. See §3. |
| 9 | Question authoring | See §4. |
| 10 | Question persistence | Selected questions are stored in the `QuizSessionQuestion` join entity (`quiz_session_id`, `question_id`, `display_order`), unique on `(quiz_session_id, question_id)` and `(quiz_session_id, display_order)`. |

## 2. Data-model decisions

- IDs are UUIDs; timestamps are UTC.
- `Question.difficulty` enum: `EASY | MEDIUM | HARD`.
- `QuizSession.status` enum: `IN_PROGRESS | COMPLETED`.
- `QuizSession` stores `question_count`, `category_id`, `difficulties` (array), `started_at`, `completed_at`, `correct_answers`, `score_percentage` (NUMERIC(5,2)), so a retry can reuse the same configuration.
- `QuizResponse` is unique on `(quiz_session_id, question_id)`; `selected_answer_id` must belong to the question.
- Each active question has exactly four answers and exactly one correct answer (validated in application code on write/import; enforced by seed validation and, where practical, DB constraints). Answers are presented in `display_order`.
- Question/answer content is never deleted once used by a session; use `is_active = false` instead, so history and results stay intact.
- No open data-model decision blocks Phase 2.

## 3. Quiz session lifecycle

```mermaid
stateDiagram-v2
    [*] --> IN_PROGRESS: POST /quizzes
    IN_PROGRESS --> IN_PROGRESS: POST /quizzes/:id/answers
    IN_PROGRESS --> COMPLETED: POST /quizzes/:id/complete (all answered)
    COMPLETED --> [*]
```

- A session is created `IN_PROGRESS` with its question set fixed.
- Answers are accepted only while `IN_PROGRESS`, once per question, for questions in the session, with an answer belonging to that question.
- `complete` is allowed only when every question has a response (otherwise `409 QUIZ_INCOMPLETE`). It is idempotent: repeating it on a `COMPLETED` session returns the stored result.
- Score = `round(correct / total * 100, 2)`; the backend is authoritative.
- **No expiration in MVP.** Abandoned sessions remain `IN_PROGRESS`, can be resumed via `GET /quizzes/:id`, and are never auto-completed. A cleanup job may be added later; no `ABANDONED` status is introduced now.
- Duration = `completed_at - started_at`, exposed in results.
- Results are available only for `COMPLETED` sessions (`409 QUIZ_NOT_COMPLETED` otherwise).

## 4. Question authoring and review

- Initial questions are authored as version-controlled seed files under `database/seed/` (JSON, one file per category).
- Each question: `category`, `difficulty`, `text`, four `answers` (exactly one `isCorrect`), optional `explanation`.
- A validation script (Phase 2) rejects files that break the rules in §2 and duplicate question text within a category; the seed command runs it first and is idempotent.
- Review: every content change goes through a pull request with at least one reviewer checking factual accuracy, a single unambiguous correct answer, difficulty fit, and wording. Sources are noted in the PR description.
- A larger content set is added only after validation and import are in place. No admin UI or AI generation in MVP.

## 5. REST contract

Base path `/api`, JSON only, `Content-Type: application/json`. Request bodies are validated with Zod; validation failures return `400`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/categories` | List active categories |
| GET | `/categories/:id` | Category details |
| GET | `/categories/:id/stats` | Active question counts per difficulty |
| GET | `/questions/count?categoryId=&difficulty=` | Count matching active questions |
| POST | `/quizzes` | Create quiz session |
| GET | `/quizzes/:id` | Current quiz state |
| POST | `/quizzes/:id/answers` | Submit an answer |
| POST | `/quizzes/:id/complete` | Complete quiz |
| GET | `/quizzes/:id/results` | Results and incorrect-answer review |
| GET | `/health` | Liveness/DB connectivity (outside `/api` prefix is acceptable) |

`GET /questions` (browse/search) is not part of the MVP; it is added only with an admin interface.

### 5.1 Security rules

- Correct-answer information (`isCorrect`, `correctAnswerId`) is never returned by create/get-state endpoints for unanswered questions. It is returned only in the answer-submission response and in results.
- `GET /quizzes/:id` reveals correctness/selection only for questions already answered.

### 5.2 Errors

Shape: `{ "error": { "code": string, "message": string, "details"?: unknown } }`

| HTTP | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Invalid body/query/params |
| 404 | `NOT_FOUND` | Unknown category/quiz |
| 409 | `INSUFFICIENT_QUESTIONS` | Fewer active questions than requested (`details: { available, requested }`) |
| 409 | `QUIZ_NOT_ACTIVE` | Answer submitted to a completed quiz |
| 409 | `ALREADY_ANSWERED` | Duplicate submission |
| 409 | `QUIZ_INCOMPLETE` | Complete called with unanswered questions |
| 409 | `QUIZ_NOT_COMPLETED` | Results requested too early |
| 422 | `QUESTION_NOT_IN_QUIZ` / `ANSWER_NOT_IN_QUESTION` | Referential mismatch |
| 500 | `INTERNAL_ERROR` | Unexpected failure (no internals leaked) |

### 5.3 Shared TypeScript types

To be placed in a package/folder shared by frontend and backend (location decided in Phase 1); Zod schemas in the backend must produce these shapes.

```ts
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type QuizStatus = 'IN_PROGRESS' | 'COMPLETED';

export interface ApiError {
  error: { code: string; message: string; details?: unknown };
}

// Categories
export interface Category {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
}
export interface CategoryStats {
  categoryId: string;
  total: number;
  byDifficulty: Record<Difficulty, number>;
}
export interface QuestionCount { count: number }

// POST /quizzes
export interface CreateQuizRequest {
  categoryId: string;
  difficulty?: Difficulty[]; // omitted or empty = all
  questionCount?: number;    // 5..30, default 10
}

export interface QuizAnswerOption { id: string; text: string }
export interface QuizQuestion {
  id: string;
  text: string;
  displayOrder: number;      // 1-based
  answers: QuizAnswerOption[]; // exactly 4, never includes correctness
}

// POST /quizzes (201) and GET /quizzes/:id
export interface QuizState {
  quizId: string;
  status: QuizStatus;
  totalQuestions: number;
  answeredCount: number;
  startedAt: string;         // ISO 8601 UTC
  questions: QuizQuestion[];
  answered: Array<{          // empty on create
    questionId: string;
    selectedAnswerId: string;
    correct: boolean;
  }>;
}

// POST /quizzes/:id/answers
export interface SubmitAnswerRequest { questionId: string; answerId: string }
export interface SubmitAnswerResponse {
  correct: boolean;
  correctAnswerId: string;
  explanation: string | null;
  answeredCount: number;
  totalQuestions: number;
}

// POST /quizzes/:id/complete and GET /quizzes/:id/results
export interface IncorrectQuestionReview {
  questionId: string;
  question: string;
  selectedAnswer: string;
  correctAnswer: string;
  explanation: string | null;
}
export interface QuizResults {
  quizId: string;
  status: 'COMPLETED';
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  scorePercentage: number;   // 0..100, 2 decimals
  durationSeconds: number;
  incorrectQuestions: IncorrectQuestionReview[];
}
```

Status codes: `POST /quizzes` → 201; `POST /quizzes/:id/answers` → 200; `POST /quizzes/:id/complete` → 200; all GETs → 200.

## 6. Exit-criteria checklist

- [x] MVP behavior is unambiguous (§1, §3).
- [x] API contracts agreed before integration (§5).
- [x] No unresolved data-model decision blocks implementation (§2).
