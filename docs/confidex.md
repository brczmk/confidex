# Confidex -- High-Level Design (HLD)

**Version:** 1.0\
**Status:** Initial design / MVP\
**Architecture:** Full-stack TypeScript, client-server\
**Deployment:** Local Docker Compose environment

## 1. Purpose and scope

Confidex is a local-first knowledge development application. Users
choose a topic, configure a quiz, answer multiple-choice questions and
review their results. The system maintains a structured question bank
covering multiple subjects and difficulty levels.

This document describes the MVP architecture and the main extension
points. User accounts, advanced analytics and adaptive learning are
future capabilities, not MVP requirements.

## 2. Functional requirements

### 2.1 Dashboard and quiz configuration

-   Display active knowledge categories and descriptions.
-   Display available question counts per category and difficulty.
-   Allow selection of one category or a mixed-category quiz.
-   Allow selection of Easy, Medium, Hard or all difficulty levels.
-   Allow configuration of the number of questions.
-   Validate availability before creating a quiz session.

Suggested defaults: 10 questions, all difficulty levels, one category.

### 2.2 Gameplay

-   Present one question at a time with four answer options.
-   Allow exactly one submitted answer per question.
-   Display question number and progress.
-   Provide immediate correctness feedback.
-   Highlight the correct answer after submission.
-   Display an explanation when available.
-   Prevent duplicate submissions and answering questions outside the
    active session.

### 2.3 Results

-   Display total questions, correct answers, incorrect answers and
    percentage score.
-   Display quiz duration if tracked.
-   Show an incorrect-answer review with the question, selected answer,
    correct answer and explanation.
-   Provide retry and dashboard navigation.

## 3. High-level architecture

The system uses a React frontend, a Node.js API and PostgreSQL. The
frontend communicates with the backend over HTTP using REST endpoints.
The backend owns quiz session state, question selection, answer
validation and scoring.

``` mermaid
flowchart TD
    U[User / Browser]

    subgraph Docker["Docker Compose environment"]
        FE[Frontend - React + TypeScript]
        BE[Backend - Fastify + TypeScript]
        DB[(PostgreSQL)]

        FE -->|REST / HTTP| BE
        BE -->|Prisma / SQL| DB
    end

    U --> FE
```

### 3.1 Services

  Service      Responsibility
  ------------ --------------------------------------------------------
  Frontend     Dashboard, quiz flow, feedback and results UI
  Backend      REST API, business rules, quiz sessions and validation
  PostgreSQL   Categories, questions, answers and persisted quiz data

### 3.2 Recommended technology choices

  Layer                    Technology
  ------------------------ ------------------------------
  Frontend                 React, TypeScript, Vite
  Styling                  Plain CSS (Tailwind not adopted)
  Backend                  Node.js, TypeScript, Fastify
  Database                 PostgreSQL
  ORM/migrations           Prisma
  Validation               Zod
  API docs                 Not implemented (post-MVP)
  Unit/integration tests   node --test (backend), Vitest (frontend)
  End-to-end tests         Playwright
  Local deployment         Docker Compose

## 4. Component design

### 4.1 Frontend

Main pages:

-   `DashboardPage`: category selection and quiz configuration.
-   `QuizPage`: question, answer options, progress and feedback.
-   `ResultsPage`: score and incorrect-answer review.

Suggested component groups:

-   `categories/`: category cards and selectors.
-   `quiz/`: question panel, answer option, progress indicator and
    feedback.
-   `results/`: score summary and incorrect-answer review.
-   `common/`: reusable buttons, layout and loading/error states.

Suggested frontend structure:

``` text
frontend/src/
├── components/
│   ├── common/
│   ├── categories/
│   ├── quiz/
│   └── results/
├── pages/
│   ├── DashboardPage.tsx
│   ├── QuizPage.tsx
│   └── ResultsPage.tsx
├── services/
│   ├── api.ts
│   ├── categoryService.ts
│   └── quizService.ts
├── hooks/
├── types/
├── utils/
├── App.tsx
└── main.tsx
```

