const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export const DIFFICULTIES: Difficulty[] = ['EASY', 'MEDIUM', 'HARD'];

export interface Category {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  questionCount: number;
  children: Category[];
}

export interface QuizConfig {
  categoryId: string | null;
  difficulty: Difficulty[];
  questionCount: number;
}

export interface QuizResponse {
  selectedAnswerId: string;
  correct: boolean;
  correctAnswerId: string;
  explanation: string | null;
}

export interface QuizQuestion {
  id: string;
  order: number;
  text: string;
  answers: { id: string; text: string }[];
  response: QuizResponse | null;
}

export interface Quiz {
  quizId: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  totalQuestions: number;
  answeredCount: number;
  currentIndex: number | null;
  questions: QuizQuestion[];
}

export interface AnswerResult {
  correct: boolean;
  correctAnswerId: string;
  explanation: string | null;
}

export interface Results {
  quizId: string;
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  scorePercentage: number;
  durationSeconds: number;
  configuration: QuizConfig;
  incorrectQuestions: {
    questionId: string;
    question: string;
    selectedAnswer: string;
    correctAnswer: string;
    explanation: string | null;
  }[];
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: Record<string, unknown>,
    readonly requestId?: string,
  ) {
    super(message);
  }

  get availableCount(): number | undefined {
    const n = this.details?.availableCount;
    return typeof n === 'number' ? n : undefined;
  }
}

async function request<T>(path: string, init?: RequestInit, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal,
      headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server.');
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: {
        code: string;
        message: string;
        details?: Record<string, unknown>;
        requestId?: string;
      };
    } | null;
    const e = body?.error;
    throw new ApiError(
      res.status,
      e?.code ?? 'INTERNAL_ERROR',
      e?.message ?? 'Request failed.',
      e?.details,
      e?.requestId,
    );
  }
  return (await res.json()) as T;
}

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  body: JSON.stringify(body ?? {}),
});

export const api = {
  categories: (signal?: AbortSignal) =>
    request<{ items: Category[] }>('/api/categories', undefined, signal).then((r) => r.items),
  count: (categoryId: string | null, difficulty: Difficulty[], signal?: AbortSignal) => {
    const q = new URLSearchParams();
    if (categoryId) q.set('categoryId', categoryId);
    if (difficulty.length > 0) q.set('difficulty', difficulty.join(','));
    return request<{ count: number }>(`/api/questions/count?${q}`, undefined, signal).then(
      (r) => r.count,
    );
  },
  createQuiz: (config: QuizConfig) =>
    request<{ quizId: string }>(
      '/api/quizzes',
      post({
        ...(config.categoryId && { categoryId: config.categoryId }),
        difficulty: config.difficulty,
        questionCount: config.questionCount,
      }),
    ),
  getQuiz: (id: string, signal?: AbortSignal) =>
    request<Quiz>(`/api/quizzes/${id}`, undefined, signal),
  answer: (id: string, questionId: string, answerId: string) =>
    request<AnswerResult>(`/api/quizzes/${id}/answers`, post({ questionId, answerId })),
  complete: (id: string) => request<unknown>(`/api/quizzes/${id}/complete`, post()),
  results: (id: string, signal?: AbortSignal) =>
    request<Results>(`/api/quizzes/${id}/results`, undefined, signal),
};

export function flattenCategories(items: Category[]): Category[] {
  return items.flatMap((c) => [c, ...flattenCategories(c.children)]);
}
