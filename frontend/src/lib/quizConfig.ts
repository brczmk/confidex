import type { Category, Difficulty } from '../services/api';

export const MAX_QUESTIONS = 50;
export const DEFAULT_QUESTION_COUNT = 10;

export type DifficultyChoice = 'ALL' | Difficulty;

export const DIFFICULTY_CHOICES: { value: DifficultyChoice; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'EASY', label: 'Easy' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HARD', label: 'Hard' },
];

export function difficultyToChoice(difficulty: Difficulty[]): DifficultyChoice {
  return difficulty.length === 1 ? difficulty[0]! : 'ALL';
}

export function choiceToDifficulty(choice: DifficultyChoice): Difficulty[] {
  return choice === 'ALL' ? [] : [choice];
}

/** Returns an error message, or null when `raw` is acceptable for the given availability. */
export function validateQuestionCount(raw: string, available: number | null): string | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed) || Number(trimmed) < 1) return 'Enter a whole number of at least 1.';
  const count = Number(trimmed);
  if (count > MAX_QUESTIONS) return `You can request at most ${MAX_QUESTIONS} questions.`;
  if (available !== null) {
    if (available === 0) return 'No questions match this selection.';
    if (count > available) return `Only ${available} questions are available for this selection.`;
  }
  return null;
}

export interface FlatCategory {
  category: Category;
  depth: number;
}

/** Depth-first flattening so children are listed directly under their parent. */
export function flattenCategories(items: Category[], depth = 0): FlatCategory[] {
  return items.flatMap((category) => [
    { category, depth },
    ...flattenCategories(category.children, depth + 1),
  ]);
}
