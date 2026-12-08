import { describe, expect, it } from 'vitest';
import { shouldCompletePactSwipe } from '../pact-swipe';
describe('pact swipe release', () => {
  it('completes only past 85 percent without a flick', () => {
    expect(shouldCompletePactSwipe(86, 100, 0)).toBe(true);
    expect(shouldCompletePactSwipe(85, 100, 0)).toBe(false);
  });
  it('accepts a rightward flick over 0.6 px/ms only past halfway', () => {
    expect(shouldCompletePactSwipe(51, 100, 0.61)).toBe(true);
    expect(shouldCompletePactSwipe(50, 100, 0.61)).toBe(false);
    expect(shouldCompletePactSwipe(51, 100, 0.6)).toBe(false);
    expect(shouldCompletePactSwipe(51, 100, -1)).toBe(false);
  });
  it('rejects invalid or unmeasured travel', () => {
    expect(shouldCompletePactSwipe(1, 0, 1)).toBe(false);
    expect(shouldCompletePactSwipe(NaN, 100, 1)).toBe(false);
  });
});
