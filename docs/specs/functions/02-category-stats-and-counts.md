# FN-02 — Category Statistics and Question Counts

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Module | Category / Question |
| Endpoints | `GET /api/categories/:id/stats`, `GET /api/questions/count` |
| Source | HLD §2.1, §6.1, §6.2; roadmap Phase 3 |
| Consumers | PAGE-01 (availability), FN-03 (shared counting logic) |

## 2. What it does

Reports how many quiz-eligible questions exist per difficulty for a category, and counts questions matching arbitrary filters, so the UI can prevent impossible quiz configurations.

## 3. How it works

### 3.1 `GET /api/categories/:id/stats`

Returns counts of **eligible** questions grouped by difficulty for the category (including descendants, OQ-05).

```json
{
  "categoryId": "uuid",
  "total": 40,
  "byDifficulty": { "EASY": 15, "MEDIUM": 15, "HARD": 10 }
}
```

### 3.2 `GET /api/questions/count`

Query parameters (all optional): `categoryId` (UUID), `difficulty` (repeatable or comma-separated: `EASY|MEDIUM|HARD`).

```json
{ "count": 25 }
```

### 3.3 Eligibility (shared definition)

A question is **eligible** when: `questions.is_active = true` AND its category is active AND it has exactly four answers with exactly one correct (BR-X-05; guaranteed by FN-07).

## 4. Business rules

| ID | Rule |
|---|---|
| BR-CNT-01 | Only eligible questions are counted. |
| BR-CNT-02 | Omitting `categoryId` counts across all active categories. |
| BR-CNT-03 | Omitting `difficulty` equals all difficulties; multiple values are OR-combined. |
| BR-CNT-04 | The count logic is the same function used by quiz creation (FN-03) so UI and backend agree. |
| BR-CNT-05 | Counts are advisory: FN-03 re-checks at creation time. |

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-CNT-01 | Stats endpoint returns total and per-difficulty counts, with zero for absent difficulties. |
| FR-CNT-02 | Count endpoint returns the number of eligible questions matching the filters. |
| FR-CNT-03 | Invalid `categoryId` format or unknown difficulty value → `400 VALIDATION_ERROR`. |
| FR-CNT-04 | Unknown or inactive category in stats → `404 NOT_FOUND`; in count with an unknown (valid UUID) category → `count: 0` (assumption: filter semantics, no 404). |
| FR-CNT-05 | Endpoints never return question text, answers or correctness. |
| FR-CNT-06 | Both endpoints are read-only and idempotent. |

## 6. Data requirements

Reads `questions(category_id, difficulty, is_active)`, `categories`, `answers`. Proposed index: `questions(category_id, difficulty, is_active)` (roadmap Phase 2).

## 7. Validation and errors

| Condition | Status / code |
|---|---|
| Bad UUID / difficulty | 400 `VALIDATION_ERROR` |
| Stats for unknown/inactive category | 404 `NOT_FOUND` |

## 8. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-CNT-01 | Given seeded data (15/15/10), stats returns total 40 and the same breakdown. |
| AC-CNT-02 | Given an inactive question, then it is excluded from counts. |
| AC-CNT-03 | `count?difficulty=EASY&difficulty=HARD` returns Easy + Hard only. |
| AC-CNT-04 | `count` with no filters returns the number of all eligible questions. |
| AC-CNT-05 | `count?difficulty=EXPERT` → 400. |
| AC-CNT-06 | Parent category stats include child categories' questions. |
| AC-CNT-07 | Category with no questions returns zeros, not an error. |

## 9. Edge cases

Large banks — counts rely on indexes; no pagination needed for these endpoints. If a question list endpoint (`GET /questions`) is added later, it must paginate (roadmap Phase 3).

## 10. Open questions

OQ-05; whether `GET /questions` (list) is in MVP at all — HLD §6.2 marks it "administrative or future use". Assumption: not implemented in MVP; only `/questions/count`.
