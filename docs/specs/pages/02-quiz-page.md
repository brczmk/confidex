# PAGE-02 — Quiz Page (`QuizPage`)

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Route (proposed) | `/quiz/:quizId` |
| Source | HLD §2.2, §4.1, §7; roadmap Phase 6 |
| Uses | FN-04, FN-05, FN-06 |

## 2. Purpose

Presents one question at a time with four answer options, accepts exactly one answer per question, shows immediate correctness feedback (correct answer highlighted, explanation if available) and moves to the results after the last question.

## 3. Scope

**In scope:** question display, progress, answer submission, feedback, navigation to next question, session restore on refresh.
**Out of scope (MVP):** timer, going back to change an answer, skipping, bookmarking, pausing.

## 4. Actors and permissions

Anonymous local user holding the quiz UUID (BR-X-06).

## 5. How it works

```mermaid
stateDiagram-v2
    [*] --> Loading
    Loading --> Question: GET quiz OK, unanswered question exists
    Loading --> Redirect: quiz COMPLETED
    Loading --> NotFound: 404
    Loading --> Error: network/5xx
    Question --> Submitting: user submits answer
    Submitting --> Feedback: 200 correct/incorrect
    Submitting --> Question: network error (answer not lost, retry allowed)
    Submitting --> Question: 409 already answered -> sync state
    Feedback --> Question: Next question
    Feedback --> Completing: last question answered
    Completing --> Redirect: complete OK
    Completing --> Feedback: error (retry Complete)
    Redirect --> [*]: to /quiz/:id/results
```

1. On mount the page calls `GET /api/quizzes/:id` (FN-04). The response contains the ordered questions, which of them are already answered (with the stored selected answer and feedback data), and the index of the first unanswered question.
2. The page shows the first unanswered question. Refresh therefore restores the same set and position (BR-X-03).
3. The user selects one option and confirms (single click selects and submits, or select + "Submit" — see OQ-PQ-01). The page calls `POST /api/quizzes/:id/answers` (FN-05).
4. The response (`correct`, `correctAnswerId`, `explanation`) is rendered. Selected answer and correct answer are highlighted; controls become read-only.
5. "Next question" advances. After the final answer the page calls `POST /api/quizzes/:id/complete` (FN-06, OQ-09) and navigates to the Results page.

## 6. UI elements

| Element | Behaviour |
|---|---|
| Progress indicator | "Question X of N" plus a progress bar. X = number of the currently shown question. Based on backend state. |
| Question text | Plain text, wraps; preserves line breaks. |
| Answer options | Exactly four, in the persisted `display_order`, each a button/radio with a stable ID. |
| Submit control | Disabled until an option is selected; disabled while submitting. |
| Feedback panel | After submit: "Correct!" or "Incorrect". Correct option highlighted green + icon, wrong selection highlighted red + icon. Explanation shown when present; omitted (no empty box) when absent. |
| Next / Finish button | Appears after feedback. Label "Next question", or "Finish quiz" on the last question. |
| Leave quiz | A link back to the dashboard. Leaving does not delete the session (OQ-06); a confirmation dialog warns that progress is kept but the quiz is unfinished. |

## 7. Business rules

| ID | Rule |
|---|---|
| BR-QZ-01 | Correctness is revealed only in the response to submitting that question (BR-X-02). |
| BR-QZ-02 | A question can be answered once. After feedback, options are locked (BR-X-04). |
| BR-QZ-03 | Questions are shown in the persisted order; the user cannot navigate to unanswered later questions or back to change an answered one. |
| BR-QZ-04 | Position is derived from backend state, never from local state alone. |
| BR-QZ-05 | A completed quiz cannot be answered; the page redirects to results. |

## 8. Functional requirements

