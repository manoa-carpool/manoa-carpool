# Ride state coverage

Which ride states each page can show, what it should offer there, and which Playwright test checks it. Updated for #229 (2026-12-12). Every test in `tests/edge-states.spec.ts` builds its own ride with throwaway accounts, so seed data never has to cover these states. It also runs the layout check (no buttons or links drawn over each other, and no sideways scroll on phones) on desktop, iPhone and Android.

Legend: ✅ tested · ➖ not tested yet (low risk, reason given)

## Ride page (`/rides/[id]`)

| Viewer and ride state | Should show | Test |
|---|---|---|
| Signed out, open ride | "Request Seat" goes to Sign In | ✅ edge-states: signed out… |
| Stranger, open ride, seats left | Request Seat enabled | ✅ edge-states: declined… (withdrawn rider) |
| Stranger, ride already left | "This ride already left", disabled (fixed in #229) | ✅ edge-states: a ride that already left… |
| Stranger, finished ride | "This ride is finished.", no request | ✅ edge-states: a cancelled ride… |
| Rider, request pending | Requested step | ✅ acceptance |
| Rider, declined | "The driver declined this request." and no request | ✅ edge-states: a declined rider… |
| Rider, withdrew | Request Seat enabled again | ✅ edge-states: a declined rider… |
| Rider, accepted, ride cancelled | "This ride was cancelled.", no trip card | ✅ edge-states: a cancelled ride… |
| Rider, accepted, before pickup | Pickup code, share location | ✅ finish-ride, meet-up |
| Driver, no accepted riders | "No accepted riders yet.", no Start trip | ✅ finish-ride |
| Driver, more than 1 hour early | "You can start the trip from 1 hour before it leaves." (fixed in #229) | ✅ edge-states: a trip more than an hour away… |
| Driver, started, nobody checked in | Finish trip refused with "Check in your riders…" (by design, #217) | ✅ finish-ride |
| Driver, one checked in, one locked out of code tries | "1 of 2 riders checked in", locked Check in disabled | ✅ edge-states: a rider locked out… |
| Driver and rider, arrive and finish | Both get points | ✅ finish-ride |
| Both phones at drop-off | One tap finishes for both | ✅ finish-ride |
| Live map | Each sees the other | ✅ live-ride |

## Your rides (`/drive?view=rides`)

| Ride state | Should show | Test |
|---|---|---|
| No rides posted | Empty state, Offer a ride | ➖ trivial empty state |
| Upcoming, pending request | Accept and Decline | ✅ acceptance, meet-up |
| Upcoming, full, waitlist | Accept disabled, Decline enabled, Cancel Ride | ✅ edge-states: a full upcoming ride… |
| Departed, pending seat | Accept disabled (fixed in #229), Decline, rating, no Cancel Ride | ✅ edge-states: a ride that left… |
| Departed, rider to rate | Rate region on its own, no Cancel Ride (overlap fixed in #229) | ✅ drive-view |
| Finished, one rider rated | "Rated" for one, "Rate" for the other | ✅ edge-states: a driver who rated… |
| Two rides within an hour | Second post refused | ✅ ride-overlap |

## My Rides (`/my-rides`)

| Ride state | Should show | Test |
|---|---|---|
| Only my rides, split upcoming/past | Both lists | ✅ my-rides |
| Pending request | Cancel works | ✅ my-rides |
| Pending request, driver cancelled the ride | "Cancelled", no Cancel button (fixed in #229) | ✅ edge-states: a pending request… |
| Past ride, needs confirming | Confirm ride happened, location check | ✅ ride-feedback |
| Finished, confirmed away from drop-off | Rate driver and Report, no Confirm | ✅ edge-states: a finished ride… |
| Rate and report | Rated, Report sent | ✅ ride-feedback |
| No rides | Empty state links | ➖ trivial empty state |

## Home and Find

| State | Should show | Test |
|---|---|---|
| Signed out | Welcome page, no next ride | ✅ home-hub |
| Signed in, next ride | Next ride and rider pass | ✅ home-hub |
| Signed in, only declined or withdrawn requests | "No rides booked." | ✅ edge-states: home shows no next ride… |
| Find, pins | Rides ranked by distance | ✅ find-ride-map |
| Find, filters | Only matching rides | ✅ forms, find-ride-map |
| Find, nothing matches | "No rides match your search" | ✅ edge-states: signed out… |

## Every page

All pages load signed out, as a user and as an admin, with no overlapping controls and no sideways scroll on phones: `tests/availability.spec.ts`.
