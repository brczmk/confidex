import { randomInt } from 'node:crypto';
import { Prisma, type Difficulty, type PrismaClient } from '@prisma/client';
import { AppError, notFound } from '../errors.js';

export interface CreateQuizInput {
  categoryId?: string;
  difficulty: Difficulty[];
  questionCount: number;
}

/** Half-up integer percentage computed without floating point. */
export function scorePercentage(correct: number, total: number): number {
  return Math.floor((correct * 200 + total) / (2 * total));
}

/** Uniform random sample without replacement (partial Fisher-Yates). */
export function sampleWithoutReplacement<T>(items: readonly T[], count: number): T[] {
  const pool = [...items];
  const n = Math.min(count, pool.length);
  for (let i = 0; i < n; i++) {
    const j = randomInt(i, pool.length);
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, n);
}

const orderedPublicAnswers = {
  select: { id: true, text: true },
  orderBy: { displayOrder: 'asc' },
} as const;

async function lockSession(tx: Prisma.TransactionClient, quizId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM quiz_sessions WHERE id = ${quizId}::uuid FOR UPDATE`;
  if (rows.length === 0) throw notFound('Quiz not found.');
  return tx.quizSession.findUniqueOrThrow({ where: { id: quizId } });
}

/** Active category ids: the given category and its active descendants, or all active ones. */
async function resolveCategoryIds(tx: Prisma.TransactionClient, categoryId?: string) {
  const all = await tx.category.findMany({
    select: { id: true, parentId: true, isActive: true },
  });
  if (!categoryId) return all.filter((c) => c.isActive).map((c) => c.id);

  const root = all.find((c) => c.id === categoryId);
  if (!root?.isActive) throw notFound('Category not found.');
  const ids = [root.id];
  for (let i = 0; i < ids.length; i++) {
    for (const c of all) if (c.parentId === ids[i] && c.isActive) ids.push(c.id);
  }
  return ids;
}

export async function createQuiz(prisma: PrismaClient, input: CreateQuizInput) {
  return prisma.$transaction(async (tx) => {
    const categoryIds = await resolveCategoryIds(tx, input.categoryId);
    const eligible = await tx.question.findMany({
      where: {
        isActive: true,
        categoryId: { in: categoryIds },
        ...(input.difficulty.length > 0 && { difficulty: { in: input.difficulty } }),
      },
      select: { id: true },
    });
    if (eligible.length < input.questionCount) {
      throw new AppError(
        422,
        'INSUFFICIENT_QUESTIONS',
        `Only ${eligible.length} questions are available.`,
        { availableCount: eligible.length },
      );
    }

    const selected = sampleWithoutReplacement(eligible, input.questionCount);
    const session = await tx.quizSession.create({
      data: {
        categoryId: input.categoryId ?? null,
        difficulties: input.difficulty,
        questionCount: input.questionCount,
        questions: {
          create: selected.map((q, i) => ({ questionId: q.id, displayOrder: i + 1 })),
        },
      },
    });
    const questions = await tx.quizSessionQuestion.findMany({
      where: { quizSessionId: session.id },
      orderBy: { displayOrder: 'asc' },
      include: {
        question: { select: { id: true, text: true, answers: orderedPublicAnswers } },
      },
    });
    return {
      quizId: session.id,
      status: session.status,
      totalQuestions: session.questionCount,
      startedAt: session.startedAt,
      questions: questions.map((q) => ({
        id: q.question.id,
        text: q.question.text,
        order: q.displayOrder,
        answers: q.question.answers,
      })),
    };
  });
}

export async function getQuiz(prisma: PrismaClient, quizId: string) {
  const session = await prisma.quizSession.findUnique({
    where: { id: quizId },
    include: {
      responses: true,
      questions: {
        orderBy: { displayOrder: 'asc' },
        include: {
          question: {
            select: {
              id: true,
              text: true,
              explanation: true,
              answers: {
                select: { id: true, text: true, isCorrect: true },
                orderBy: { displayOrder: 'asc' },
              },
            },
          },
        },
      },
    },
  });
  if (!session) throw notFound('Quiz not found.');

  const responses = new Map(session.responses.map((r) => [r.questionId, r]));
  const questions = session.questions.map((sq) => {
    const response = responses.get(sq.questionId);
    return {
      id: sq.question.id,
      order: sq.displayOrder,
      text: sq.question.text,
      answers: sq.question.answers.map(({ id, text }) => ({ id, text })),
      response: response
        ? {
            selectedAnswerId: response.selectedAnswerId,
            correct: response.isCorrect,
            correctAnswerId: sq.question.answers.find((a) => a.isCorrect)!.id,
            explanation: sq.question.explanation,
          }
        : null,
    };
  });
  const firstUnanswered = questions.findIndex((q) => !q.response);
  return {
    quizId: session.id,
    status: session.status,
    totalQuestions: questions.length,
    answeredCount: responses.size,
    currentIndex: firstUnanswered === -1 ? null : firstUnanswered,
    startedAt: session.startedAt,
    questions,
  };
}

export async function submitAnswer(
  prisma: PrismaClient,
  quizId: string,
  questionId: string,
  answerId: string,
) {
  return prisma.$transaction(async (tx) => {
    const session = await lockSession(tx, quizId);
    if (session.status !== 'IN_PROGRESS') {
      throw new AppError(409, 'QUIZ_COMPLETED', 'The quiz is already completed.');
    }
    const member = await tx.quizSessionQuestion.findUnique({
      where: { quizSessionId_questionId: { quizSessionId: quizId, questionId } },
    });
    if (!member) {
      throw new AppError(422, 'QUESTION_NOT_IN_QUIZ', 'The question is not part of this quiz.');
    }
    const answers = await tx.answer.findMany({ where: { questionId } });
    const selected = answers.find((a) => a.id === answerId);
    if (!selected) {
      throw new AppError(
        422,
        'ANSWER_NOT_FOR_QUESTION',
        'The answer does not belong to the question.',
      );
    }
    const existing = await tx.quizResponse.findUnique({
      where: { quizSessionId_questionId: { quizSessionId: quizId, questionId } },
    });
    if (existing) {
      throw new AppError(409, 'ALREADY_ANSWERED', 'The question has already been answered.');
    }

    await tx.quizResponse.create({
      data: {
        quizSessionId: quizId,
        questionId,
        selectedAnswerId: answerId,
        isCorrect: selected.isCorrect,
      },
    });
    const [question, answeredCount] = await Promise.all([
      tx.question.findUniqueOrThrow({ where: { id: questionId }, select: { explanation: true } }),
      tx.quizResponse.count({ where: { quizSessionId: quizId } }),
    ]);
    return {
      correct: selected.isCorrect,
      correctAnswerId: answers.find((a) => a.isCorrect)!.id,
      explanation: question.explanation,
      answeredCount,
      totalQuestions: session.questionCount,
    };
  });
}

function summarize(s: {
  id: string;
  status: string;
  questionCount: number;
  correctAnswers: number | null;
  scorePercentage: Prisma.Decimal | null;
  startedAt: Date;
  completedAt: Date | null;
  categoryId: string | null;
  difficulties: Difficulty[];
}) {
  const correct = s.correctAnswers ?? 0;
  return {
    quizId: s.id,
    status: s.status,
    totalQuestions: s.questionCount,
    correctAnswers: correct,
    incorrectAnswers: s.questionCount - correct,
    scorePercentage: Number(s.scorePercentage),
    startedAt: s.startedAt,
    completedAt: s.completedAt,
    durationSeconds: Math.round((s.completedAt!.getTime() - s.startedAt.getTime()) / 1000),
    configuration: {
      categoryId: s.categoryId,
      difficulty: s.difficulties,
      questionCount: s.questionCount,
    },
  };
}

export async function completeQuiz(prisma: PrismaClient, quizId: string) {
  return prisma.$transaction(async (tx) => {
    const session = await lockSession(tx, quizId);
    if (session.status === 'COMPLETED') return summarize(session);

    const total = await tx.quizSessionQuestion.count({ where: { quizSessionId: quizId } });
    const responses = await tx.quizResponse.findMany({
      where: { quizSessionId: quizId },
      select: { isCorrect: true },
    });
    if (responses.length < total) {
      throw new AppError(409, 'QUIZ_INCOMPLETE', 'Not all questions have been answered.', {
        unanswered: total - responses.length,
      });
    }
    const correct = responses.filter((r) => r.isCorrect).length;
    const completed = await tx.quizSession.update({
      where: { id: quizId },
      data: {
        status: 'COMPLETED',
        completedAt: new Date(),
        correctAnswers: correct,
        scorePercentage: scorePercentage(correct, total),
      },
    });
    return summarize(completed);
  });
}

export async function getResults(prisma: PrismaClient, quizId: string) {
  const session = await prisma.quizSession.findUnique({ where: { id: quizId } });
  if (!session) throw notFound('Quiz not found.');
  if (session.status !== 'COMPLETED') {
    throw new AppError(409, 'QUIZ_NOT_COMPLETED', 'The quiz is not completed yet.');
  }
  const incorrect = await prisma.quizSessionQuestion.findMany({
    where: { quizSessionId: quizId, response: { is: { isCorrect: false } } },
    orderBy: { displayOrder: 'asc' },
    include: {
      response: { include: { selectedAnswer: true } },
      question: { include: { answers: true } },
    },
  });
  return {
    ...summarize(session),
    incorrectQuestions: incorrect.map((sq) => ({
      questionId: sq.questionId,
      question: sq.question.text,
      selectedAnswer: sq.response!.selectedAnswer.text,
      correctAnswer: sq.question.answers.find((a) => a.isCorrect)!.text,
      explanation: sq.question.explanation,
    })),
  };
}