| ID | Requirement |
|---|---|
| FR-QZ-01 | The page loads session state from the backend using the route `quizId`. |
| FR-QZ-02 | The page displays one question with exactly four options and progress "X of N". |
| FR-QZ-03 | The user can select exactly one option; selecting another before submission changes the selection. |
| FR-QZ-04 | Submitting sends `{questionId, answerId}`; the control is disabled while pending to prevent duplicate submissions. |
| FR-QZ-05 | After the response, the page highlights the selected and the correct option and shows the explanation if available. |
| FR-QZ-06 | After feedback, options are non-interactive. |
| FR-QZ-07 | "Next question" shows the next unanswered question; no extra API call is required if already loaded. |
| FR-QZ-08 | After the last answer, the page calls the complete endpoint and navigates to the results page. |
| FR-QZ-09 | Page refresh at any point restores the same question set; answered questions are not shown again; if the current question was already answered, its feedback is shown again with a Next button. |
| FR-QZ-10 | If the quiz is `COMPLETED` on load, the page redirects to the results page. |
| FR-QZ-11 | If the quiz does not exist, show a "Quiz not found" page with a link to the dashboard. |
| FR-QZ-12 | Network errors during submit keep the selection and show a retry action; the session is not lost. |

## 9. Validation and error handling

| Condition | UI behaviour |
|---|---|
| `GET` 404 / malformed UUID (400) | "Quiz not found" with Dashboard link. |
| Submit → 409 already answered | Reload state via FN-04, show the stored feedback. |
| Submit → 409 quiz completed | Redirect to results. |
| Submit → 422 invalid question/answer pair | Generic error banner "Something went wrong"; reload state. (Should not happen with a correct client.) |
| Submit → network/5xx | Banner with Retry; selection preserved. |
| Complete → error | Keep Finish button visible, allow retry (endpoint is idempotent, FN-06). |

## 10. Responsive and accessibility

- Options are full-width tap targets (≥ 44 px) on mobile.
- Options form a radio group with a label (the question text); arrow keys move selection, Enter submits.
- Feedback is announced via an `aria-live="polite"` region; colour is never the only signal (icons + text).
- Focus moves to the feedback panel/Next button after submit, and to the question heading after "Next".

## 11. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-QZ-01 | Given a new 10-question quiz, when the page opens, then "Question 1 of 10" and four options are shown. |
| AC-QZ-02 | Given the network inspector, when the quiz loads, then no response field reveals `is_correct` or the correct answer id for unanswered questions. |
| AC-QZ-03 | Given an option selected, when Submit is clicked, then exactly one request is sent and options become locked after the response. |
| AC-QZ-04 | Given a wrong answer, then the selected option is marked incorrect, the correct option is marked correct and the explanation (if any) is displayed. |
| AC-QZ-05 | Given the user answered 3 questions, when the page is refreshed, then "Question 4 of N" is displayed with the same question set. |
| AC-QZ-06 | Given the user refreshes right after answering question 3 without pressing Next, then feedback for question 3 is shown again with Next. |
| AC-QZ-07 | Given the last question is answered, when Finish is pressed, then the user lands on the results page. |
| AC-QZ-08 | Given a completed quiz, when `/quiz/:id` is opened, then the user is redirected to results. |
| AC-QZ-09 | Given an unknown quiz id, then the not-found page is shown. |
| AC-QZ-10 | Given the same question answered twice via API (e.g. second tab), then the second submit is rejected with 409 and the UI shows the stored result. |
| AC-QZ-11 | Given keyboard-only use, the complete quiz can be answered. |

## 12. Edge cases

- Same quiz open in two tabs: server-side duplicate protection wins; UI syncs on 409.
- Question with no explanation: explanation area hidden.
- Very long question/answer texts wrap without breaking layout.
- Question deactivated in the bank mid-quiz: no effect (persisted set, BR-X-03).

## 13. Open questions

- **OQ-PQ-01** Submit interaction: select-then-confirm (recommended, avoids mis-taps) vs. submit on first click. Assumption: select-then-confirm.
- OQ-06 (abandoned sessions), OQ-08 (explanations optional), OQ-09 (auto-complete).
