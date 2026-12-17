import { PrismaClient, type Prisma } from '@prisma/client';
import type { QuestionBank, SeedCategory, SeedQuestion } from './question-bank.js';

export interface SeedSummary {
  categories: { created: number; updated: number; unchanged: number };
  questions: { created: number; updated: number; unchanged: number };
  questionsByDifficulty: Record<string, number>;
}

const sameText = (a: string | null | undefined, b: string | null | undefined) =>
  (a ?? null) === (b ?? null);

function depth(c: SeedCategory, byId: Map<string, SeedCategory>): number {
  let d = 0;
  for (let p = c.parentId; p; p = byId.get(p)?.parentId) d++;
  return d;
}

async function seedCategories(tx: Prisma.TransactionClient, bank: QuestionBank, s: SeedSummary) {
  const byId = new Map(bank.categories.map((c) => [c.id, c]));
  const existing = new Map(
    (await tx.category.findMany({ where: { id: { in: [...byId.keys()] } } })).map((c) => [c.id, c]),
  );
  // Parents first so the self-referencing foreign key is always satisfied.
  const ordered = [...bank.categories].sort((a, b) => depth(a, byId) - depth(b, byId));

  for (const c of ordered) {
    const data = { name: c.name, description: c.description ?? null, parentId: c.parentId ?? null };
    const current = existing.get(c.id);
    if (!current) {
      await tx.category.create({ data: { id: c.id, ...data } });
      s.categories.created++;
    } else if (
      current.name !== data.name ||
      !sameText(current.description, data.description) ||
      current.parentId !== data.parentId
    ) {
      await tx.category.update({ where: { id: c.id }, data });
      s.categories.updated++;
    } else {
      s.categories.unchanged++;
    }
  }
}

async function seedQuestion(tx: Prisma.TransactionClient, q: SeedQuestion, s: SeedSummary) {
  const data = {
    categoryId: q.categoryId,
    difficulty: q.difficulty,
    text: q.text,
    explanation: q.explanation ?? null,
    isActive: true,
  };
  const answers = q.answers.map((a, i) => ({
    text: a.text,
    isCorrect: a.isCorrect,
    displayOrder: i + 1,
  }));
  const current = await tx.question.findUnique({ where: { id: q.id }, include: { answers: true } });

  if (!current) {
    await tx.question.create({ data: { id: q.id, ...data, answers: { create: answers } } });
    s.questions.created++;
    return;
  }

  const byOrder = new Map(current.answers.map((a) => [a.displayOrder, a]));
  const changedAnswers = answers.filter((a) => {
    const c = byOrder.get(a.displayOrder);
    return !c || c.text !== a.text || c.isCorrect !== a.isCorrect;
  });
  const questionChanged =
    current.categoryId !== data.categoryId ||
    current.difficulty !== data.difficulty ||
    current.text !== data.text ||
    !sameText(current.explanation, data.explanation) ||
    !current.isActive;

  if (!questionChanged && changedAnswers.length === 0) {
    s.questions.unchanged++;
    return;
  }
  if (questionChanged) await tx.question.update({ where: { id: q.id }, data });
  if (changedAnswers.length > 0) {
    // Clear the flag first so moving the correct answer never violates the one-correct index.
    await tx.answer.updateMany({ where: { questionId: q.id }, data: { isCorrect: false } });
    for (const a of answers) {
      await tx.answer.upsert({
        where: { questionId_displayOrder: { questionId: q.id, displayOrder: a.displayOrder } },
        create: { questionId: q.id, ...a },
        update: { text: a.text, isCorrect: a.isCorrect },
      });
    }
  }
  s.questions.updated++;
}

/** Idempotent seed: validated up front, applied in a single transaction (all or nothing). */
export async function seedDatabase(prisma: PrismaClient, bank: QuestionBank): Promise<SeedSummary> {
  const summary: SeedSummary = {
    categories: { created: 0, updated: 0, unchanged: 0 },
    questions: { created: 0, updated: 0, unchanged: 0 },
    questionsByDifficulty: { EASY: 0, MEDIUM: 0, HARD: 0 },
  };

  await prisma.$transaction(
    async (tx) => {
      await seedCategories(tx, bank, summary);
      for (const q of bank.questions) {
        await seedQuestion(tx, q, summary);
        summary.questionsByDifficulty[q.difficulty]!++;
      }
    },
    { timeout: 60_000 },
  );
  return summary;
}
