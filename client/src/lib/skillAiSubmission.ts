import { PHYSICAL_DRILLS_V15 } from '@/lib/aiTaxonomy';

export type PickedFile = {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
};

export function allSlotsFilled(
  normalizedSkill: string,
  itemKeys: string[],
  files: Record<string, PickedFile | undefined>,
): boolean {
  const n = normalizedSkill.trim().toLowerCase();
  if (n === 'physical') {
    for (const drill of PHYSICAL_DRILLS_V15) {
      if (!files[drill.key]) return false;
    }
    return true;
  }

  for (const key of itemKeys) {
    if (!files[key]) return false;
  }
  return true;
}
