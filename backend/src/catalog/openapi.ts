const uuid = { type: 'string', format: 'uuid' } as const;
const difficulty = { type: 'string', enum: ['EASY', 'MEDIUM', 'HARD'] } as const;

const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
});

const json = (schema: object, description = 'OK') => ({
  description,
  content: { 'application/json': { schema } },
});

const idParam = { name: 'id', in: 'path', required: true, schema: uuid } as const;

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Confidex API',
    version: '0.3.0',
    description: 'Category catalogue and question availability. Public, read-only, no authentication.',
  },
  paths: {
    '/health': {
      get: {
        summary: 'Service and database health',
        responses: {
          '200': json({
            type: 'object',
            properties: { status: { type: 'string' }, database: { type: 'string' } },
          }),
          '503': { description: 'Database unreachable' },
        },
      },
    },
    '/api/categories': {
      get: {
        summary: 'List active categories with hierarchy and question counts',
        responses: {
          '200': json({
            type: 'object',
            required: ['items'],
            properties: {
              items: { type: 'array', items: { $ref: '#/components/schemas/Category' } },
            },
          }),
        },
      },
    },
    '/api/categories/{id}': {
      get: {
        summary: 'Get one active category',
        parameters: [idParam],
        responses: {
          '200': json({ $ref: '#/components/schemas/CategoryDetail' }),
          '400': errorResponse('Malformed id'),
          '404': errorResponse('Category not found or inactive'),
        },
      },
    },
    '/api/categories/{id}/stats': {
      get: {
        summary: 'Eligible question counts per difficulty, descendants included',
        parameters: [idParam],
        responses: {
          '200': json({ $ref: '#/components/schemas/CategoryStats' }),
          '400': errorResponse('Malformed id'),
          '404': errorResponse('Category not found or inactive'),
        },
      },
    },
    '/api/questions/count': {
      get: {
        summary: 'Count eligible questions matching optional filters',
        parameters: [
          { name: 'categoryId', in: 'query', required: false, schema: uuid },
          {
            name: 'difficulty',
            in: 'query',
            required: false,
            style: 'form',
            explode: true,
            description: 'Repeatable or comma-separated; values are OR-combined.',
            schema: { type: 'array', items: difficulty },
          },
        ],
        responses: {
          '200': json({
            type: 'object',
            required: ['count'],
            properties: { count: { type: 'integer', minimum: 0 } },
          }),
          '400': errorResponse('Invalid categoryId or difficulty'),
        },
      },
    },
  },
  components: {
    schemas: {
      Category: {
        type: 'object',
        required: ['id', 'name', 'description', 'parentId', 'questionCount', 'children'],
        properties: {
          id: uuid,
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          parentId: { ...uuid, nullable: true },
          questionCount: { type: 'integer', minimum: 0 },
          children: { type: 'array', items: { $ref: '#/components/schemas/Category' } },
        },
      },
      CategoryDetail: {
        allOf: [
          { $ref: '#/components/schemas/Category' },
          {
            type: 'object',
            required: ['createdAt'],
            properties: { createdAt: { type: 'string', format: 'date-time' } },
          },
        ],
      },
      CategoryStats: {
        type: 'object',
        required: ['categoryId', 'total', 'byDifficulty'],
        properties: {
          categoryId: uuid,
          total: { type: 'integer', minimum: 0 },
          byDifficulty: {
            type: 'object',
            required: ['EASY', 'MEDIUM', 'HARD'],
            properties: {
              EASY: { type: 'integer', minimum: 0 },
              MEDIUM: { type: 'integer', minimum: 0 },
              HARD: { type: 'integer', minimum: 0 },
            },
          },
        },
      },
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message', 'requestId'],
            properties: {
              code: { type: 'string', enum: ['VALIDATION_ERROR', 'NOT_FOUND', 'INTERNAL_ERROR'] },
              message: { type: 'string' },
              requestId: { type: 'string' },
              details: { type: 'object' },
            },
          },
        },
      },
    },
  },
} as const;

export const swaggerUiHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Confidex API docs</title>
    <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  </head>
  <body>
    <div id="ui"></div>
    <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
    <script>SwaggerUIBundle({ url: '/openapi.json', dom_id: '#ui' });</script>
  </body>
</html>`;
