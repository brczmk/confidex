# FN-07 — Question Bank Integrity and Seeding

## 1. Document information

| Item | Value |
|---|---|
| Status | Draft |
| Module | Database / Question |
| Interface | Prisma migrations, seed command (CLI), DB constraints |
| Source | HLD §5, §10 (seed question bank); roadmap Phase 2 |
| Consumers | FN-01…FN-06 (data), development/test environments |

## 2. What it does

Guarantees that the question bank only contains quiz-valid content and provides a repeatable way to populate a fresh database with categories and questions.

## 3. How it works

### 3.1 Schema and migrations

- Prisma migrations create `categories`, `questions`, `answers`, `quiz_sessions`, `quiz_session_questions`, `quiz_responses` with foreign keys and indexes (roadmap Phase 2).
- A fresh database must be creatable from migrations alone.

### 3.2 Seed command

1. Read seed data (structured files under `database/seed/`, e.g. JSON/TS).
2. Validate each entry (§4); abort the whole seed with a clear error listing invalid entries.
3. Upsert categories (stable identifiers or unique natural key such as parent + name) so re-running does not duplicate.
4. Upsert questions with their four answers in a transaction per question.
5. Print a summary: categories, questions per difficulty, skipped/updated.

### 3.3 Integrity enforcement

Application/service-level validation (and DB constraints where practical) on every write path used by the seed or any future admin tool.

## 4. Business rules

| ID | Rule |
|---|---|
| BR-SEED-01 | Every question has exactly four answers (BR-X-05). |
| BR-SEED-02 | Exactly one answer per question is correct. |
| BR-SEED-03 | `display_order` of answers is 1–4 and unique per question. |
| BR-SEED-04 | `difficulty` is one of `EASY`, `MEDIUM`, `HARD`. |
| BR-SEED-05 | Question text and answer text are non-empty; explanation optional (OQ-08). |
| BR-SEED-06 | Answer texts within a question are distinct (case-insensitive) — proposal. |
| BR-SEED-07 | Every question belongs to an existing category; the category tree has no cycles. |
| BR-SEED-08 | Seeding is idempotent: running twice yields the same data, no duplicates. |
| BR-SEED-09 | Questions are never hard-deleted by seed; removed seed entries are deactivated (`is_active = false`) — proposal, protects stored quiz sessions. |
| BR-SEED-10 | Seed uses fixed UUIDs or natural keys so references stay stable between runs. |

## 5. Functional requirements

| ID | Requirement |
|---|---|
| FR-SEED-01 | Provide a documented command to run migrations and a command to seed. |
| FR-SEED-02 | Reject invalid questions with an error naming the offending entry and rule. |
| FR-SEED-03 | Provide a small curated development/test dataset covering all three difficulties and at least one parent/child category pair. |
| FR-SEED-04 | Seeding a populated database updates existing seeded rows and does not touch non-seed data. |
| FR-SEED-05 | Foreign-key constraints prevent deleting questions/answers referenced by responses. |
| FR-SEED-06 | Unique constraints: `quiz_responses(quiz_session_id, question_id)`; `quiz_session_questions(quiz_session_id, question_id)`. |
| FR-SEED-07 | Data persists across container restarts (named Docker volume, HLD §8). |

## 6. Data requirements

See HLD §5.1–5.6 and FN-03 §6. Recommended indexes: `questions(category_id, difficulty, is_active)`, `answers(question_id)`, `quiz_sessions(status, started_at)`.
Note (technical consideration): "exactly four answers / one correct" cannot be expressed by a single column constraint; a partial unique index on `answers(question_id) WHERE is_correct` enforces ≤ 1 correct, while "exactly" needs transactional validation.

## 7. Error behaviour

| Condition | Behaviour |
|---|---|
| Invalid entry | Seed aborts, non-zero exit code, no partial import. |
| DB unreachable | Non-zero exit, message states connection failure. |
| Re-run | Exit 0, summary shows 0 created / N unchanged. |

## 8. Acceptance criteria

| ID | Given / When / Then |
|---|---|
| AC-SEED-01 | Fresh DB + migrations + seed → categories and questions exist; counts match the seed files. |
| AC-SEED-02 | Seed run twice → row counts identical. |
| AC-SEED-03 | A seed entry with 3 answers → seed fails, nothing imported. |
| AC-SEED-04 | A seed entry with 2 correct answers → rejected. |
| AC-SEED-05 | Attempt to insert a second response for the same quiz/question at DB level → unique violation. |
| AC-SEED-06 | Delete of an answer referenced by a response → blocked by FK. |
| AC-SEED-07 | `docker compose down` + `up` → data still present; `down -v` → data removed (documented). |

## 9. Edge cases

Large future imports (bulk import is a future enhancement); changing a seeded question after quizzes referenced it (content change is visible in old quizzes — see FN-04 FR-GET-05); category rename.

## 10. Open questions

How initial questions are authored and reviewed (roadmap Phase 0); seed file format; whether seed content may change correctness of an answer once used in completed quizzes (recommendation: forbid, create a new question instead).
