# PAGE-03 — Results Page (`ResultsPage`)

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Route (proposed) | `/quiz/:quizId/results` |
| Source | HLD §2.3, §4.1, §6.6; roadmap Phase 7 |
| Uses | FN-06, FN-03 (retry) |

## 2. Purpose

Shows the outcome of a completed quiz and helps the user learn from mistakes by reviewing every incorrect answer with the correct answer and explanation. Offers Retry and Return to dashboard.

## 3. Scope

**In scope:** score summary, duration, incorrect-answer review, retry, navigation.
**Out of scope (MVP):** history, comparison with earlier attempts, sharing, per-category statistics.

## 4. Actors and permissions

Anonymous local user holding the quiz UUID (BR-X-06).

## 5. How it works

1. On mount: `GET /api/quizzes/:id/results` (FN-06).
2. If the quiz is not completed yet (`409 QUIZ_NOT_COMPLETED`), the page redirects to `/quiz/:id`.
3. The page renders the summary and the review list from the response only; nothing is calculated client-side (BR-X-01).
4. **Retry** creates a *new* quiz through `POST /api/quizzes` with the same configuration (category, difficulty, question count) and navigates to it. The completed session is never mutated.
5. **Return to dashboard** navigates to `/`.

## 6. UI elements

| Element | Content |
|---|---|
| Score summary | Total questions, correct, incorrect, percentage score (e.g. "8 / 10 — 80%"). |
| Duration | `completed_at − started_at` formatted `mm:ss` (or `h:mm:ss`); hidden if unavailable (OQ-07). |
| Configuration recap | Category (or "All categories"), difficulty, question count. Needed for Retry. |
| Incorrect-answer review list | One item per incorrect question, in quiz order: question text, user's selected answer, correct answer, explanation (if any). |
| Perfect-score state | If incorrect = 0: celebratory message "All answers correct!" instead of an empty list. |
| Retry button | Starts a new quiz with the same configuration. |
| Dashboard button | Returns to `/`. |

## 7. Business rules

| ID | Rule |
|---|---|
| BR-RES-01 | Results are shown only for `COMPLETED` quizzes. |
| BR-RES-02 | Displayed numbers equal the backend-persisted values and `correct + incorrect = total`. |
| BR-RES-03 | Retry always creates a new session; if the configuration is no longer satisfiable the user is sent to the dashboard with the configuration prefilled and an explanation. |
| BR-RES-04 | Correct answers and explanations are exposed here because the quiz is completed. |
| BR-RES-05 | Unanswered questions (if any, e.g. completion allowed early — see FN-06 OQ) count as incorrect and are listed with "Not answered". |

## 8. Functional requirements

| ID | Requirement |
|---|---|
| FR-RES-01 | Display total, correct and incorrect counts and percentage score. |
| FR-RES-02 | Display quiz duration when available. |
| FR-RES-03 | List every incorrect question with the selected answer, the correct answer and the explanation (when present). |
| FR-RES-04 | When all answers are correct, display a positive state without an empty/error list. |
| FR-RES-05 | Retry starts a new quiz with the same configuration and navigates to it. |
| FR-RES-06 | Return to dashboard navigates to `/`. |
| FR-RES-07 | The page can be reloaded or opened via URL at any time and shows the same data (read-only, repeatable). |
| FR-RES-08 | An unknown quiz id shows a not-found page; an incomplete quiz redirects to the quiz page. |

## 9. Validation and error handling

| Condition | UI behaviour |
|---|---|
| 404 / malformed id | "Results not found" + Dashboard link. |
| 409 not completed | Redirect to `/quiz/:id`. |
| Network/5xx | Error state with Retry (PAGE-04). |
| Retry → 422 insufficient questions | Navigate to dashboard with config prefilled and message. |

## 10. Responsive and accessibility

- Summary stacks vertically on mobile; review items are cards.
- Score is available as text (not only a chart/colour); review list is a semantic list with headings per question.
- Retry is the primary button; focus lands on the page heading on load.

## 11. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-RES-01 | Given a quiz with 8/10 correct, then the page shows total 10, correct 8, incorrect 2, score 80%. |
| AC-RES-02 | Given 2 incorrect answers, then exactly 2 review items are shown, each with selected answer, correct answer and explanation. |
| AC-RES-03 | Given 10/10 correct, then no review list is rendered and the perfect-score message is shown. |
| AC-RES-04 | Given 0/10 correct, then 10 review items are shown and the score is 0%. |
| AC-RES-05 | Given the user clicks Retry, then a new `quizId` (different from the old one) is created with the same filters and the old session is unchanged. |
| AC-RES-06 | Given an `IN_PROGRESS` quiz, when `/quiz/:id/results` is opened, then the user is redirected to `/quiz/:id`. |
| AC-RES-07 | Given a reload, then identical results are displayed. |
| AC-RES-08 | Given a missing explanation, then the review item omits the explanation block. |

## 12. Edge cases

- Duration spanning very long idle time (abandoned then resumed): show actual elapsed time (assumption; see FN-06 OQ-07).
- Question text changed in the bank after the quiz: review shows current content (assumption) — alternative is snapshotting content; see FN-06 open questions.
- Retry when category was deactivated: handled by BR-RES-03.

## 13. Open questions

OQ-03 (rounding), OQ-07 (duration), plus: should review content be snapshotted at completion? (Recommendation: not for MVP.)