### 4.2 Backend modules

**Category module** - List active categories. - Return category details
and available question counts. - Support parent/child category
relationships.

**Question module** - Store and retrieve questions. - Filter by category
and difficulty. - Select randomized question sets without replacement. -
Support explanations and active/inactive status.

**Quiz module** - Create and manage quiz sessions. - Store the selected
question set. - Validate submitted answers. - Prevent duplicate
submissions. - Calculate results and provide review data.

**Statistics module (future)** - Aggregate historical performance. -
Track progress by category and difficulty. - Identify weak knowledge
areas.

## 5. Data model

PostgreSQL is the source of truth for question content and persisted
quiz data.

### 5.1 Categories

  Field         Type             Notes
  ------------- ---------------- ------------------------------
  id            UUID             Primary key
  name          VARCHAR          Category name
  description   TEXT             Optional description
  parent_id     UUID, nullable   Self-reference for hierarchy
  is_active     BOOLEAN          Visibility/availability
  created_at    TIMESTAMP        Creation time

Example hierarchy: Science → Biology, Physics, Chemistry.

### 5.2 Questions

  Field           Type             Notes
  --------------- ---------------- ------------------------------
  id              UUID             Primary key
  category_id     UUID             Category reference
  question_text   TEXT             Question body
  difficulty      ENUM             EASY / MEDIUM / HARD
  explanation     TEXT, nullable   Learning explanation
  is_active       BOOLEAN          Available for quiz selection
  created_at      TIMESTAMP        Creation time
  updated_at      TIMESTAMP        Last modification

### 5.3 Answers

  Field           Type      Notes
  --------------- --------- --------------------
  id              UUID      Primary key
  question_id     UUID      Question reference
  answer_text     TEXT      Answer option
  is_correct      BOOLEAN   Correctness flag
  display_order   INTEGER   Presentation order

Application validation must enforce exactly four answers and exactly one
correct answer per active question. Database constraints or
transactional validation should be used where practical.

### 5.4 Quiz sessions (MVP)

  Field              Type                  Notes
  ------------------ --------------------- -------------------------
  id                 UUID                  Primary key
  status             ENUM                  IN_PROGRESS / COMPLETED
  question_count     INTEGER               Requested quiz length
  started_at         TIMESTAMP             Start time
  completed_at       TIMESTAMP, nullable   Completion time
  correct_answers    INTEGER               Final correct count
  score_percentage   NUMERIC               Final percentage

### 5.5 Quiz responses (MVP)

  Field                Type        Notes
  -------------------- ----------- --------------------
  id                   UUID        Primary key
  quiz_session_id      UUID        Session reference
  question_id          UUID        Question reference
  selected_answer_id   UUID        Selected option
  is_correct           BOOLEAN     Validation result
  answered_at          TIMESTAMP   Submission time

Add a unique constraint on `(quiz_session_id, question_id)` to prevent
multiple answers for the same question in one session.

### 5.6 Relationships

``` mermaid
erDiagram
    CATEGORIES ||--o{ QUESTIONS : contains
    QUESTIONS ||--|{ ANSWERS : has
    QUIZ_SESSIONS ||--|{ QUIZ_RESPONSES : records
    QUESTIONS ||--o{ QUIZ_RESPONSES : answered
    ANSWERS ||--o{ QUIZ_RESPONSES : selected
    CATEGORIES ||--o{ CATEGORIES : parent_of
```

## 6. API design

Base path: `/api`

### 6.1 Categories

  Method   Endpoint                  Purpose
  -------- ------------------------- -------------------------------
  GET      `/categories`             List active categories
  GET      `/categories/:id`         Get category details
  GET      `/categories/:id/stats`   Get available question counts

