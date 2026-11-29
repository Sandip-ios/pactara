import { describe, expect, it } from 'vitest';
import { allSetHeadingSize } from '../all-set-heading';

describe('All set measured heading tiers', () => {
  it('keeps a word that fits at 32px unchanged, including exact fit', () => {
    expect(allSetHeadingSize(319, size => size * 9)).toBe(32);
    expect(allSetHeadingSize(320, size => size * 10)).toBe(32);
  });
  it('steps to 28px when the longest word cannot fit at 32px', () => {
    expect(allSetHeadingSize(319, size => size * 11)).toBe(28);
  });
  it('steps to 24px when 28px is still too wide', () => {
    expect(allSetHeadingSize(319, size => size * 13)).toBe(24);
  });
  it('stops at 24px even when the word must still wrap', () => {
    expect(allSetHeadingSize(319, size => size * 20)).toBe(24);
  });
});