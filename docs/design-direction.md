# Design direction: the departure board

Issue #129. Owner: Robert. Applies first to Home (`/`) and Find a Ride (`/rides`); teammates apply it to their own pages (Drive and Ride Details in #131, the wider pass in #137 and #143).

## The one idea

**Rides read like a bus-stop departure board.** A rider's first question is "when does it leave?", so the time comes first and biggest. Then where it goes, then how many seats are left, then one button. Everything else stays quiet.

Why this and not a nicer card: the audit in #129 found every page used the same white `shadow-sm` card, four different greens and Bootstrap's default blue, so nothing stood out and it looked AI-generated. A ride list is a schedule, so we make it look like one.

## The ride row (`src/components/RideRow.tsx`)

One shared component for every list of rides, so Home and Find a Ride can't drift apart.

| Column | What it shows | Style |
| --- | --- | --- |
| When | `7:15` with a small `AM`, and `TODAY` underneath | Geist Mono, tabular numbers, burnt-orange bar on the left |
| Route | `FROM` Kapolei → `TO` UH Mānoa, driver name and verified tick below | Uppercase micro-labels, bold place names |
| Seats | One dot per open seat, plus "2 seats open", under the route | Emerald dots |
| Actions | Details (outlined) and Request Ride (solid) | Both at least 44 px tall |

**Details** opens the ride in place instead of leaving the list: pickup spot, arrival time, car and the driver's note, plus a "Full ride page →" link to `/rides/<id>`. The open row gets the cream tint and a dashed divider. The button uses `aria-expanded`, so screen readers hear whether it is open. The detail fields are sample data in `demoRides.ts` until #117 brings real rides; the full ride page (#100, #131) still shows its own sample ride whatever the id.

Rows are separated by a 1 px line, not boxed in cards. On phones (720 px and below) the row becomes two columns: time and seats on the left, route and buttons on the right. The time is never hidden.

Before and after (1280 px and 390 px), in [`docs/screenshots/issue-129/`](screenshots/issue-129/):

| | Before (`main` at b1c5aae) | After, first pass (before the Details button) |
| --- | --- | --- |
| Find a Ride | ![](screenshots/issue-129/before-rides.png) | ![](screenshots/issue-129/after-rides.png) |
| Home | ![](screenshots/issue-129/before-home.png) | ![](screenshots/issue-129/after-home.png) |

With Details open (rows 1 and 4): [Find a Ride, desktop](screenshots/issue-129/details-rides-desktop.png), [Find a Ride, phone](screenshots/issue-129/details-rides-phone.png), [Home, desktop](screenshots/issue-129/details-home-desktop.png).

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| `--pine` | `#103C30` | Primary buttons, times |
| `--emerald` | `#197653` | Links, arrows, seat dots, verified tick |
| `--accent` (burnt orange) | `#AD5116` | The time bar, points and metrics |
| berry | `#B53A4E` | Alerts and errors only |
| `--ink` / `--muted` | `#1D2420` / `#5F675F` | Text |
| `--line` | `#E6E1D6` | Row dividers and borders |
| cream | `#FAF8F3` | Page background instead of cold gray |

Type: Geist for text, Geist Mono for times, stats and ranks (both already load in `layout.tsx`). Radii 8, 12 and 16 px. Motion: 150 ms hover and focus only, turned off for `prefers-reduced-motion`.

## Rules for anyone applying it

1. A list of rides uses `RideRow`. Don't copy its markup into a page.
2. One solid button per row or card. Secondary actions are outlined or plain text.
3. Times and numbers use Geist Mono with tabular numbers.
4. Colors come from the table above. No new greens, no Bootstrap blue or yellow buttons, no emoji as icons.
5. Tap targets are at least 44 px tall on phones, and nothing scrolls sideways at 390 px.

## In this issue vs. later

- **Done here:** the shared `RideRow` on Home and Find a Ride with the Details panel, and this doc.
- **Later, in other issues:** moving the page background, hero and search box onto the tokens; Drive and Ride Details (#131), including making `/rides/[id]` show the ride that matches the id; the live map home page (#149); real rides from the database (#117).
- **Team decision still open:** whether the UH-style "H" mark comes off the home hero.
