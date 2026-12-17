import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import { buildApp } from '../app.js';

// Requires a migrated database: DATABASE_URL=... npm run test:api
const skip = process.env.DATABASE_URL ? false : 'DATABASE_URL is not set';

describe('quiz API lifecycle', { skip }, () => {
  const prisma = new PrismaClient();
  const app = buildApp({
    DATABASE_URL: process.env.DATABASE_URL ?? '',
    BACKEND_PORT: 0,
    FRONTEND_ORIGIN: 'http://localhost:3000',
    LOG_LEVEL: 'silent',
  });
  const categoryId = randomUUID();
  const emptyCategoryId = randomUUID();
  const inactiveCategoryId = randomUUID();

  before(async () => {
    await prisma.category.createMany({
      data: [
        { id: categoryId, name: `quiz-test-${categoryId}` },
        { id: emptyCategoryId, name: `quiz-test-${emptyCategoryId}` },
        { id: inactiveCategoryId, name: `quiz-test-${inactiveCategoryId}`, isActive: false },
      ],
    });
    for (let i = 0; i < 5; i++) {
      await prisma.question.create({
        data: {
          categoryId,
          difficulty: i < 4 ? 'EASY' : 'HARD',
          text: `Q${i}`,
          explanation: i === 0 ? null : `Because ${i}`,
          answers: {
            create: [0, 1, 2, 3].map((n) => ({
              text: `A${n}`,
              isCorrect: n === 0,
              displayOrder: n + 1,
            })),
          },
        },
      });
    }
  });

  after(async () => {
    await prisma.quizSession.deleteMany({ where: { categoryId } });
    await prisma.$executeRaw`DELETE FROM questions WHERE category_id = ${categoryId}::uuid`;
    await prisma.category.deleteMany({
      where: { id: { in: [categoryId, emptyCategoryId, inactiveCategoryId] } },
    });
    await prisma.$disconnect();
    await app.close();
  });

  const create = (payload: unknown) => app.inject({ method: 'POST', url: '/api/quizzes', payload: payload as object });
  const forbidden = /isCorrect|is_correct|correctAnswerId|explanation/;

  test('creates a quiz without correctness data and keeps it stable', async () => {
    const res = await create({ categoryId, difficulty: ['EASY', 'EASY'], questionCount: 4 });
    assert.equal(res.statusCode, 201);
    const quiz = res.json();
    assert.equal(quiz.status, 'IN_PROGRESS');
    assert.equal(quiz.questions.length, 4);
    assert.equal(new Set(quiz.questions.map((q: { id: string }) => q.id)).size, 4);
    assert.ok(quiz.questions.every((q: { answers: unknown[] }) => q.answers.length === 4));
    assert.doesNotMatch(res.body, forbidden);

    const first = await app.inject({ method: 'GET', url: `/api/quizzes/${quiz.quizId}` });
    const second = await app.inject({ method: 'GET', url: `/api/quizzes/${quiz.quizId}` });
    assert.equal(first.headers['cache-control'], 'no-store');
    assert.deepEqual(first.json(), second.json());
    assert.deepEqual(
      first.json().questions.map((q: { id: string }) => q.id),
      quiz.questions.map((q: { id: string }) => q.id),
    );
    assert.equal(first.json().currentIndex, 0);
    assert.doesNotMatch(first.body, /isCorrect|is_correct|correctAnswerId|"correct"|explanation/);
  });

  test('rejects invalid input and unavailable configurations', async () => {
    for (const body of [{ questionCount: 0 }, { questionCount: 51 }, { questionCount: 'ten' }, { difficulty: ['X'] }, { extra: 1 }]) {
      const res = await create(body);
      assert.equal(res.statusCode, 400);
      assert.equal(res.json().error.code, 'VALIDATION_ERROR');
    }
    assert.equal((await create({ categoryId: randomUUID() })).statusCode, 404);
    assert.equal((await create({ categoryId: inactiveCategoryId })).statusCode, 404);

    const before = await prisma.quizSession.count();
    const res = await create({ categoryId, questionCount: 6 });
    assert.equal(res.statusCode, 422);
    assert.equal(res.json().error.code, 'INSUFFICIENT_QUESTIONS');
    assert.equal(res.json().error.details.availableCount, 5);
    assert.equal((await create({ categoryId: emptyCategoryId, questionCount: 1 })).statusCode, 422);
    assert.equal(await prisma.quizSession.count(), before);
    assert.equal((await create({ categoryId, questionCount: 5 })).statusCode, 201);
  });

  test('full lifecycle: answers, duplicates, completion and results', async () => {
    const { quizId, questions } = (await create({ categoryId, questionCount: 3 })).json();
    const submit = (id: string, payload: object) =>
      app.inject({ method: 'POST', url: `/api/quizzes/${id}/answers`, payload });
    const correctOf = async (qid: string) =>
      (await prisma.answer.findFirstOrThrow({ where: { questionId: qid, isCorrect: true } })).id;
    const wrongOf = async (qid: string) =>
      (await prisma.answer.findFirstOrThrow({ where: { questionId: qid, isCorrect: false } })).id;

    // results and completion are not available too early
    assert.equal((await app.inject({ method: 'GET', url: `/api/quizzes/${quizId}/results` })).json().error.code, 'QUIZ_NOT_COMPLETED');
    const early = await app.inject({ method: 'POST', url: `/api/quizzes/${quizId}/complete` });
    assert.equal(early.statusCode, 409);
    assert.equal(early.json().error.code, 'QUIZ_INCOMPLETE');
    assert.equal(early.json().error.details.unanswered, 3);

    // invalid submissions
    const [q1, q2, q3] = questions as { id: string; answers: { id: string }[] }[];
    const outsider = await prisma.question.findFirstOrThrow({ where: { categoryId, id: { notIn: questions.map((q: { id: string }) => q.id) } } });
    assert.equal((await submit(quizId, { questionId: outsider.id, answerId: await correctOf(outsider.id) })).json().error.code, 'QUESTION_NOT_IN_QUIZ');
    assert.equal((await submit(quizId, { questionId: q1!.id, answerId: await correctOf(q2!.id) })).json().error.code, 'ANSWER_NOT_FOR_QUESTION');
    assert.equal((await submit(quizId, { questionId: 'nope' })).statusCode, 400);
    assert.equal((await submit(randomUUID(), { questionId: q1!.id, answerId: q1!.answers[0]!.id })).statusCode, 404);

    // out-of-order answer: allowed, correct; q1 wrong, q3 correct
    const ok = await submit(quizId, { questionId: q2!.id, answerId: await correctOf(q2!.id) });
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.json().correct, true);
    assert.equal(ok.json().correctAnswerId, await correctOf(q2!.id));
    assert.equal(ok.json().answeredCount, 1);

    const wrongId = await wrongOf(q1!.id);
    const bad = await submit(quizId, { questionId: q1!.id, answerId: wrongId });
    assert.equal(bad.json().correct, false);

    // duplicate, even concurrent, keeps the original response
    const dup = await Promise.all([
      submit(quizId, { questionId: q3!.id, answerId: await correctOf(q3!.id) }),
      submit(quizId, { questionId: q3!.id, answerId: await correctOf(q3!.id) }),
    ]);
    assert.deepEqual(dup.map((r) => r.statusCode).sort(), [200, 409]);
    const again = await submit(quizId, { questionId: q1!.id, answerId: await correctOf(q1!.id) });
    assert.equal(again.statusCode, 409);
    assert.equal(again.json().error.code, 'ALREADY_ANSWERED');
    assert.doesNotMatch(again.body, new RegExp(await correctOf(q1!.id)));
    assert.equal(await prisma.quizResponse.count({ where: { quizSessionId: quizId } }), 3);

    const state = (await app.inject({ method: 'GET', url: `/api/quizzes/${quizId}` })).json();
    assert.equal(state.answeredCount, 3);
    assert.equal(state.currentIndex, null);
    assert.equal(state.status, 'IN_PROGRESS');

    // completion is idempotent and concurrency-safe
    const [c1, c2] = await Promise.all([
      app.inject({ method: 'POST', url: `/api/quizzes/${quizId}/complete` }),
      app.inject({ method: 'POST', url: `/api/quizzes/${quizId}/complete` }),
    ]);
    assert.equal(c1.statusCode, 200);
    assert.deepEqual(c1.json(), c2.json());
    assert.equal(c1.json().correctAnswers, 2);
    assert.equal(c1.json().incorrectAnswers, 1);
    assert.equal(c1.json().scorePercentage, 67);
    const c3 = await app.inject({ method: 'POST', url: `/api/quizzes/${quizId}/complete` });
    assert.deepEqual(c3.json(), c1.json());

    const late = await submit(quizId, { questionId: q1!.id, answerId: wrongId });
    assert.equal(late.statusCode, 409);
    assert.equal(late.json().error.code, 'QUIZ_COMPLETED');

    const results = await app.inject({ method: 'GET', url: `/api/quizzes/${quizId}/results` });
    assert.equal(results.statusCode, 200);
    const body = results.json();
    assert.equal(body.scorePercentage, 67);
    assert.equal(body.configuration.questionCount, 3);
    assert.equal(body.incorrectQuestions.length, 1);
    assert.equal(body.incorrectQuestions[0].questionId, q1!.id);
    assert.equal(body.incorrectQuestions[0].correctAnswer, 'A0');
    assert.deepEqual(results.json(), body);
  });

  test('malformed or unknown ids and routes use the error envelope', async () => {
    const bad = await app.inject({ method: 'GET', url: '/api/quizzes/abc' });
    assert.equal(bad.statusCode, 400);
    assert.ok(bad.json().error.requestId);
    assert.equal((await app.inject({ method: 'GET', url: `/api/quizzes/${randomUUID()}` })).statusCode, 404);
    assert.equal((await app.inject({ method: 'GET', url: `/api/quizzes/${randomUUID()}/results` })).statusCode, 404);
    assert.equal((await app.inject({ method: 'POST', url: `/api/quizzes/${randomUUID()}/complete` })).statusCode, 404);
    assert.equal((await app.inject({ method: 'GET', url: '/api/nope' })).json().error.code, 'NOT_FOUND');
  });

  test('quiz without category draws from all active categories', async () => {
    const res = await create({ difficulty: ['HARD'], questionCount: 1 });
    assert.equal(res.statusCode, 201);
    const quiz = await prisma.quizSession.findUniqueOrThrow({ where: { id: res.json().quizId } });
    assert.equal(quiz.categoryId, null);
    await prisma.quizSession.delete({ where: { id: quiz.id } });
  });
});