### 6.2 Questions

  -----------------------------------------------------------------------
  Method                  Endpoint                Purpose
  ----------------------- ----------------------- -----------------------
  GET                     `/questions`            Filter/search questions
                                                  (administrative or
                                                  future use)

  GET                     `/questions/count`      Count questions
                                                  matching filters
  -----------------------------------------------------------------------

Question-bank administration endpoints should be added only if an admin
interface is introduced.

### 6.3 Quizzes

  Method   Endpoint                  Purpose
  -------- ------------------------- -------------------------------------
  POST     `/quizzes`                Create quiz session
  GET      `/quizzes/:id`            Get current quiz state
  POST     `/quizzes/:id/answers`    Submit an answer
  POST     `/quizzes/:id/complete`   Complete quiz and calculate results
  GET      `/quizzes/:id/results`    Retrieve results and review

### 6.4 Create quiz example

Request:

``` json
{
  "categoryId": "category-uuid",
  "difficulty": ["EASY", "MEDIUM"],
  "questionCount": 10
}
```

Response:

``` json
{
  "quizId": "quiz-uuid",
  "totalQuestions": 10,
  "status": "IN_PROGRESS",
  "questions": [
    {
      "id": "question-uuid",
      "text": "What is the capital of Hungary?",
      "answers": [
        { "id": "answer-1", "text": "Vienna" },
        { "id": "answer-2", "text": "Budapest" },
        { "id": "answer-3", "text": "Prague" },
        { "id": "answer-4", "text": "Warsaw" }
      ]
    }
  ]
}
```

**Security requirement:** the create-quiz response must not expose the
correct answer or `is_correct` flag.

### 6.5 Submit answer example

Request:

``` json
{
  "questionId": "question-uuid",
  "answerId": "answer-2"
}
```

Response:

``` json
{
  "correct": true,
  "correctAnswerId": "answer-2",
  "explanation": "Budapest is the capital of Hungary."
}
```

The backend must verify that the session is active, the question belongs
to the session, the answer belongs to the question and the question has
not already been answered.

### 6.6 Results example

``` json
{
  "quizId": "quiz-uuid",
  "totalQuestions": 10,
  "correctAnswers": 8,
  "incorrectAnswers": 2,
  "scorePercentage": 80,
  "incorrectQuestions": [
    {
      "question": "Example question",
      "selectedAnswer": "Incorrect answer",
      "correctAnswer": "Correct answer",
      "explanation": "Explanation of the correct answer."
    }
  ]
}
```

## 7. Quiz lifecycle

``` mermaid
flowchart TD
    A[Dashboard] --> B[Select category]
    B --> C[Configure difficulty and question count]
    C --> D[Create quiz]
    D --> E[Display question]
    E --> F[Select answer]
    F --> G[Backend validates answer]
    G --> H[Display feedback and explanation]
    H --> I{More questions?}
    I -->|Yes| E
    I -->|No| J[Complete quiz]
    J --> K[Calculate results]
    K --> L[Show results]
    L --> M[Review incorrect answers]
    M --> N[Retry or return to dashboard]
```

### 7.1 Question selection

When a quiz is created:

1.  Validate category, difficulty and question count.
2.  Query active questions matching the selected filters.
3.  Check that enough questions are available.
4.  Select the requested number randomly without replacement.
5.  Create a quiz session and persist its question set.
6.  Return question text and answer options, excluding correctness
    metadata.

Persisting the selected question set is important so that the session
remains stable even if the question bank changes during gameplay.

### 7.2 Answer validation

1.  Receive the selected answer.
2.  Verify that the quiz session is active.
3.  Verify that the question belongs to the session.
4.  Verify that the answer belongs to the question.
5.  Reject duplicate submissions.
6.  Compare the selected answer with the correct answer.
7.  Persist the response.
8.  Return correctness, correct answer and explanation.

The backend is authoritative for correctness and score calculation.

## 8. Deployment design

