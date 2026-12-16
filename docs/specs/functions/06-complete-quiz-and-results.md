# FN-06 — Complete Quiz and Retrieve Results

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Module | Quiz |
| Endpoints | `POST /api/quizzes/:id/complete`, `GET /api/quizzes/:id/results` |
| Source | HLD §2.3, §5.4, §6.3, §6.6; roadmap Phase 4, Phase 7 |
| Consumers | PAGE-02 (complete), PAGE-03 (results) |

## 2. What it does

Finalises a quiz: counts correct answers from stored responses, computes the percentage, sets status `COMPLETED` and `completed_at`. Provides the read-only results including the incorrect-answer review.

## 3. How it works

### 3.1 Complete — `POST /api/quizzes/:id/complete` (no body)

1. Validate id; load session (404 if unknown).
2. If already `COMPLETED` → return the existing result summary with `200` (idempotent).
3. Otherwise, in one transaction: count correct responses, compute `correct_answers` and `score_percentage`, set `status = COMPLETED`, `completed_at = now()`.
4. Return the summary.

Precondition (assumption, OQ-09): all questions are answered. If unanswered questions remain → `409 QUIZ_INCOMPLETE` (`details.unanswered`). Alternative under discussion: allow early finish where unanswered count as incorrect (see PAGE-03 BR-RES-05).

### 3.2 Results — `GET /api/quizzes/:id/results`

Allowed only when `COMPLETED` (otherwise `409 QUIZ_NOT_COMPLETED`).

```json
{
  "quizId": "uuid",
  "status": "COMPLETED",
  "totalQuestions": 10,
  "correctAnswers": 8,
  "incorrectAnswers": 2,
  "scorePercentage": 80,
  "startedAt": "…", "completedAt": "…", "durationSeconds": 312,
  "configuration": { "categoryId": "uuid|null", "difficulty": ["EASY"], "questionCount": 10 },
  "incorrectQuestions": [
    { "questionId": "uuid", "question": "…",
      "selectedAnswer": "…", "correctAnswer": "…", "explanation": "…" }
  ]
}
```

## 4. Business rules

| ID | Rule |
|---|---|
| BR-CMP-01 | `correctAnswers` = number of stored responses with `is_correct = true`; `incorrectAnswers = totalQuestions − correctAnswers`. |
| BR-CMP-02 | `scorePercentage = round(correctAnswers / totalQuestions × 100)`, computed on the backend, half-up (OQ-03). |
| BR-CMP-03 | Completion is idempotent: repeating it never changes stored results or `completed_at`. |
| BR-CMP-04 | A completed quiz is immutable; no new answers (FN-05 → 409). |
| BR-CMP-05 | Results show only incorrect questions, in quiz order; correct answers are not listed. |
| BR-CMP-06 | Duration = `completed_at − started_at` (OQ-07). |
| BR-CMP-07 | Results are repeatable: the same request always returns the same data. |
| BR-CMP-08 | Retry is not an API feature; the client creates a new quiz through FN-03. |

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-CMP-01 | Complete endpoint finalises the session transactionally. |
| FR-CMP-02 | Complete returns the summary (same shape as results without the review list, or the full results — implementation choice). |
| FR-CMP-03 | Results endpoint returns summary, duration, configuration and `incorrectQuestions`. |
| FR-CMP-04 | Results of an incomplete quiz → `409 QUIZ_NOT_COMPLETED`. |
| FR-CMP-05 | Unknown id → 404; malformed → 400. |
| FR-CMP-06 | Concurrent completes result in one state transition; both callers get a successful identical summary. |

## 6. Data requirements

Updates `quiz_sessions.status, completed_at, correct_answers, score_percentage`. Reads `quiz_responses`, `answers`, `questions`.

## 7. Validation and errors

| Condition | Status / code |
|---|---|
| Malformed id | 400 `VALIDATION_ERROR` |
| Unknown quiz | 404 `NOT_FOUND` |
| Complete with unanswered questions | 409 `QUIZ_INCOMPLETE` |
| Results before completion | 409 `QUIZ_NOT_COMPLETED` |

## 8. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-CMP-01 | Given 8 correct of 10 → complete returns 8/2/80. |
| AC-CMP-02 | Complete twice → both 200; `completed_at` unchanged by the second call. |
| AC-CMP-03 | Complete with 9 of 10 answered → 409 `QUIZ_INCOMPLETE`. |
| AC-CMP-04 | Results for 2 incorrect answers list exactly those 2 with selected/correct text and explanation. |
| AC-CMP-05 | Results for 10/10 → `incorrectQuestions: []`, 100%. |
| AC-CMP-06 | Results for an `IN_PROGRESS` quiz → 409. |
| AC-CMP-07 | 1 of 3 correct → `scorePercentage` 33; 2 of 3 → 67 (rounding). |
| AC-CMP-08 | After completion, `POST /answers` → 409 `QUIZ_COMPLETED`. |
| AC-CMP-09 | Two parallel completes → one transition, identical responses. |
| AC-CMP-10 | Persisted score equals recomputation from `quiz_responses`. |

## 9. Edge cases

Quiz with 1 question; 0 incorrect (empty review); explanation null; question text edited after completion (live content shown — assumption); user idle for days → duration reflects wall-clock time.

## 10. Open questions

OQ-03, OQ-06, OQ-07, OQ-09; early-finish behaviour; snapshot of review content (recommended: no, for MVP).
