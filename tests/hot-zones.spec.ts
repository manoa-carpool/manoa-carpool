// Unit tests for the hot zone query (#203). They call the pure tally function, so no page or database.
import { test, expect } from '@playwright/test';
import { HOT_ZONE_MIN_REQUESTS, tallyHotZones } from '../src/lib/hotZones';

const toCampus = (origin: string) => ({ ride: { origin, destination: 'manoa-campus' } });
const requests = (origin: string, count: number) => Array.from({ length: count }, () => toCampus(origin));
const ride = (origin: string, seats: number, acceptedRiders = 0) => (
  { origin, destination: 'manoa-campus', seats, acceptedRiders }
);

test('an area needs at least the minimum number of requests to appear at all', () => {
  expect(HOT_ZONE_MIN_REQUESTS).toBe(3);
  const zones = tallyHotZones([...requests('kapolei', 2), ...requests('aiea', 3)], []);
  expect(zones.map((zone) => zone.areaId)).toEqual(['aiea']);
});

test('only area totals come back, never anything about riders', () => {
  const [zone] = tallyHotZones(requests('kailua', 3), [ride('kailua', 1)]);
  expect(Object.keys(zone).sort()).toEqual(['areaId', 'hot', 'lat', 'lng', 'name', 'openSeats', 'requests']);
  expect(zone).toMatchObject({ areaId: 'kailua', name: 'Kailua', requests: 3, openSeats: 1, hot: true });
});

test('an area is hot only when requests outnumber free seats', () => {
  const zones = tallyHotZones(
    [...requests('kapolei', 4), ...requests('mililani', 3)],
    // Kapolei: 4 seats, 2 taken = 2 free (< 4 requests). Mililani: 3 free (= 3 requests).
    [ride('kapolei', 4, 2), ride('mililani', 2), ride('mililani', 1)],
  );
  expect(zones.map(({ areaId, hot }) => [areaId, hot])).toEqual([['kapolei', true], ['mililani', false]]);
});

test('campus and campus spots never count; a ride between two areas counts for both', () => {
  const zones = tallyHotZones(
    [
      ...Array.from({ length: 3 }, () => ({ ride: { origin: 'uh-hamilton', destination: 'manoa-campus' } })),
      ...Array.from({ length: 3 }, () => ({ ride: { origin: 'aiea', destination: 'pearl-city' } })),
    ],
    [],
  );
  expect(zones.map((zone) => zone.areaId).sort()).toEqual(['aiea', 'pearl-city']);
});

test('unknown area ids are ignored and hot zones sort first', () => {
  const zones = tallyHotZones(
    [...requests('nowhere', 5), ...requests('waipahu', 3), ...requests('kaneohe', 5)],
    [ride('waipahu', 5)],
  );
  expect(zones.map((zone) => zone.areaId)).toEqual(['kaneohe', 'waipahu']);
  expect(zones[0].hot).toBe(true);
  expect(zones[1].hot).toBe(false);
});
