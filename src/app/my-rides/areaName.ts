import { getArea } from '@/lib/areas';

/** Readable name for an area id from the shared areas list (#110): "pearl-city" -> "Pearl City", "kaimuki" -> "Kaimukī". */
export const areaName = (id: string | null | undefined): string => {
  if (!id) return 'Not set';
  return getArea(id)?.name ?? id
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
};
