# PAGE-01 — Dashboard Page (`DashboardPage`)

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Route (proposed) | `/` |
| Source | HLD §2.1, §4.1; roadmap Phase 5 |
| Uses | FN-01, FN-02, FN-03 |

## 2. Purpose

Landing page. Lets the user see which knowledge categories exist, how many questions are available, configure a quiz (category, difficulty, number of questions) and start it.

## 3. Scope

**In scope:** category list, availability counts, quiz configuration, validation, starting a quiz.
**Out of scope (MVP):** user profile, history, statistics, timed quizzes, question management.

## 4. Actors and permissions

Single anonymous local user. No roles (BR-X-06).

## 5. How it works

```mermaid
sequenceDiagram
    participant U as User
    participant P as DashboardPage
    participant API as Backend
    U->>P: Open /
    P->>API: GET /api/categories
    API-->>P: categories + descriptions
    P->>API: GET /api/categories/:id/stats (per category, or on selection)
    API-->>P: counts per difficulty
    U->>P: Select category, difficulty, count
    P->>P: Client-side pre-validation (counts)
    U->>P: Click "Start quiz"
    P->>API: POST /api/quizzes
    API-->>P: 201 quizId (or error)
    P->>U: Navigate to /quiz/:quizId
```

## 6. UI elements

| Element | Behaviour |
|---|---|
| Category cards/list | Show name, description, total available questions. Selectable (single selection). Child categories shown under their parent (HLD §5.1). Inactive categories are not shown. |
| "All categories" (mixed) option | Selecting it omits `categoryId` in the request (OQ-04). |
| Difficulty selector | Options: All (default), Easy, Medium, Hard. Multi-select of Easy/Medium/Hard is allowed; "All" equals none/all selected. |
| Availability indicator | For the current category + difficulty combination, shows "N questions available". Updates when selection changes. |
| Question count control | Integer input/stepper. Default 10. Min 1, max = min(50, available) (OQ-01). |
| Start quiz button | Enabled only when the configuration is valid. Shows pending state while the request runs. |
| Inline message area | Validation and API error messages (see §9). |

Defaults on first load (confirmed, HLD §2.1): 10 questions, all difficulty levels, one category (first available category preselected — assumption).

## 7. Business rules

| ID | Rule |
|---|---|
| BR-DASH-01 | Only active categories are displayed. |
| BR-DASH-02 | Counts shown count only active questions that have valid answers. |
| BR-DASH-03 | The requested count must not exceed the available count for the chosen filters. The UI prevents this and the backend re-validates (never trust the client). |
| BR-DASH-04 | Selecting a parent category includes its descendant categories' questions (OQ-05). |

## 8. Functional requirements

| ID | Requirement |
|---|---|
| FR-DASH-01 | On load, the page requests the category list and displays name, description and available question count for each. |
| FR-DASH-02 | The user can select exactly one category or the "all categories" option. |
| FR-DASH-03 | The user can select Easy, Medium, Hard or all difficulties. |
| FR-DASH-04 | The user can set the number of questions; default is 10. |
| FR-DASH-05 | The page shows the number of available questions for the current category/difficulty selection and updates it on change. |
| FR-DASH-06 | If the requested count exceeds availability, the page shows an explanatory message and disables Start (OQ-02). |
| FR-DASH-07 | Clicking Start sends `POST /api/quizzes` with `categoryId?`, `difficulty[]`, `questionCount`. |
| FR-DASH-08 | On success the page navigates to `/quiz/:quizId`. |
| FR-DASH-09 | While starting, the Start button is disabled and shows a pending indicator; double-clicks create only one quiz. |
| FR-DASH-10 | The page supports retry from the Results page by accepting the previous configuration (query/route state) as initial values (see PAGE-03). |

## 9. Validation and error messages

| Condition | UI behaviour |
|---|---|
| Category list fails to load | Error state with "Retry" button (PAGE-04). |
| Zero active categories | Empty state: "No categories available yet." |
| Selected combination has 0 questions | Message "No questions match this selection." Start disabled. |
| Count > available | "Only N questions are available for this selection." Start disabled. |
| Count not an integer / < 1 | Field error "Enter a whole number of at least 1." |
| API `422 INSUFFICIENT_QUESTIONS` (race: bank changed) | Show message with returned available count, refresh counts. |
| API `404` category not found / inactive | "This category is no longer available." Refresh list. |
| Network / 5xx | Non-destructive error banner, selection preserved, Retry available. |

## 10. States

Loading (skeleton cards), Empty, Error, Ready, Submitting. All states follow PAGE-04.

## 11. Responsive and accessibility

- Cards in a grid on desktop (≥ 3 columns), single column on mobile.
- Category cards are keyboard-focusable radio-like controls with visible focus; selected state is not conveyed by colour alone.
- Count input has a label and error text linked via `aria-describedby`.

## 12. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-DASH-01 | Given seeded categories, when the page loads, then each active category appears with description and count. |
| AC-DASH-02 | Given default state, when the page loads, then count = 10 and difficulty = All. |
| AC-DASH-03 | Given a category with 5 Easy questions, when the user selects Easy and count 6, then Start is disabled and the message "Only 5 questions are available…" is shown. |
| AC-DASH-04 | Given a valid configuration, when the user clicks Start, then one `POST /api/quizzes` is sent and the user lands on `/quiz/:id`. |
| AC-DASH-05 | Given the backend is down, when the page loads, then an error state with Retry is shown; after the backend returns, Retry shows categories. |
| AC-DASH-06 | Given an inactive category, then it is never displayed. |
| AC-DASH-07 | Given a double-click on Start, then exactly one quiz session is created. |

## 13. Edge cases

- Question bank changes between display and start (counts stale) → backend decides; UI handles `422`.
- Category with children but no direct questions → count aggregates descendants (OQ-05).
- Very long category names/descriptions → truncate with accessible full text.

## 14. Open questions

OQ-01, OQ-02, OQ-04, OQ-05 (see `../README.md` §5). Also: should the last-used configuration be remembered (e.g. `localStorage`)? Assumption: no, except for Retry.
