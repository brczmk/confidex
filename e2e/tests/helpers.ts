import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';

interface SeedQuestion {
  text: string;
  explanation: string | null;
  answers: { text: string; isCorrect: boolean }[];
}

const seedDir = join(dirname(fileURLToPath(import.meta.url)), '../../database/seed');

/** Question bank keyed by question text, so tests know the right answers. */
export const bank = new Map<
  string,
  { correct: string; wrong: string; explanation: string | null }
>();
for (const file of readdirSync(seedDir).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(readFileSync(join(seedDir, file), 'utf8')) as {
    questions: SeedQuestion[];
  };
  for (const q of data.questions) {
    bank.set(q.text, {
      correct: q.answers.find((a) => a.isCorrect)!.text,
      wrong: q.answers.find((a) => !a.isCorrect)!.text,
      explanation: q.explanation,
    });
  }
}

export const API_URL = process.env.E2E_API_URL ?? 'http://localhost:4100';

export async function startQuiz(page: Page, opts: { category?: string; count?: number } = {}) {
  await page.goto('/');
  await page.getByRole('radio', { name: new RegExp(opts.category ?? 'Geography') }).check();
  await page.getByLabel('Number of questions').fill(String(opts.count ?? 3));
  await page.getByRole('button', { name: 'Start quiz' }).click();
  await expect(page).toHaveURL(/\/quiz\/[0-9a-f-]{36}$/);
}

export async function currentQuestion(page: Page) {
  const text = (await page.locator('#question-heading').innerText()).trim();
  const entry = bank.get(text);
  if (!entry) throw new Error(`Question not found in seed data: ${text}`);
  return { text, ...entry };
}

/** Answers the visible question and returns its seed data. */
export async function answer(page: Page, mode: 'correct' | 'wrong') {
  const q = await currentQuestion(page);
  await page.getByLabel(mode === 'correct' ? q.correct : q.wrong, { exact: true }).check();
  await page.getByRole('button', { name: 'Submit answer' }).click();
  await expect(page.getByRole('button', { name: /Next question|Finish quiz/ })).toBeVisible();
  return q;
}

export async function advance(page: Page) {
  await page.getByRole('button', { name: /Next question|Finish quiz/ }).click();
}

export async function playQuiz(page: Page, total: number, modes: ('correct' | 'wrong')[]) {
  for (let i = 0; i < total; i++) {
    await answer(page, modes[i] ?? 'correct');
    await advance(page);
  }
}
