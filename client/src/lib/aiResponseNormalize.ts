/**
 * AI servers may return snake_case, camelCase, or `{ data: { ... } }`.
 * Normalize before showing results to the user.
 */

function readNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(/,/g, '.'));
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function tryParseJsonString(root: unknown): unknown {
  if (typeof root !== 'string') return root;
  try {
    return JSON.parse(root) as unknown;
  } catch {
    return root;
  }
}

/** If the value is an object, find the first numeric leaf (nested wrappers). */
function firstNumericLeaf(v: unknown): number | undefined {
  const n = readNumber(v);
  if (n !== undefined) return n;
  if (v && typeof v === 'object') {
    if (Array.isArray(v)) {
      for (const x of v) {
        const m = firstNumericLeaf(x);
        if (m !== undefined) return m;
      }
    } else {
      for (const x of Object.values(v as Record<string, unknown>)) {
        const m = firstNumericLeaf(x);
        if (m !== undefined) return m;
      }
    }
  }
  return undefined;
}

/**
 * Find a number anywhere under `root` for a property name (case-insensitive),
 * matching Integration Guide v1.3 fields even when nested or wrapped.
 */
function deepFindNumberForKey(root: unknown, keyAliases: string[]): number | undefined {
  const aliases = new Set(keyAliases.map((k) => k.toLowerCase()));
  let result: number | undefined;

  function walk(node: unknown): void {
    if (result !== undefined) return;
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      for (const [k, v] of Object.entries(node)) {
        if (aliases.has(k.toLowerCase())) {
          const n = readNumber(v) ?? firstNumericLeaf(v);
          if (n !== undefined) {
            result = n;
            return;
          }
        }
      }
      for (const v of Object.values(node as Record<string, unknown>)) walk(v);
    } else if (Array.isArray(node)) {
      for (const x of node) walk(x);
    }
  }

  walk(tryParseJsonString(root));
  return result;
}

function deepFindStringForKey(root: unknown, keyAliases: string[]): string | undefined {
  const aliases = new Set(keyAliases.map((k) => k.toLowerCase()));
  let result: string | undefined;

  function walk(node: unknown): void {
    if (result !== undefined) return;
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      for (const [k, v] of Object.entries(node)) {
        if (aliases.has(k.toLowerCase()) && typeof v === 'string' && v.trim()) {
          result = v.trim();
          return;
        }
      }
      for (const v of Object.values(node as Record<string, unknown>)) walk(v);
    } else if (Array.isArray(node)) {
      for (const x of node) walk(x);
    }
  }

  walk(tryParseJsonString(root));
  return result;
}

/** Pace — v1.3: average_speed_kmh, total_distance_covered */
export function summarizePaceResponse(raw: unknown): string {
  const paceScore = deepFindNumberForKey(raw, ['pace_score', 'paceScore']);
  const speed = deepFindNumberForKey(raw, [
    'average_speed_kmh',
    'averageSpeedKmh',
    'avg_speed_kmh',
    'avgSpeedKmh',
    'top_speed_kmh',
    'topSpeedKmh',
  ]);
  const distance = deepFindNumberForKey(raw, [
    'total_distance_covered',
    'totalDistanceCovered',
    'total_distance_m',
    'totalDistanceM',
  ]);
  const parts: string[] = [];
  if (paceScore != null) parts.push(`score ${paceScore}`);
  if (speed != null) parts.push(`average speed ${speed} km/h`);
  if (distance != null) parts.push(`distance ${distance} m`);
  if (parts.length) return `Pace — ${parts.join(' · ')}.`;
  if (__DEV__) console.warn('[ai] pace: expected pace_score / avg_speed_kmh / total_distance_m', raw);
  return 'Pace analysis completed.';
}

/** Passing — v1.3: completed_passes, average_score */
export function summarizePassingResponse(raw: unknown): string {
  const passes = deepFindNumberForKey(raw, ['completed_passes', 'completedPasses']);
  const score = deepFindNumberForKey(raw, ['average_score', 'averageScore']);
  if (passes != null && score != null) return `Passing — ${passes} passes · average score ${score}.`;
  if (passes != null) return `Passing — ${passes} passes.`;
  if (score != null) return `Passing — average score ${score}.`;
  return 'Passing analysis completed.';
}

/** Dribbling slalom — v1.5: count, frequency */
export function summarizeDribblingSlalomResponse(raw: unknown): string {
  const count = deepFindNumberForKey(raw, ['count']);
  const frequency = deepFindNumberForKey(raw, ['frequency']);
  if (count != null && frequency != null) return `Slalom — ${count} touches · ${frequency}/s.`;
  if (count != null) return `Slalom — ${count} touches.`;
  return 'Slalom analysis completed.';
}

/** Dribbling figure-8 — v1.5: count, frequency */
export function summarizeDribblingFigure8Response(raw: unknown): string {
  const count = deepFindNumberForKey(raw, ['count']);
  const frequency = deepFindNumberForKey(raw, ['frequency']);
  if (count != null && frequency != null) return `Figure-8 — ${count} cycles · ${frequency}/s.`;
  if (count != null) return `Figure-8 — ${count} cycles.`;
  return 'Figure-8 analysis completed.';
}

export function summarizePhysicalLine(kind: string, raw: unknown): string {
  const reps = deepFindNumberForKey(raw, ['reps']);
  const frequency = deepFindNumberForKey(raw, ['frequency', 'Frequency']);
  const jumpH = deepFindNumberForKey(raw, ['jump_height', 'jumpHeight']);
  const timeAir = deepFindNumberForKey(raw, ['time_in_air', 'timeInAir']);
  const duration = deepFindNumberForKey(raw, ['duration', 'Duration']);
  const finalClass = deepFindStringForKey(raw, ['final_class', 'finalClass']);
  const width = deepFindNumberForKey(raw, ['average_width', 'averageWidth']);

  switch (kind) {
    case 'high-knees':
    case 'burpees':
      if (reps != null && frequency != null) return `${title(kind)} — ${reps} reps · frequency ${frequency}.`;
      if (reps != null) return `${title(kind)} — ${reps} reps.`;
      break;
    case 'jump':
      if (jumpH != null && timeAir != null) return `Jump — ${jumpH} cm · ${timeAir}s in air.`;
      if (jumpH != null) return `Jump — ${jumpH} cm.`;
      break;
    case 'agility':
      if (reps != null && frequency != null && duration != null) {
        return `Agility — ${reps} reps · ${frequency}/s · ${duration}s.`;
      }
      if (reps != null && duration != null) return `Agility — ${reps} reps · ${duration}s.`;
      if (reps != null) return `Agility — ${reps} reps.`;
      break;
    case 'archetype':
      if (finalClass != null && width != null) return `Archetype — ${finalClass} · width ${width}.`;
      if (finalClass != null) return `Archetype — ${finalClass}.`;
      break;
    default:
      break;
  }
  if (__DEV__) console.warn(`[ai] physical ${kind}: partial parse`, raw);
  return `${title(kind)}: done.`;
}

function title(kind: string): string {
  const map: Record<string, string> = {
    'high-knees': 'High knees',
    jump: 'Jump',
    agility: 'Agility',
    burpees: 'Burpees',
    archetype: 'Archetype',
  };
  return map[kind] ?? kind;
}
