const MILES_PER_GALLON = 30;
const GAS_PRICE_PER_GALLON = 5.5; // AAA Honolulu regular average ($5.4866 on 2026-12-12), rounded; not live data.

export function suggestedGasSplit(miles: number, riders: number): number {
  if (
    !Number.isFinite(miles)
    || miles < 0
    || !Number.isFinite(riders)
    || riders < 0
    || !Number.isInteger(riders)
  ) {
    throw new RangeError('Miles must be non-negative and riders must be a non-negative integer.');
  }

  if (miles === 0 || riders === 0) {
    return 0;
  }

  const costPerPerson = (miles / MILES_PER_GALLON * GAS_PRICE_PER_GALLON) / (riders + 1);
  return Math.round(costPerPerson * 2) / 2;
}