The local environment contains three containers:

  Container             Responsibility
  --------------------- -----------------
  `confidex-frontend`   Web application
  `confidex-backend`    REST API
  `confidex-database`   PostgreSQL

Suggested project structure:

``` text
confidex/
├── frontend/
├── backend/
├── database/
│   ├── migrations/
│   └── seed/
├── docker/
│   ├── frontend.Dockerfile
│   └── backend.Dockerfile
├── docker-compose.yml
├── .env.example
├── .gitignore
├── README.md
└── confidex.md
```

Start:

``` bash
docker compose up -d --build
```

Stop:

``` bash
docker compose down
```

Remove containers and persistent data:

``` bash
docker compose down -v
```

The PostgreSQL data directory must be mounted to a named Docker volume.
The `down -v` command deletes that volume and its contents.

Suggested local endpoints:

  Service      URL
  ------------ ------------------------------
  Frontend     `http://localhost:3000`
  Backend      `http://localhost:4000`
  Health       `http://localhost:4000/health`
  PostgreSQL   `localhost:5432`

## 9. Non-functional requirements

  -----------------------------------------------------------------------
  Requirement                         Design approach
  ----------------------------------- -----------------------------------
  Local-first                         No cloud service required for core
                                      functionality

  Responsive UI                       Support desktop and mobile browsers

  Maintainability                     Separate frontend, backend and
                                      domain modules

  Data persistence                    PostgreSQL named volume

  Type safety                         TypeScript across frontend and
                                      backend

  Input validation                    Zod schemas at API boundaries

  Performance                         Indexed category, difficulty and
                                      active-status filters

  Reliability                         Backend-managed session state and
                                      duplicate-answer protection

  Security                            Do not reveal correct answers
                                      before submission

  Extensibility                       Data-driven categories and
                                      difficulty levels
  -----------------------------------------------------------------------

## 10. MVP and future scope

### MVP

-   Dashboard and category selection.
-   Difficulty and question-count configuration.
-   Randomized quiz generation.
-   Four-option questions.
-   Backend answer validation.
-   Immediate feedback and explanations.
-   Progress indicator.
-   Results and score calculation.
-   Incorrect-answer review.
-   Retry flow.
-   PostgreSQL persistence.
-   Docker Compose deployment.
-   Seed question bank.

### Future enhancements

-   User profiles and authentication.
-   Quiz history and performance statistics.
-   Progress tracking by category.
-   Daily challenges, streaks and achievements.
-   Timed quizzes.
-   Mixed-category quizzes.
-   Adaptive difficulty.
-   Bookmarked questions.
-   Weak-area tracking.
-   AI-assisted question generation.
-   Question management UI and bulk import.

## 11. Implementation roadmap

  Phase   Deliverable
  ------- --------------------------------------------------------
  1       Repository setup, Docker Compose and service skeletons
  2       PostgreSQL schema, Prisma migrations and seed data
  3       Category and question APIs
  4       Quiz creation, session state and answer validation
  5       Dashboard and quiz configuration UI
  6       Gameplay and immediate feedback UI
  7       Results and incorrect-answer review
  8       Unit, integration and end-to-end tests
  9       UX polish and MVP release

## 12. Key architectural decisions

1.  Use TypeScript for frontend and backend.
2.  Keep frontend and backend as separate applications.
3.  Use PostgreSQL as the source of truth.
4.  Use Prisma for data access and migrations.
5.  Use REST for frontend/backend communication.
6.  Keep question content in the database, not frontend code.
7.  Validate answers and calculate scores on the backend.
8.  Persist quiz sessions and selected question sets.
9.  Do not require authentication for the initial local MVP.
10. Design data relationships so user accounts and statistics can be
    added later.

## 13. Product principle

Confidex should be more than a quiz interface. Its purpose is to help
users build broad, durable knowledge and become more confident in
everyday conversations.

**Choose a topic → Answer questions → Learn from mistakes → Improve your
knowledge.**

**Confidex -- Build Knowledge. Gain Confidence.**
