'use client';

/**
 * The phone's location right now, for pickup check-ins and ride confirms (#135), or null if the
 * person said no or it took too long. Always a fresh reading (maximumAge 0): a cached spot from before
 * the drive would check the wrong place. The server keeps only distances, never these coordinates.
 */
export function currentSpot(timeoutMs = 15_000): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, maximumAge: 0, timeout: timeoutMs },
    );
  });
}
