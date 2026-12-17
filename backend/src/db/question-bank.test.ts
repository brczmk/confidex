import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadQuestionBank } from './seed-files.js';
import { validateAnswers, validateQuestionBank, type QuestionBank } from './question-bank.js';

const ids = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const answers = (correct = [true, false, false, false]) =>
  correct.map((isCorrect, i) => ({ text: `Option ${i + 1}`, isCorrect }));

function bank(overrides: Partial<QuestionBank['questions'][number]> = {}): QuestionBank {
  return {
    categories: [{ id: ids(1), name: 'Science' }],
    questions: [
      {
        id: ids(10),
        categoryId: ids(1),
        difficulty: 'EASY',
        text: 'Q?',
        answers: answers(),
        ...overrides,
      },
    ],
  };
}

test('accepts a question with four answers and one correct', () => {
  assert.deepEqual(validateQuestionBank(bank()), []);
});

test('rejects a question with three answers', () => {
  const errors = validateQuestionBank(bank({ answers: answers().slice(0, 3) }));
  assert.match(errors.join('\n'), /exactly 4 answers \(found 3\)/);
});

test('rejects zero or multiple correct answers', () => {
  assert.match(
    validateAnswers(answers([true, true, false, false])).join(),
    /exactly 1 correct answer \(found 2\)/,
  );
  assert.match(
    validateAnswers(answers([false, false, false, false])).join(),
    /exactly 1 correct answer \(found 0\)/,
  );
});

test('rejects duplicate answer texts (case-insensitive)', () => {
  const dup = answers();
  dup[1]!.text = ' option 1 ';
  assert.match(validateAnswers(dup).join(), /duplicate answer text/);
});

test('rejects unknown category, duplicate question text and category cycles', () => {
  assert.match(validateQuestionBank(bank({ categoryId: ids(99) })).join(), /does not exist/);

  const dup = bank();
  dup.questions.push({ ...dup.questions[0]!, id: ids(11) });
  assert.match(validateQuestionBank(dup).join(), /duplicate question text/);

  const cyc: QuestionBank = {
    categories: [
      { id: ids(1), name: 'A', parentId: ids(2) },
      { id: ids(2), name: 'B', parentId: ids(1) },
    ],
    questions: [],
  };
  assert.match(validateQuestionBank(cyc).join(), /cycle/);
});

test('the shipped seed files are valid and cover all difficulties and a parent/child pair', () => {
  const b = loadQuestionBank();
  assert.deepEqual(
    new Set(b.questions.map((q) => q.difficulty)),
    new Set(['EASY', 'MEDIUM', 'HARD']),
  );
  assert.ok(b.categories.some((c) => c.parentId));
});
