# PAGE-04 — Shared Layout and UI States

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Source | HLD §4.1 (`common/` components), §9; roadmap Phases 5, 8 |
| Used by | PAGE-01, PAGE-02, PAGE-03 |

## 2. Purpose

Defines the application shell and the reusable loading / empty / error behaviour so that all pages behave consistently.

## 3. Application shell

| Element | Behaviour |
|---|---|
| Header | Product name "Confidex" (link to `/`) and tagline "Build Knowledge. Gain Confidence." |
| Content area | Centered, max-width container; one page at a time. |
| Routing | `/` → Dashboard, `/quiz/:quizId` → Quiz, `/quiz/:quizId/results` → Results, anything else → 404 page with link to `/`. |
| API client | Single typed client (`services/api.ts`); base path `/api`; translates the error envelope (FN-08) into typed errors. |

## 4. Reusable states

| State | Component behaviour | Used when |
|---|---|---|
| Loading | Skeleton or spinner with accessible text "Loading…". Shown after a 200 ms delay to avoid flicker. | Any initial data fetch. |
| Empty | Short explanation + suggested action. | No categories; no matching questions. |
| Error (retryable) | Message, optional technical hint (request id from error envelope), **Retry** button which repeats the failed request. | Network failure, 5xx. |
| Not found | "Not found" message with Dashboard link. | 404 / invalid id. |
| Pending action | Button disabled with in-button spinner; prevents duplicate submissions. | Start quiz, submit answer, complete. |

## 5. Requirements

| ID | Requirement |
|---|---|
| FR-UI-01 | Every page implements loading, empty (where applicable) and error states using the shared components. |
| FR-UI-02 | Errors never discard user input or session progress. |
| FR-UI-03 | User-facing messages never expose stack traces or internal identifiers other than the request id. |
| FR-UI-04 | All interactive elements are keyboard operable with a visible focus indicator. |
| FR-UI-05 | Text contrast meets WCAG 2.1 AA (4.5:1). |
| FR-UI-06 | Layout is usable from 320 px width up to desktop; no horizontal scrolling. |
| FR-UI-07 | Correct/incorrect and selected states use icon + text in addition to colour. |
| NFR-UI-01 | Supported browsers: current versions of Chromium, Firefox, Safari (assumption). |

## 6. Error-code mapping (UI)

| API code | Message shown |
|---|---|
| `VALIDATION_ERROR` (400) | Field-level messages when `details` map to fields, else "Please check your input." |
| `NOT_FOUND` (404) | "We couldn't find that." |
| `CONFLICT` / `QUIZ_ALREADY_ANSWERED` / `QUIZ_COMPLETED` (409) | Page-specific handling (see PAGE-02). |
| `INSUFFICIENT_QUESTIONS` (422) | "Only N questions are available for this selection." |
| 5xx / network | "Something went wrong. Please try again." |

## 7. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-UI-01 | Given any page and an unreachable backend, then the shared error state with Retry is shown and no blank screen occurs. |
| AC-UI-02 | Given an unknown route, then the 404 page with a link home is shown. |
| AC-UI-03 | Given a 320 px viewport, then no page requires horizontal scrolling. |
| AC-UI-04 | Given keyboard-only navigation, then every action on every page is reachable and visibly focused. |
| AC-UI-05 | Given a screen reader, then loading, error and feedback changes are announced via live regions. |

## 8. Open questions

- Visual design (tokens, colour palette, dark mode) is not defined in the HLD beyond "Tailwind CSS"; final visual design is out of scope of this spec.
- Internationalisation: assumption — English only for MVP.
