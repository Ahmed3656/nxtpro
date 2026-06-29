/**
 * Skills taxonomy - NxtPro AI Integration Guide v1.5 (4).
 * Physical: High Knees, Jump, Agility (includes hops - use agility endpoint only), Burpees, Archetype.
 * Dribbling: Slalom + Figure-8 (separate endpoints).
 */

export type PhysicalUploadKind = 'video' | 'image';

export type PhysicalDrillConfig = {
  key: string;
  label: string;
  upload: PhysicalUploadKind;
  /** API sends user_height_cm (jump) or height_cm (archetype). */
  needsHeight: boolean;
};

/** Physical drills aligned with `aiApi` v1.5 routes (no separate hops - use agility). */
export const PHYSICAL_DRILLS_V15: PhysicalDrillConfig[] = [
  { key: 'high-knees', label: 'High knees', upload: 'video', needsHeight: false },
  { key: 'jump', label: 'Jump', upload: 'video', needsHeight: true },
  { key: 'agility', label: 'Agility / hops', upload: 'video', needsHeight: false },
  { key: 'burpees', label: 'Burpees', upload: 'video', needsHeight: false },
  { key: 'archetype', label: 'Archetype', upload: 'image', needsHeight: true },
];

/** @deprecated Use PHYSICAL_DRILLS_V15 - kept for existing imports */
export const PHYSICAL_DRILLS_V13 = PHYSICAL_DRILLS_V15;
