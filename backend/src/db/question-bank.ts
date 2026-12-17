import { z } from 'zod';

const uuid = z.string().uuid();
const nonBlank = z.string().refine((s) => s.trim().length > 0, { message: 'must not be blank' });

const answerSchema = z.object({
  text: nonBlank,
  isCorrect: z.boolean(),
});

const questionSchema = z.object({
  id: uuid,
  categoryId: uuid,
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
  text: nonBlank,
  explanation: z.string().nullish(),
  answers: z.array(answerSchema),
});

const categorySchema = z.object({
  id: uuid,
  name: nonBlank,
  description: z.string().nullish(),
  parentId: uuid.nullish(),
});

export const seedFileSchema = z.object({
  categories: z.array(categorySchema).default([]),
  questions: z.array(questionSchema).default([]),
});

export type SeedCategory = z.infer<typeof categorySchema>;
export type SeedQuestion = z.infer<typeof questionSchema>;
export type SeedFile = z.infer<typeof seedFileSchema>;

export interface QuestionBank {
  categories: SeedCategory[];
  questions: SeedQuestion[];
}

export const ANSWERS_PER_QUESTION = 4;

/** Rules for a single question's answers (BR-SEED-01, -02, -06). */
export function validateAnswers(answers: { text: string; isCorrect: boolean }[]): string[] {
  const errors: string[] = [];
  if (answers.length !== ANSWERS_PER_QUESTION) {
    errors.push(`must have exactly ${ANSWERS_PER_QUESTION} answers (found ${answers.length})`);
  }
  const correct = answers.filter((a) => a.isCorrect).length;
  if (correct !== 1) {
    errors.push(`must have exactly 1 correct answer (found ${correct})`);
  }
  const seen = new Set<string>();
  for (const a of answers) {
    const key = a.text.trim().toLowerCase();
    if (seen.has(key)) errors.push(`duplicate answer text "${a.text}"`);
    seen.add(key);
  }
  return errors;
}

/**
 * Validates a merged question bank. Returns a list of human-readable problems;
 * an empty list means the bank is valid.
 */
export function validateQuestionBank(bank: QuestionBank): string[] {
  const errors: string[] = [];
  const categories = new Map<string, SeedCategory>();

  for (const c of bank.categories) {
    if (categories.has(c.id)) errors.push(`category ${c.id}: duplicate id`);
    categories.set(c.id, c);
  }

  const siblingNames = new Set<string>();
  for (const c of bank.categories) {
    const label = `category "${c.name}" (${c.id})`;
    if (c.parentId && !categories.has(c.parentId)) {
      errors.push(`${label}: parent ${c.parentId} does not exist`);
    }
    const key = `${c.parentId ?? ''}|${c.name.trim().toLowerCase()}`;
    if (siblingNames.has(key)) errors.push(`${label}: duplicate name under the same parent`);
    siblingNames.add(key);

    const path = new Set([c.id]);
    for (let p = c.parentId; p; p = categories.get(p)?.parentId) {
      if (path.has(p)) {
        errors.push(`${label}: category tree contains a cycle`);
        break;
      }
      path.add(p);
    }
  }

  const questionIds = new Set<string>();
  const textPerCategory = new Set<string>();
  for (const q of bank.questions) {
    const label = `question ${q.id} ("${q.text.slice(0, 50)}")`;
    if (questionIds.has(q.id)) errors.push(`${label}: duplicate id`);
    questionIds.add(q.id);
    if (!categories.has(q.categoryId)) {
      errors.push(`${label}: category ${q.categoryId} does not exist`);
    }
    const key = `${q.categoryId}|${q.text.trim().toLowerCase()}`;
    if (textPerCategory.has(key)) errors.push(`${label}: duplicate question text in category`);
    textPerCategory.add(key);
    for (const e of validateAnswers(q.answers)) errors.push(`${label}: ${e}`);
  }

  return errors;
}
