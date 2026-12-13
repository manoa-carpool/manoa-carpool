// Sample rides for the M1 mockups (shared by the landing page and Find a Ride).
// M2 replaces these with open rides from the database (issue #117).
import type { RatingSummary } from '@/lib/ratings';

export type DemoRide = {
  driver: string;
  driverAvatar?: string | null;
  /* The driver's user id, so their name and avatar open their profile card (#190). */
  driverId?: number;
  driverRating?: RatingSummary;
  /* Estimated drive time in minutes, shown under the departure time (exp-8 board, #143). */
  minutes?: number;
  from: string;
  to: string;
  day: string;
  time: string;
  seats: number;
  /** Suggested gas contribution per rider, calculated for database rides. */
  gasSplit?: number;
  verified?: boolean;
  /* Mockup-only detail fields shown when a row is opened (issue #129). */
  id: number;
  pickup: string;
  car: string;
  arrive: string;
  note?: string;
  /* Map points [lat, lng] for the pickup and drop-off areas, set for database rides (#188). */
  fromPoint?: [number, number];
  /* Departure and estimated arrival as ISO times, for Find a Ride's day and time filters (#229). */
  departsAt?: string;
  arrivesAt?: string;
  toPoint?: [number, number];
};

export const demoRides: DemoRide[] = [
  { id: 1, pickup: 'Kapolei Commons parking lot', car: 'Silver Honda Civic', arrive: '8:05 AM', note: 'Drop-off at Sinclair Library. Quiet ride, music low.', driver: 'AlohaAlex', from: 'Kapolei', to: 'UH Mānoa', day: 'Today', time: '7:15 AM', seats: 1, verified: true },
  { id: 2, pickup: 'Pearl City Shopping Center', car: 'Blue Toyota Corolla', arrive: '8:20 AM', driver: 'UHDrive808', from: 'Pearl City', to: 'UH Mānoa', day: 'Today', time: '7:45 AM', seats: 2 },
  { id: 3, pickup: 'Hamilton Library bus stop', car: 'White Toyota Prius', arrive: '3:55 PM', note: 'Can stop at the Ala Moana mauka side.', driver: 'MānoaRider', from: 'UH Mānoa', to: 'Ala Moana Center', day: 'Today', time: '3:30 PM', seats: 2, verified: true },
  { id: 4, pickup: 'Windward Mall, Haiku Rd side', car: 'Gray Subaru Outback', arrive: '8:40 AM', note: 'Surfboard rack on top, room for small bags only.', driver: 'KaneoheKai', from: 'Kaneohe', to: 'UH Mānoa', day: 'Tomorrow', time: '8:00 AM', seats: 3 },
  { id: 5, pickup: 'Lower campus parking structure', car: 'Red Mazda 3', arrive: '5:45 PM', driver: 'EwaEmma', from: 'UH Mānoa', to: 'Ewa Beach', day: 'Tomorrow', time: '5:00 PM', seats: 1 },
];
