import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import {
  completeQuiz,
  createQuiz,
  getQuiz,
  getResults,
  submitAnswer,
} from './service.js';

export const createQuizSchema = z
  .object({
    categoryId: z.string().uuid().optional(),
    difficulty: z
      .array(z.enum(['EASY', 'MEDIUM', 'HARD']))
      .optional()
      .transform((d) => [...new Set(d ?? [])]),
    questionCount: z.number().int().min(1).max(50).default(10),
  })
  .strict();

const idParams = z.object({ id: z.string().uuid() });
const answerBody = z.object({ questionId: z.string().uuid(), answerId: z.string().uuid() }).strict();

export function registerQuizRoutes(app: FastifyInstance, prisma: PrismaClient) {
  app.addHook('onSend', async (request, reply) => {
    if (request.url.startsWith('/api/quizzes')) reply.header('Cache-Control', 'no-store');
  });

  app.post('/api/quizzes', async (request, reply) => {
    const input = createQuizSchema.parse(request.body ?? {});
    return reply.code(201).send(await createQuiz(prisma, input));
  });

  app.get('/api/quizzes/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return getQuiz(prisma, id);
  });

  app.post('/api/quizzes/:id/answers', async (request) => {
    const { id } = idParams.parse(request.params);
    const body = answerBody.parse(request.body);
    return submitAnswer(prisma, id, body.questionId, body.answerId);
  });

  app.post('/api/quizzes/:id/complete', async (request) => {
    const { id } = idParams.parse(request.params);
    return completeQuiz(prisma, id);
  });

  app.get('/api/quizzes/:id/results', async (request) => {
    const { id } = idParams.parse(request.params);
    return getResults(prisma, id);
  });
}
