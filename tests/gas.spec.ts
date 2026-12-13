import { expect, test } from '@playwright/test';
import { milesBetween } from '../src/lib/areas';
import { suggestedGasSplit } from '../src/lib/gas';

test.skip(({ browserName }) => browserName !== 'chromium', 'Plain unit tests run in one project only.');

test.describe('suggested gas split (#176)', () => {
  test('splits the local fuel cost among the driver and riders', () => {
    expect(suggestedGasSplit(30, 2)).toBe(2);
    expect(suggestedGasSplit(60, 2)).toBe(3.5);
  });

  test('returns zero for zero miles or zero riders', () => {
    expect(suggestedGasSplit(0, 2)).toBe(0);
    expect(suggestedGasSplit(30, 0)).toBe(0);
  });

  test('rejects negative, non-finite, or fractional inputs', () => {
    for (const [miles, riders] of [
      [-1, 1],
      [1, -1],
      [Number.NaN, 1],
      [Number.POSITIVE_INFINITY, 1],
      [1, Number.NaN],
      [1, Number.POSITIVE_INFINITY],
      [1, 1.5],
    ]) {
      expect(() => suggestedGasSplit(miles, riders)).toThrow(RangeError);
    }
  });

  test('estimates a Kapolei to Mānoa trip in half-dollar increments', () => {
    const distance = milesBetween('kapolei', 'manoa-campus');
    const split = suggestedGasSplit(distance, 2);

    expect(distance).toBeGreaterThan(0);
    expect(split % 0.5).toBe(0);
  });
});
