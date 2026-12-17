-- A quiz created without a category draws from all active categories.
ALTER TABLE "quiz_sessions" ALTER COLUMN "category_id" DROP NOT NULL;
