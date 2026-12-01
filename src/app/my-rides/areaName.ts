// Rides store area ids like "pearl-city". The shared AREAS list (src/lib/areas.ts, issue #110) isn't merged yet,
// so My Rides turns the id into a readable name here. Switch to AREAS once #110 is on main.
const SPECIAL_NAMES: Record<string, string> = {
  'manoa-campus': 'UH Mānoa',
};

/** Readable name for an area id: "pearl-city" -> "Pearl City", "manoa-campus" -> "UH Mānoa". */
export const areaName = (id: string | null | undefined): string => {
  if (!id) return 'Not set';
  if (SPECIAL_NAMES[id]) return SPECIAL_NAMES[id];
  return id
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};
