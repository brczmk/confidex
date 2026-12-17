import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seedFileSchema, validateQuestionBank, type QuestionBank } from './question-bank.js';

export const DEFAULT_SEED_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../../database/seed',
);

/** Reads and validates every `*.json` seed file. Throws one error listing all problems. */
export function loadQuestionBank(dir: string = DEFAULT_SEED_DIR): QuestionBank {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  if (files.length === 0) throw new Error(`No seed files found in ${dir}`);

  const bank: QuestionBank = { categories: [], questions: [] };
  const errors: string[] = [];

  for (const file of files) {
    let json: unknown;
    try {
      json = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
    } catch (e) {
      errors.push(`${file}: invalid JSON (${(e as Error).message})`);
      continue;
    }
    const parsed = seedFileSchema.safeParse(json);
    if (!parsed.success) {
      for (const i of parsed.error.issues)
        errors.push(`${file}: ${i.path.join('.')}: ${i.message}`);
      continue;
    }
    bank.categories.push(...parsed.data.categories);
    bank.questions.push(...parsed.data.questions);
  }

  if (errors.length === 0) errors.push(...validateQuestionBank(bank));
  if (errors.length > 0) {
    throw new Error(`Seed data is invalid:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  }
  return bank;
}
