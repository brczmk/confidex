import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
import { PrismaClient, type Difficulty } from '@prisma/client';
import { buildApp } from '../app.js';
import { countQuerySchema } from './routes.js';

describe('count query schema', () => {
  test('accepts repeated and comma-separated difficulties, de-duplicated', () => {
    assert.deepEqual(countQuerySchema.parse({ difficulty: ['EASY', 'HARD,EASY'] }).difficulty, [
      'EASY',
      'HARD',
    ]);
    assert.deepEqual(countQuerySchema.parse({}).difficulty, []);
  });

  test('rejects unknown difficulty and malformed category id', () => {
    assert.equal(countQuerySchema.safeParse({ difficulty: 'EXPERT' }).success, false);
    assert.equal(countQuerySchema.safeParse({ difficulty: '' }).success, false);
    assert.equal(countQuerySchema.safeParse({ categoryId: 'abc' }).success, false);
  });
});

// Requires a migrated database: DATABASE_URL=... npm run test:api
const skip = process.env.DATABASE_URL ? false : 'DATABASE_URL is not set';

describe('catalog API', { skip }, () => {
  const prisma = new PrismaClient();
  const app = buildApp({
    DATABASE_URL: process.env.DATABASE_URL ?? '',
    BACKEND_PORT: 0,
    FRONTEND_ORIGIN: 'http://localhost:3000',
    LOG_LEVEL: 'silent',
  });
  const [parent, child, empty, inactive, orphanParent, orphan] = Array.from({ length: 6 }, randomUUID) as [
    string, string, string, string, string, string,
  ];
  const ids = [parent, child, empty, inactive, orphanParent, orphan];

  const addQuestion = (categoryId: string, difficulty: Difficulty, isActive = true) =>
    prisma.question.create({
      data: {
        categoryId,
        difficulty,
        isActive,
        text: `Q-${randomUUID()}`,
        answers: {
          create: [1, 2, 3, 4].map((n) => ({ text: `A${n}`, isCorrect: n === 1, displayOrder: n })),
        },
      },
    });

  before(async () => {
    await prisma.category.createMany({
      data: [
        { id: parent, name: `cat-test-a-${parent}` },
        { id: child, name: `cat-test-b-${child}`, parentId: parent },
        { id: empty, name: `cat-test-c-${empty}` },
        { id: inactive, name: `cat-test-d-${inactive}`, isActive: false },
        { id: orphanParent, name: `cat-test-e-${orphanParent}`, isActive: false },
      ],
    });
    await prisma.category.create({
      data: { id: orphan, name: `cat-test-f-${orphan}`, parentId: orphanParent },
    });
    await addQuestion(parent, 'EASY');
    await addQuestion(child, 'EASY');
    await addQuestion(child, 'HARD');
    await addQuestion(child, 'MEDIUM', false);
    await addQuestion(inactive, 'EASY');
    await addQuestion(orphan, 'EASY');
  });

  after(async () => {
    await prisma.$executeRaw`DELETE FROM questions WHERE category_id = ANY(${ids}::uuid[])`;
    await prisma.category.deleteMany({ where: { id: { in: [orphan, child] } } });
    await prisma.category.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
    await app.close();
  });

  const get = (url: string) => app.inject({ method: 'GET', url });

  test('lists active categories with hierarchy; hides inactive and orphaned ones', async () => {
    const res = await get('/api/categories');
    assert.equal(res.statusCode, 200);
    const items: { id: string; questionCount: number; children: { id: string; questionCount: number }[] }[] =
      res.json().items;
    const p = items.find((c) => c.id === parent);
    assert.equal(p?.questionCount, 3);
    assert.deepEqual(p?.children.map((c) => [c.id, c.questionCount]), [[child, 2]]);
    assert.equal(items.find((c) => c.id === empty)?.questionCount, 0);
    for (const hidden of [inactive, orphanParent, orphan]) {
      assert.ok(!res.body.includes(hidden), `${hidden} must not be listed`);
    }
    assert.doesNotMatch(res.body, /isCorrect|text|explanation/);
  });

  test('returns category details and 404/400 for inactive, unknown and malformed ids', async () => {
    const ok = await get(`/api/categories/${child}`);
    assert.equal(ok.statusCode, 200);
    assert.equal(ok.json().parentId, parent);
    assert.ok(ok.json().createdAt);
    for (const id of [inactive, orphan, randomUUID()]) {
      const res = await get(`/api/categories/${id}`);
      assert.equal(res.statusCode, 404);
      assert.equal(res.json().error.code, 'NOT_FOUND');
    }
    const bad = await get('/api/categories/abc');
    assert.equal(bad.statusCode, 400);
    assert.equal(bad.json().error.code, 'VALIDATION_ERROR');
  });

  test('stats aggregate descendants, exclude inactive questions and zero-fill', async () => {
    assert.deepEqual((await get(`/api/categories/${parent}/stats`)).json(), {
      categoryId: parent,
      total: 3,
      byDifficulty: { EASY: 2, MEDIUM: 0, HARD: 1 },
    });
    assert.deepEqual((await get(`/api/categories/${empty}/stats`)).json().byDifficulty, {
      EASY: 0,
      MEDIUM: 0,
      HARD: 0,
    });
    assert.equal((await get(`/api/categories/${inactive}/stats`)).statusCode, 404);
    assert.equal((await get('/api/categories/abc/stats')).statusCode, 400);
  });

  test('counts questions with category and difficulty filters', async () => {
    const count = async (qs: string) => (await get(`/api/questions/count${qs}`)).json().count;
    assert.equal(await count(`?categoryId=${parent}`), 3);
    assert.equal(await count(`?categoryId=${parent}&difficulty=EASY&difficulty=HARD`), 3);
    assert.equal(await count(`?categoryId=${parent}&difficulty=EASY,HARD`), 3);
    assert.equal(await count(`?categoryId=${parent}&difficulty=HARD`), 1);
    assert.equal(await count(`?categoryId=${parent}&difficulty=MEDIUM`), 0);
    assert.equal(await count(`?categoryId=${inactive}`), 0);
    assert.equal(await count(`?categoryId=${randomUUID()}`), 0);
    assert.ok((await count('')) >= 3);
    assert.equal((await get('/api/questions/count?difficulty=EXPERT')).statusCode, 400);
    assert.equal((await get('/api/questions/count?categoryId=abc')).statusCode, 400);
  });

  test('serves the OpenAPI document', async () => {
    const res = await get('/openapi.json');
    assert.equal(res.statusCode, 200);
    assert.ok(res.json().paths['/api/questions/count']);
  });
});
