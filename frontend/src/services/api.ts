const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

export interface Category {
  id: string;
  name: string;
  description: string | null;
  parentId: string | null;
  questionCount: number;
  children: Category[];
}

export interface QuizConfiguration {
  categoryId: string | null;
  difficulty: Difficulty[];
  questionCount: number;
}

export interface CreateQuizRequest {
  categoryId?: string;
  difficulty: Difficulty[];
  questionCount: number;
}

export interface AnswerOption {
  id: string;
  text: string;
}

export interface AnswerFeedback {
  correct: boolean;
  correctAnswerId: string;
  explanation: string | null;
}

export interface QuizQuestion {
  id: string;
  order: number;
  text: string;
  answers: AnswerOption[];
  response: (AnswerFeedback & { selectedAnswerId: string }) | null;
}

export interface QuizState {
  quizId: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  totalQuestions: number;
  answeredCount: number;
  currentIndex: number | null;
  startedAt: string;
  questions: QuizQuestion[];
}

export interface SubmitAnswerResult extends AnswerFeedback {
  answeredCount: number;
  totalQuestions: number;
}

export interface QuizSummary {
  quizId: string;
  status: 'IN_PROGRESS' | 'COMPLETED';
  totalQuestions: number;
  correctAnswers: number;
  incorrectAnswers: number;
  scorePercentage: number;
  startedAt: string;
  completedAt: string | null;
  durationSeconds: number;
  configuration: QuizConfiguration;
}

export interface IncorrectQuestion {
  questionId: string;
  question: string;
  selectedAnswer: string;
  correctAnswer: string;
  explanation: string | null;
}

export interface QuizResults extends QuizSummary {
  incorrectQuestions: IncorrectQuestion[];
}

/** Typed failure; `status` is 0 when the backend could not be reached at all. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get isNetworkError() {
    return this.status === 0;
  }

  get isRetryable() {
    return this.status === 0 || this.status >= 500;
  }

  get availableCount(): number | undefined {
    const n = this.details?.availableCount;
    return typeof n === 'number' ? n : undefined;
  }
}

interface ErrorEnvelope {
  error?: {
    code?: string;
    message?: string;
    requestId?: string;
    details?: Record<string, unknown>;
  };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'NETWORK_ERROR', 'The server could not be reached.');
  }

  if (response.ok) return (await response.json()) as T;

  let envelope: ErrorEnvelope = {};
  try {
    envelope = (await response.json()) as ErrorEnvelope;
  } catch {
    // Non-JSON error body (e.g. a proxy error page); fall back to the status code.
  }
  const e = envelope.error;
  throw new ApiError(
    response.status,
    e?.code ?? (response.status >= 500 ? 'INTERNAL_ERROR' : 'UNKNOWN_ERROR'),
    e?.message ?? `Request failed with status ${response.status}.`,
    e?.requestId,
    e?.details,
  );
}

export const api = {
  listCategories: (signal?: AbortSignal) =>
    request<{ items: Category[] }>('/api/categories', { signal }).then((r) => r.items),

  countQuestions: (
    filters: { categoryId?: string; difficulty: Difficulty[] },
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams();
    if (filters.categoryId) params.set('categoryId', filters.categoryId);
    if (filters.difficulty.length > 0) params.set('difficulty', filters.difficulty.join(','));
    const qs = params.toString();
    return request<{ count: number }>(`/api/questions/count${qs ? `?${qs}` : ''}`, { signal }).then(
      (r) => r.count,
    );
  },

  createQuiz: (body: CreateQuizRequest) =>
    request<{ quizId: string }>('/api/quizzes', { method: 'POST', body: JSON.stringify(body) }),

  getQuiz: (quizId: string, signal?: AbortSignal) =>
    request<QuizState>(`/api/quizzes/${encodeURIComponent(quizId)}`, { signal }),

  submitAnswer: (quizId: string, questionId: string, answerId: string) =>
    request<SubmitAnswerResult>(`/api/quizzes/${encodeURIComponent(quizId)}/answers`, {
      method: 'POST',
      body: JSON.stringify({ questionId, answerId }),
    }),

  completeQuiz: (quizId: string) =>
    request<QuizSummary>(`/api/quizzes/${encodeURIComponent(quizId)}/complete`, { method: 'POST' }),

  getResults: (quizId: string, signal?: AbortSignal) =>
    request<QuizResults>(`/api/quizzes/${encodeURIComponent(quizId)}/results`, { signal }),
};
