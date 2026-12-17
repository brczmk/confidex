import type { FastifyInstance } from 'fastify';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { openApiDocument, swaggerUiHtml } from './openapi.js';
import { countQuestions, getCategory, getCategoryStats, listCategories } from './service.js';

const idParams = z.object({ id: z.string().uuid() });

/** `difficulty` may be repeated or comma-separated; values are de-duplicated. */
export const countQuerySchema = z.object({
  categoryId: z.string().uuid().optional(),
  difficulty: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : [v]).flatMap((s) => s.split(','))))
    .pipe(z.array(z.enum(['EASY', 'MEDIUM', 'HARD'])))
    .transform((d) => [...new Set(d)]),
});

export function registerCatalogRoutes(app: FastifyInstance, prisma: PrismaClient) {
  app.get('/api/categories', async () => listCategories(prisma));

  app.get('/api/categories/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return getCategory(prisma, id);
  });

  app.get('/api/categories/:id/stats', async (request) => {
    const { id } = idParams.parse(request.params);
    return getCategoryStats(prisma, id);
  });

  app.get('/api/questions/count', async (request) =>
    countQuestions(prisma, countQuerySchema.parse(request.query)),
  );

  app.get('/openapi.json', async () => openApiDocument);
  app.get('/docs', async (_request, reply) => reply.type('text/html').send(swaggerUiHtml));
}
