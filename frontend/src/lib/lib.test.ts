import { describe, expect, it } from 'vitest';
import type { Category } from '../services/api';
import { formatDuration } from './format';
import { flattenCategories, validateQuestionCount } from './quizConfig';

describe('validateQuestionCount', () => {
  it.each(['', 'abc', '0', '-1', '1.5'])('rejects %j', (raw) => {
    expect(validateQuestionCount(raw, 10)).toMatch(/whole number/);
  });

  it('enforces the maximum of 50', () => {
    expect(validateQuestionCount('51', null)).toMatch(/at most 50/);
    expect(validateQuestionCount('50', null)).toBeNull();
  });

  it('checks availability', () => {
    expect(validateQuestionCount('4', 3)).toBe('Only 3 questions are available for this selection.');
    expect(validateQuestionCount('1', 0)).toBe('No questions match this selection.');
    expect(validateQuestionCount('3', 3)).toBeNull();
  });
});

describe('flattenCategories', () => {
  it('lists children under their parent with depth', () => {
    const leaf = { id: 'c', children: [] } as unknown as Category;
    const parent = { id: 'b', children: [leaf] } as unknown as Category;
    const other = { id: 'd', children: [] } as unknown as Category;
    expect(flattenCategories([parent, other]).map((f) => [f.category.id, f.depth])).toEqual([
      ['b', 0],
      ['c', 1],
      ['d', 0],
    ]);
  });
});

describe('formatDuration', () => {
  it('formats minutes and hours', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3725)).toBe('1:02:05');
    expect(formatDuration(-5)).toBe('00:00');
  });
});
