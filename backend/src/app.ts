import cors from '@fastify/cors';
import Fastify from 'fastify';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import pg from 'pg';
import type { Config } from './config.js';
import { registerCatalogRoutes } from './catalog/routes.js';
import { registerErrorHandling } from './errors.js';
import { registerQuizRoutes } from './quiz/routes.js';

export function buildApp(config: Config) {
  const app = Fastify({
    logger: { level: config.LOG_LEVEL },
    genReqId: () => randomUUID(),
  });
  const prisma = new PrismaClient({ datasourceUrl: config.DATABASE_URL });
  registerErrorHandling(app);
  const pool = new pg.Pool({
    connectionString: config.DATABASE_URL,
    connectionTimeoutMillis: 2000,
  });
  pool.on('error', (err) => app.log.error({ err }, 'Idle database client error'));

  app.register(cors, { origin: config.FRONTEND_ORIGIN });

  app.get('/health', async (_request, reply) => {
    try {
      await pool.query('SELECT 1');
      return { status: 'ok', database: 'up' };
    } catch (err) {
      app.log.error({ err }, 'Database health check failed');
      return reply.code(503).send({ status: 'degraded', database: 'down' });
    }
  });

  registerCatalogRoutes(app, prisma);
  registerQuizRoutes(app, prisma);

  app.addHook('onClose', async () => {
    await prisma.$disconnect();
    await pool.end();
  });

  return app;
}
