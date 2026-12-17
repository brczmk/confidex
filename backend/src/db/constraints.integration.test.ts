import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { seedDatabase } from './seed.js';
import { loadQuestionBank } from './seed-files.js';

// Requires a migrated database: DATABASE_URL=... npm run test:db
const skip = process.env.DATABASE_URL ? false : 'DATABASE_URL is not set';

describe('database constraints', { skip }, () => {
  const prisma = new PrismaClient();
  const categoryId = randomUUID();

  before(async () => {
    await prisma.category.create({ data: { id: categoryId, name: `test-${categoryId}` } });
  });

  after(async () => {
    await prisma.quizSession.deleteMany({ where: { categoryId } });
    await prisma.$executeRaw`DELETE FROM questions WHERE category_id = ${categoryId}::uuid`;
    await prisma.category.delete({ where: { id: categoryId } });
    await prisma.$disconnect();
  });

  const answers = (correct = [true, false, false, false]) =>
    correct.map((isCorrect, i) => ({ text: `A${i}`, isCorrect, displayOrder: i + 1 }));

  const createQuestion = (a = answers()) =>
    prisma.question.create({
      data: { categoryId, difficulty: 'EASY', text: `Q ${randomUUID()}`, answers: { create: a } },
      include: { answers: true },
    });

  test('rejects questions without exactly four answers', async () => {
    await assert.rejects(createQuestion(answers().slice(0, 3)), /exactly 4 answers/);
    await assert.rejects(
      createQuestion([...answers(), { text: 'A5', isCorrect: false, displayOrder: 5 }]),
    );
  });

  test('rejects questions without exactly one correct answer', async () => {
    await assert.rejects(
      createQuestion(answers([false, false, false, false])),
      /exactly 1 correct/,
    );
    await assert.rejects(createQuestion(answers([true, true, false, false])));
  });

  test('rejects duplicate display order', async () => {
    const a = answers();
    a[1]!.displayOrder = 1;
    await assert.rejects(createQuestion(a));
  });

  test('prevents a category from being its own parent', async () => {
    await assert.rejects(
      prisma.category.update({ where: { id: categoryId }, data: { parentId: categoryId } }),
    );
  });

  describe('quiz sessions', () => {
    test('enforces membership, answer ownership, uniqueness and delete protection', async () => {
      const q1 = await createQuestion();
      const q2 = await createQuestion();
      const outsider = await createQuestion();
      const session = await prisma.quizSession.create({
        data: { categoryId, questionCount: 2, difficulties: ['EASY'] },
      });
      await prisma.quizSessionQuestion.createMany({
        data: [
          { quizSessionId: session.id, questionId: q1.id, displayOrder: 1 },
          { quizSessionId: session.id, questionId: q2.id, displayOrder: 2 },
        ],
      });

      // duplicate question / display order in a session
      await assert.rejects(
        prisma.quizSessionQuestion.create({
          data: { quizSessionId: session.id, questionId: q1.id, displayOrder: 3 },
        }),
      );
      await assert.rejects(
        prisma.quizSessionQuestion.create({
          data: { quizSessionId: session.id, questionId: outsider.id, displayOrder: 2 },
        }),
      );

      const [a1, a2] = [q1.answers[0]!, q2.answers[0]!];
      // answer from another question
      await assert.rejects(
        prisma.quizResponse.create({
          data: {
            quizSessionId: session.id,
            questionId: q1.id,
            selectedAnswerId: a2.id,
            isCorrect: true,
          },
        }),
      );
      // question not part of the session
      await assert.rejects(
        prisma.quizResponse.create({
          data: {
            quizSessionId: session.id,
            questionId: outsider.id,
            selectedAnswerId: outsider.answers[0]!.id,
            isCorrect: true,
          },
        }),
      );

      const data = {
        quizSessionId: session.id,
        questionId: q1.id,
        selectedAnswerId: a1.id,
        isCorrect: true,
      };
      await prisma.quizResponse.create({ data });
      await assert.rejects(prisma.quizResponse.create({ data }), /Unique constraint/);

      // referenced answers/questions cannot be deleted
      await assert.rejects(prisma.answer.delete({ where: { id: a1.id } }));
      await assert.rejects(prisma.question.delete({ where: { id: q1.id } }));
    });
  });

  test('seed is idempotent and replaces nothing on a second run', async () => {
    const bank = loadQuestionBank();
    const first = await seedDatabase(prisma, bank);
    const second = await seedDatabase(prisma, bank);
    assert.equal(second.categories.created + second.categories.updated, 0);
    assert.equal(second.questions.created + second.questions.updated, 0);
    assert.equal(
      second.questions.unchanged,
      first.questions.created + first.questions.updated + first.questions.unchanged,
    );
    const count = await prisma.question.count({
      where: { id: { in: bank.questions.map((q) => q.id) } },
    });
    assert.equal(count, bank.questions.length);
  });

  test('seed is all-or-nothing when the database rejects an entry', async () => {
    const bank = loadQuestionBank();
    const badId = randomUUID();
    const broken = {
      ...bank,
      questions: [
        ...bank.questions,
        {
          id: badId,
          categoryId,
          difficulty: 'EASY' as const,
          text: 'bad',
          answers: [{ text: 'x', isCorrect: true }],
        },
      ],
    };
    await assert.rejects(seedDatabase(prisma, broken));
    assert.equal(await prisma.question.count({ where: { id: badId } }), 0);
  });
});
