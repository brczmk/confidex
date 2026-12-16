# FN-04 — Get Quiz State

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Module | Quiz |
| Endpoint | `GET /api/quizzes/:id` |
| Source | HLD §6.3, §7.1; roadmap Phase 4, Phase 6 |
| Consumers | PAGE-02 |

## 2. What it does

Returns the current state of a quiz so the UI can resume after a refresh or re-entry: the persisted question set, which questions have been answered (with their feedback) and progress.

## 3. How it works

1. Validate `:id` as UUID; load the session with its ordered questions and responses.
2. For each question: include text, ordered answers (id + text only).
3. For **answered** questions only, include `selectedAnswerId`, `correct`, `correctAnswerId`, `explanation`.
4. For **unanswered** questions, include no correctness data (BR-X-02).
5. Compute `answeredCount` and `currentIndex` (first unanswered; null if all answered).

### Response `200` (provisional)

```json
{
  "quizId": "uuid",
  "status": "IN_PROGRESS",
  "totalQuestions": 10,
  "answeredCount": 3,
  "currentIndex": 3,
  "startedAt": "2026-01-01T10:00:00Z",
  "questions": [
    { "id": "uuid", "order": 1, "text": "…",
      "answers": [ { "id": "uuid", "text": "…" } ],
      "response": { "selectedAnswerId": "uuid", "correct": true,
                    "correctAnswerId": "uuid", "explanation": "…" } },
    { "id": "uuid", "order": 4, "text": "…", "answers": [ … ], "response": null }
  ]
}
```

## 4. Business rules

| ID | Rule |
|---|---|
| BR-GET-01 | Question set, order and answer order are exactly those persisted at creation (BR-X-03). |
| BR-GET-02 | Correctness data appears only for questions with a stored response. |
| BR-GET-03 | The endpoint is read-only; it never creates responses or changes status. |
| BR-GET-04 | For `COMPLETED` quizzes the endpoint still returns state (status `COMPLETED`); UI redirects to results. |

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-GET-01 | Return `404 NOT_FOUND` for unknown quiz id; `400` for malformed id. |
| FR-GET-02 | Return `status`, `totalQuestions`, `answeredCount`, `currentIndex`. |
| FR-GET-03 | Return all questions in persisted order with four answers each. |
| FR-GET-04 | Attach response/feedback data only to answered questions. |
| FR-GET-05 | Question text and explanation are read from the current question bank (not snapshotted) — assumption. |
| FR-GET-06 | Responses are not cacheable (`Cache-Control: no-store`). |

## 6. Data requirements

Reads `quiz_sessions`, `quiz_session_questions`, `questions`, `answers`, `quiz_responses`.

## 7. Validation and errors

| Condition | Status / code |
|---|---|
| Malformed id | 400 `VALIDATION_ERROR` |
| Unknown id | 404 `NOT_FOUND` |

## 8. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-GET-01 | Given a new quiz, then `answeredCount` 0, `currentIndex` 0, all `response` null. |
| AC-GET-02 | Given 3 answers submitted, then `answeredCount` 3, `currentIndex` 3 and the 3 responses contain feedback. |
| AC-GET-03 | Given unanswered questions, then no `correctAnswerId`/`correct`/`explanation` fields for them (deep scan). |
| AC-GET-04 | Given question deactivated after creation, then it is still in the set. |
| AC-GET-05 | Given all answered but not completed, then `currentIndex` null, status `IN_PROGRESS`. |
| AC-GET-06 | Unknown UUID → 404; `abc` → 400. |
| AC-GET-07 | Two consecutive GETs return identical question order. |

## 9. Edge cases

All answered but never completed (frontend crashed before FN-06): the UI must call complete (idempotent). Very old abandoned sessions remain accessible (OQ-06).

## 10. Open questions

OQ-06 (expiry), FR-GET-05 (snapshot vs live content), whether `startedAt` should be exposed (needed for duration).
