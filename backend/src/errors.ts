import type { FastifyError, FastifyInstance } from 'fastify';
import { ZodError } from 'zod';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'QUIZ_COMPLETED'
  | 'ALREADY_ANSWERED'
  | 'QUIZ_INCOMPLETE'
  | 'QUIZ_NOT_COMPLETED'
  | 'INSUFFICIENT_QUESTIONS'
  | 'QUESTION_NOT_IN_QUIZ'
  | 'ANSWER_NOT_FOR_QUESTION'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export const notFound = (message = 'Resource not found.') =>
  new AppError(404, 'NOT_FOUND', message);

/** Registers the project-wide error envelope for errors and unknown routes. */
export function registerErrorHandling(app: FastifyInstance) {
  app.setNotFoundHandler((request, reply) =>
    reply.code(404).send({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found.',
        requestId: request.id,
      },
    }),
  );

  app.setErrorHandler((err: FastifyError | AppError | ZodError, request, reply) => {
    let status = 500;
    let code: ErrorCode = 'INTERNAL_ERROR';
    let message = 'An unexpected error occurred.';
    let details: Record<string, unknown> | undefined;

    if (err instanceof AppError) {
      ({ statusCode: status, code, message, details } = err);
    } else if (err instanceof ZodError) {
      status = 400;
      code = 'VALIDATION_ERROR';
      message = 'Request validation failed.';
      details = {
        fields: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      };
    } else if ('statusCode' in err && err.statusCode && err.statusCode < 500) {
      // Framework-level client errors (malformed JSON, oversized body, ...).
      status = err.statusCode;
      code = 'VALIDATION_ERROR';
      message = 'Malformed request.';
    }

    if (status >= 500) request.log.error({ err }, 'Unhandled error');

    return reply.code(status).send({
      error: { code, message, ...(details && { details }), requestId: request.id },
    });
  });
}
