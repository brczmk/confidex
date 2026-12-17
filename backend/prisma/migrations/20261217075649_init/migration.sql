-- CreateEnum
CREATE TYPE "Difficulty" AS ENUM ('EASY', 'MEDIUM', 'HARD');

-- CreateEnum
CREATE TYPE "QuizStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED');

-- CreateTable
CREATE TABLE "categories" (
    "id" UUID NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "parent_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "question_text" TEXT NOT NULL,
    "difficulty" "Difficulty" NOT NULL,
    "explanation" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answers" (
    "id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "answer_text" TEXT NOT NULL,
    "is_correct" BOOLEAN NOT NULL DEFAULT false,
    "display_order" INTEGER NOT NULL,

    CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_sessions" (
    "id" UUID NOT NULL,
    "status" "QuizStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "category_id" UUID NOT NULL,
    "difficulties" "Difficulty"[],
    "question_count" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMPTZ(3),
    "correct_answers" INTEGER,
    "score_percentage" DECIMAL(5,2),

    CONSTRAINT "quiz_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quiz_session_questions" (
    "quiz_session_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "display_order" INTEGER NOT NULL,

    CONSTRAINT "quiz_session_questions_pkey" PRIMARY KEY ("quiz_session_id","question_id")
);

-- CreateTable
CREATE TABLE "quiz_responses" (
    "id" UUID NOT NULL,
    "quiz_session_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "selected_answer_id" UUID NOT NULL,
    "is_correct" BOOLEAN NOT NULL,
    "answered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_responses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "categories_parent_id_idx" ON "categories"("parent_id");

-- CreateIndex
CREATE INDEX "questions_category_id_difficulty_is_active_idx" ON "questions"("category_id", "difficulty", "is_active");

-- CreateIndex
CREATE INDEX "answers_question_id_idx" ON "answers"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "answers_question_id_display_order_key" ON "answers"("question_id", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "answers_question_id_id_key" ON "answers"("question_id", "id");

-- CreateIndex
CREATE INDEX "quiz_sessions_status_started_at_idx" ON "quiz_sessions"("status", "started_at");

-- CreateIndex
CREATE INDEX "quiz_session_questions_question_id_idx" ON "quiz_session_questions"("question_id");

-- CreateIndex
CREATE UNIQUE INDEX "quiz_session_questions_quiz_session_id_display_order_key" ON "quiz_session_questions"("quiz_session_id", "display_order");

-- CreateIndex
CREATE INDEX "quiz_responses_selected_answer_id_idx" ON "quiz_responses"("selected_answer_id");

-- CreateIndex
CREATE UNIQUE INDEX "quiz_responses_quiz_session_id_question_id_key" ON "quiz_responses"("quiz_session_id", "question_id");

-- AddForeignKey
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_sessions" ADD CONSTRAINT "quiz_sessions_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_session_questions" ADD CONSTRAINT "quiz_session_questions_quiz_session_id_fkey" FOREIGN KEY ("quiz_session_id") REFERENCES "quiz_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_session_questions" ADD CONSTRAINT "quiz_session_questions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_responses" ADD CONSTRAINT "quiz_responses_quiz_session_id_fkey" FOREIGN KEY ("quiz_session_id") REFERENCES "quiz_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_responses" ADD CONSTRAINT "quiz_responses_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_responses" ADD CONSTRAINT "quiz_responses_quiz_session_id_question_id_fkey" FOREIGN KEY ("quiz_session_id", "question_id") REFERENCES "quiz_session_questions"("quiz_session_id", "question_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quiz_responses" ADD CONSTRAINT "quiz_responses_question_id_selected_answer_id_fkey" FOREIGN KEY ("question_id", "selected_answer_id") REFERENCES "answers"("question_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Constraints that Prisma cannot express in schema.prisma.

ALTER TABLE "categories" ADD CONSTRAINT "categories_not_own_parent" CHECK ("parent_id" IS NULL OR "parent_id" <> "id");
ALTER TABLE "categories" ADD CONSTRAINT "categories_name_not_blank" CHECK (btrim("name") <> '');
CREATE UNIQUE INDEX "categories_parent_id_name_key" ON "categories"("parent_id", "name") WHERE "parent_id" IS NOT NULL;
CREATE UNIQUE INDEX "categories_root_name_key" ON "categories"("name") WHERE "parent_id" IS NULL;

ALTER TABLE "questions" ADD CONSTRAINT "questions_text_not_blank" CHECK (btrim("question_text") <> '');

ALTER TABLE "answers" ADD CONSTRAINT "answers_text_not_blank" CHECK (btrim("answer_text") <> '');
ALTER TABLE "answers" ADD CONSTRAINT "answers_display_order_range" CHECK ("display_order" BETWEEN 1 AND 4);
CREATE UNIQUE INDEX "answers_one_correct_per_question_key" ON "answers"("question_id") WHERE "is_correct";

ALTER TABLE "quiz_sessions" ADD CONSTRAINT "quiz_sessions_question_count_positive" CHECK ("question_count" > 0);
ALTER TABLE "quiz_sessions" ADD CONSTRAINT "quiz_sessions_score_range" CHECK ("score_percentage" IS NULL OR "score_percentage" BETWEEN 0 AND 100);
ALTER TABLE "quiz_session_questions" ADD CONSTRAINT "quiz_session_questions_display_order_positive" CHECK ("display_order" > 0);

-- Exactly four answers with exactly one correct for every active question.
-- Checked at commit time so a question and its answers can be written in one transaction.
CREATE FUNCTION "check_question_answers"() RETURNS trigger AS $$
DECLARE
  qid uuid;
  total integer;
  correct integer;
BEGIN
  IF TG_TABLE_NAME = 'questions' THEN
    qid := NEW."id";
  ELSIF TG_OP = 'DELETE' THEN
    qid := OLD."question_id";
  ELSE
    qid := NEW."question_id";
  END IF;

  IF NOT EXISTS (SELECT 1 FROM "questions" WHERE "id" = qid AND "is_active") THEN
    RETURN NULL;
  END IF;

  SELECT count(*), count(*) FILTER (WHERE "is_correct") INTO total, correct
  FROM "answers" WHERE "question_id" = qid;

  IF total <> 4 OR correct <> 1 THEN
    RAISE EXCEPTION 'Question % must have exactly 4 answers and exactly 1 correct answer (found % answers, % correct)', qid, total, correct
      USING ERRCODE = '23514';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "questions_answers_check"
  AFTER INSERT OR UPDATE OF "is_active" ON "questions"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "check_question_answers"();

CREATE CONSTRAINT TRIGGER "answers_answers_check"
  AFTER INSERT OR UPDATE OR DELETE ON "answers"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION "check_question_answers"();
