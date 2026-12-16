# FN-05 — Submit Answer

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Module | Quiz |
| Endpoint | `POST /api/quizzes/:id/answers` |
| Source | HLD §2.2, §5.5, §6.5, §7.2; roadmap Phase 4 |
| Consumers | PAGE-02 |

## 2. What it does

Accepts the user's answer to one question of an active quiz, validates it, determines correctness on the backend, persists the response exactly once and returns the feedback.

## 3. How it works

```mermaid
flowchart TD
    A[Receive questionId, answerId] --> B[Validate body and quiz id]
    B --> C{Quiz exists?}
    C -->|no| E404[404]
    C -->|yes| D{status IN_PROGRESS?}
    D -->|no| E409a[409 QUIZ_COMPLETED]
    D --> F{Question in session?}
    F -->|no| E422a[422 QUESTION_NOT_IN_QUIZ]
    F --> G{Answer belongs to question?}
    G -->|no| E422b[422 ANSWER_NOT_FOR_QUESTION]
    G --> H{Already answered?}
    H -->|yes| E409b[409 ALREADY_ANSWERED]
    H -->|no| I[Compare with correct answer]
    I --> J[Insert quiz_response]
    J --> K[200 correct, correctAnswerId, explanation]
```

### Request

```json
{ "questionId": "uuid", "answerId": "uuid" }
```

### Response `200`

```json
{
  "correct": true,
  "correctAnswerId": "uuid",
  "explanation": "Budapest is the capital of Hungary.",
  "answeredCount": 4,
  "totalQuestions": 10
}
```

`explanation` is `null`/omitted when the question has none. `answeredCount`/`totalQuestions` are proposed additions so the UI can tell when the last question was answered (technical consideration).

## 4. Business rules

| ID | Rule |
|---|---|
| BR-ANS-01 | Only `IN_PROGRESS` sessions accept answers. |
| BR-ANS-02 | The question must belong to the session's persisted set. |
| BR-ANS-03 | The answer must belong to the given question. |
| BR-ANS-04 | At most one response per `(quiz_session_id, question_id)`; enforced by a DB unique constraint, not only application checks (handles concurrent requests). |
| BR-ANS-05 | Correctness is computed on the backend from the stored `is_correct`; client input is never trusted (BR-X-01). |
| BR-ANS-06 | A response, once stored, is immutable (no change of answer). |
| BR-ANS-07 | Correct answer and explanation are returned only after the response is stored. |
| BR-ANS-08 | Submitting does not complete the quiz; completion is a separate call (FN-06). |
| BR-ANS-09 | Questions may be answered in any order the server allows; the UI enforces sequence (assumption — alternative: enforce sequential order server-side; open question). |

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-ANS-01 | Validate body (two UUIDs). |
| FR-ANS-02 | Apply checks in the order shown in §3 and return the specified error code. |
| FR-ANS-03 | Persist `quiz_session_id, question_id, selected_answer_id, is_correct, answered_at`. |
| FR-ANS-04 | Return correctness, correct answer id and explanation. |
| FR-ANS-05 | Concurrent duplicate submissions: exactly one succeeds (200), others get 409 and stored state remains unchanged. |
| FR-ANS-06 | Writes are atomic; on failure no response row remains. |

## 6. Data requirements

`quiz_responses(id, quiz_session_id, question_id, selected_answer_id, is_correct, answered_at)`, unique `(quiz_session_id, question_id)`, FKs to session/question/answer.

## 7. Validation and errors

| Condition | Status / code |
|---|---|
| Malformed body / ids | 400 `VALIDATION_ERROR` |
| Unknown quiz | 404 `NOT_FOUND` |
| Quiz completed | 409 `QUIZ_COMPLETED` |
| Duplicate answer | 409 `ALREADY_ANSWERED` |
| Question not in quiz | 422 `QUESTION_NOT_IN_QUIZ` |
| Answer not belonging to question | 422 `ANSWER_NOT_FOR_QUESTION` |

## 8. Security

Key invariant: no endpoint other than this one (and FN-04/FN-06 after answering/completion) reveals correctness. Rate limiting is out of scope for the local MVP. Error messages must not leak the correct answer.

## 9. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-ANS-01 | Given an active quiz, submit the correct answer → 200 `correct: true`, `correctAnswerId` equals the selected id. |
| AC-ANS-02 | Submit a wrong answer → 200 `correct: false`, `correctAnswerId` differs from the selected id, explanation returned. |
| AC-ANS-03 | Submit twice for the same question → second is 409 `ALREADY_ANSWERED`, stored response unchanged. |
| AC-ANS-04 | Submit a question from another quiz → 422. |
| AC-ANS-05 | Submit an answer belonging to a different question → 422. |
| AC-ANS-06 | Submit to a completed quiz → 409 `QUIZ_COMPLETED`. |
| AC-ANS-07 | Two simultaneous identical submissions → one 200 and one 409; exactly one DB row. |
| AC-ANS-08 | Unknown quiz id → 404; bad payload → 400. |
| AC-ANS-09 | A 4xx error body contains no correct-answer info. |
| AC-ANS-10 | Question without explanation → `explanation` null/absent, no error. |

## 10. Edge cases

Retry after network timeout when the first request actually succeeded → client receives 409 and recovers via FN-04. Answer submitted for question deactivated after quiz creation → still accepted (BR-X-03). Last-answer submission does not auto-complete.

## 11. Open questions

OQ-08; BR-ANS-09 (server-side order enforcement); whether to make an identical repeated submission idempotent (same answer → 200 with stored result instead of 409). Assumption: 409 per roadmap ("reject duplicate answers").
