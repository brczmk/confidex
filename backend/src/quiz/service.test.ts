import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { sampleWithoutReplacement, scorePercentage } from './service.js';

describe('scorePercentage', () => {
  test('rounds half-up', () => {
    assert.equal(scorePercentage(1, 3), 33);
    assert.equal(scorePercentage(2, 3), 67);
    assert.equal(scorePercentage(1, 8), 13);
    assert.equal(scorePercentage(0, 5), 0);
    assert.equal(scorePercentage(10, 10), 100);
  });
});

describe('sampleWithoutReplacement', () => {
  test('returns distinct items from the input', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const sample = sampleWithoutReplacement(items, 10);
    assert.equal(sample.length, 10);
    assert.equal(new Set(sample).size, 10);
    assert.ok(sample.every((x) => items.includes(x)));
    assert.equal(sampleWithoutReplacement(items, 20).length, 20);
  });
});
