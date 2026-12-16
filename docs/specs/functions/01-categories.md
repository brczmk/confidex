# FN-01 — List and Get Categories

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Module | Category |
| Endpoints | `GET /api/categories`, `GET /api/categories/:id` |
| Source | HLD §2.1, §4.2, §5.1, §6.1; roadmap Phase 3 |
| Consumers | PAGE-01 |

## 2. What it does

Returns the active knowledge categories (with hierarchy) and the details of a single category so the dashboard can present choices.

## 3. How it works

1. Query categories where `is_active = true`.
2. Build parent/child relationships via `parent_id` (one level shown in MVP UI; model allows deeper — assumption).
3. For each category include `questionCount` (active questions, descendants included; OQ-05) — computed via FN-02 logic.
4. Return sorted by `name` ascending (assumption).

### List response (provisional)

```json
{
  "items": [
    {
      "id": "uuid",
      "name": "Science",
      "description": "…",
      "parentId": null,
      "questionCount": 120,
      "children": [
        { "id": "uuid", "name": "Biology", "description": null, "parentId": "uuid", "questionCount": 40 }
      ]
    }
  ]
}
```

### Detail response (provisional)

Same fields as one list item plus `createdAt`.

## 4. Business rules

| ID | Rule |
|---|---|
| BR-CAT-01 | Inactive categories are never returned by the list; the detail endpoint returns `404` for inactive categories. |
| BR-CAT-02 | A child category whose parent is inactive is not returned (assumption — avoids orphan display). |
| BR-CAT-03 | A category with zero questions is still returned with `questionCount: 0` (UI can show it disabled). |
| BR-CAT-04 | The category hierarchy must not contain cycles; enforced at seed/write time (FN-07). |

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-CAT-01 | `GET /api/categories` returns all active categories with id, name, description, parentId, questionCount. |
| FR-CAT-02 | `GET /api/categories/:id` returns one active category or `404 NOT_FOUND`. |
| FR-CAT-03 | `:id` must be a valid UUID, otherwise `400 VALIDATION_ERROR`. |
| FR-CAT-04 | Response contains no question content or answer data. |
| FR-CAT-05 | The endpoints are read-only and idempotent. |

## 6. Data requirements

`categories(id UUID PK, name VARCHAR, description TEXT?, parent_id UUID? → categories.id, is_active BOOLEAN, created_at TIMESTAMP)` — HLD §5.1. Index on `parent_id` and `is_active` (proposal).

## 7. Validation and errors

| Condition | Status / code |
|---|---|
| Malformed UUID | 400 `VALIDATION_ERROR` |
| Not found or inactive | 404 `NOT_FOUND` |
| DB failure | 500 `INTERNAL_ERROR` |

## 8. Security

No authentication in MVP. Output is public catalogue data; no sensitive fields.

## 9. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-CAT-01 | Given 3 active and 1 inactive category, when listing, then 3 are returned. |
| AC-CAT-02 | Given Science → Biology, when listing, then Biology appears as a child of Science. |
| AC-CAT-03 | Given an inactive id, when requesting details, then 404. |
| AC-CAT-04 | Given `GET /categories/abc`, then 400. |
| AC-CAT-05 | Given an empty category, then it is returned with `questionCount` 0. |
| AC-CAT-06 | Given active child under inactive parent, then it is not returned (BR-CAT-02). |

## 10. Edge cases

Empty database → `{ "items": [] }` (200). Deep hierarchies → counts aggregate recursively. Concurrent deactivation → eventually consistent per request.

## 11. Open questions

OQ-05 (descendant inclusion), hierarchy depth limit, whether `questionCount` belongs in the list or only in FN-02 (stats). Assumption: included to save a round trip.
