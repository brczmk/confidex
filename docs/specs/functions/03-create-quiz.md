# FN-03 — Create Quiz

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Module | Quiz |
| Endpoint | `POST /api/quizzes` |
| Source | HLD §2.1, §6.3, §6.4, §7.1; roadmap Phase 4 |
| Consumers | PAGE-01, PAGE-03 (Retry) |

## 2. What it does

Validates a quiz configuration, randomly selects the requested number of eligible questions without replacement, persists the quiz session together with its ordered question set, and returns the questions with answer options **without** correctness metadata.

## 3. How it works

```mermaid
flowchart TD
    A[Receive request] --> B[Validate with Zod]
    B -->|invalid| E1[400 VALIDATION_ERROR]
    B --> C{categoryId given?}
    C -->|yes| D[Load active category incl. descendants]
    D -->|not found/inactive| E2[404 NOT_FOUND]
    C -->|no| F
    D --> F[Query eligible questions by category + difficulty]
    F --> G{count >= questionCount?}
    G -->|no| E3[422 INSUFFICIENT_QUESTIONS availableCount]
    G -->|yes| H[Random selection without replacement]
    H --> I[Transaction: insert quiz_session + quiz_session_questions]
    I --> J[Return 201 with questions, no is_correct]
```

### Request

```json
{ "categoryId": "uuid", "difficulty": ["EASY", "MEDIUM"], "questionCount": 10 }
```

| Field | Rules |
|---|---|
| `categoryId` | Optional UUID. Omitted = all active categories (OQ-04). |
| `difficulty` | Optional array of `EASY` / `MEDIUM` / `HARD`; empty/omitted = all; duplicates ignored. |
| `questionCount` | Integer, 1–50 (OQ-01); default 10 if omitted. |

### Response `201`

```json
{
  "quizId": "uuid",
  "status": "IN_PROGRESS",
  "totalQuestions": 10,
  "startedAt": "2026-01-01T10:00:00Z",
  "questions": [
    { "id": "uuid", "text": "…", "order": 1,
      "answers": [ { "id": "uuid", "text": "…" } ] }
  ]
}
```

Answers are returned in persisted `display_order`. The response contains **no** `is_correct`, `correctAnswerId` or explanation (BR-X-02).

## 4. Business rules

| ID | Rule |
|---|---|
| BR-CRE-01 | Only eligible questions (FN-02 §3.3) can be selected. |
| BR-CRE-02 | Selection is uniformly random without replacement; a question appears at most once per quiz. |
| BR-CRE-03 | The selected set and its order are persisted (`quiz_session_questions`: `quiz_session_id`, `question_id`, `display_order`) and never altered (BR-X-03). |
| BR-CRE-04 | Session and question-set creation happen in one transaction; no partial sessions. |
| BR-CRE-05 | If fewer eligible questions than requested exist, the request is rejected, not shortened (OQ-02). |
| BR-CRE-06 | New sessions start as `IN_PROGRESS` with `started_at = now()`; result fields are empty until completion. |
| BR-CRE-07 | Each call creates a new session; the endpoint is not idempotent (the UI prevents double submits). |
| BR-CRE-08 | Answer order within a question is persisted by `display_order` and stable across reloads. |

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-CRE-01 | Validate the body with a Zod schema; unknown fields are rejected or stripped (consistent project-wide). |
| FR-CRE-02 | Resolve category (with descendants) and reject unknown/inactive with 404. |
| FR-CRE-03 | Check availability and reject with 422 including `availableCount`. |
| FR-CRE-04 | Persist session + question set transactionally. |
| FR-CRE-05 | Return questions with exactly four answers each, without correctness data. |
| FR-CRE-06 | Persist the requested `question_count` on the session. |
| FR-CRE-07 | Persist the quiz configuration (categoryId, difficulties) to enable Retry and display on results (proposal: add `category_id` and `difficulty_filter` columns or a config JSON; to be confirmed by the architect). |

## 6. Data requirements (provisional)

`quiz_sessions` (HLD §5.4): `id, status (IN_PROGRESS|COMPLETED), question_count, started_at, completed_at?, correct_answers, score_percentage`.
`quiz_session_questions` (roadmap Phase 0): `quiz_session_id, question_id, display_order`, unique `(quiz_session_id, question_id)` and `(quiz_session_id, display_order)`.
Configuration storage (see FR-CRE-07) is a **technical consideration**, not yet in the HLD.

## 7. Validation and errors

| Condition | Status / code |
|---|---|
| Invalid body / count out of range / bad enum | 400 `VALIDATION_ERROR` |
| Category not found / inactive | 404 `NOT_FOUND` |
| Not enough eligible questions | 422 `INSUFFICIENT_QUESTIONS` (`details.availableCount`) |
| DB error | 500 `INTERNAL_ERROR` (nothing persisted) |

## 8. Security and privacy

- Response must be verified by automated test for absence of `isCorrect`, `is_correct`, `correctAnswerId`, `explanation` (roadmap Phase 8).
- No authentication; quiz id is an unguessable UUID v4.

## 9. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-CRE-01 | Given 20 eligible Easy questions, request 10 Easy → 201, 10 distinct questions, each with 4 answers. |
| AC-CRE-02 | Response JSON contains no correctness fields (deep scan). |
| AC-CRE-03 | Given 5 eligible and request 6 → 422 with `availableCount` 5; no session row created. |
| AC-CRE-04 | Given `questionCount: 0`, `51`, `"ten"` → 400. |
| AC-CRE-05 | Given unknown category UUID → 404. |
| AC-CRE-06 | Given omitted `categoryId` → questions drawn from all active categories. |
| AC-CRE-07 | After bank changes (question deactivated), `GET /quizzes/:id` still returns the original set. |
| AC-CRE-08 | Simulated DB failure inside the transaction → no `quiz_sessions` row remains. |
| AC-CRE-09 | Inactive questions and questions with invalid answer sets are never selected. |
| AC-CRE-10 | Two quizzes created with the same config can differ in questions/order (randomness), and all questions in each are unique. |

## 10. Edge cases

Requested count equals availability (boundary → success). Concurrent bank edit between count check and select (inside the transaction → consistent snapshot or 422). Duplicate difficulty values. `difficulty: []`.

## 11. Open questions

OQ-01, OQ-02, OQ-04, OQ-05, OQ-06; storage of configuration for Retry (FR-CRE-07); randomisation method (e.g. `ORDER BY random()` vs. ID sampling — technical consideration for large banks).
