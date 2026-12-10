'use client';

/**
 * The phone's location right now, for pickup check-ins and ride confirms (#135), or null if the
 * person said no or it took too long. Always a fresh reading (maximumAge 0): a cached spot from before
 * the drive would check the wrong place. The server keeps only distances, never these coordinates.
 */
type Spot = { lat: number; lng: number; accuracy: number };

// While live sharing is on (#189), the phone is already tracking: reuse that reading if it's fresh,
// instead of waiting for a second GPS fix (which can take seconds while the watch is running).
let latest: (Spot & { at: number }) | null = null;
const FRESH_MS = 15_000;

export function rememberSpot(spot: Spot) {
  latest = { ...spot, at: Date.now() };
}

export function currentSpot(timeoutMs = 15_000): Promise<Spot | null> {
  if (latest && Date.now() - latest.at < FRESH_MS) {
    const { lat, lng, accuracy } = latest;
    return Promise.resolve({ lat, lng, accuracy });
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
    );
  });
}
