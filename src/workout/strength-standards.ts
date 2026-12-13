/**
 * Personal strength standards: male reference 1RM ratios per lift, scaled to the user's body
 * weight. The reference table is the 80 kg adult male one the Progress tab always showed; there
 * is no sex setting, so only these male reference ratios exist. Pure: no store or React imports.
 */
export const REFERENCE_BODY_WEIGHT_KG = 80;

export type StrengthLevel = 'untrained' | 'beginner' | 'intermediate' | 'advanced';

export const STRENGTH_LEVELS: readonly StrengthLevel[] = [
  'untrained',
  'beginner',
  'intermediate',
  'advanced',
];

export interface LiftStandard {
  key: 'bench' | 'squat' | 'deadlift' | 'ohp';
  /** English name; screens show a translated name per `key`. */
  label: string;
  /** Bundled barbell variants of the lift (ids from the default exercise catalog). */
  exerciseIds: string[];
  /** Best 1RM divided by body weight for each level. */
  ratios: { beginner: number; intermediate: number; advanced: number };
}

export const STANDARD_LIFTS: LiftStandard[] = [
  {
    key: 'bench',
    label: 'Bench Press',
    exerciseIds: ['Barbell_Bench_Press_-_Medium_Grip', 'Bench_Press_-_Powerlifting'],
    ratios: { beginner: 60 / 80, intermediate: 100 / 80, advanced: 135 / 80 },
  },
  {
    key: 'squat',
    label: 'Barbell Squat',
    exerciseIds: ['Barbell_Full_Squat', 'Barbell_Squat'],
    ratios: { beginner: 80 / 80, intermediate: 130 / 80, advanced: 175 / 80 },
  },
  {
    key: 'deadlift',
    label: 'Deadlift',
    exerciseIds: ['Barbell_Deadlift', 'Sumo_Deadlift'],
    ratios: { beginner: 95 / 80, intermediate: 155 / 80, advanced: 210 / 80 },
  },
  {
    key: 'ohp',
    label: 'Overhead Press',
    exerciseIds: ['Barbell_Shoulder_Press', 'Standing_Military_Press'],
    ratios: { beginner: 40 / 80, intermediate: 65 / 80, advanced: 90 / 80 },
  },
];

function effectiveBodyWeightKg(bodyWeightKg: number | null): number {
  return typeof bodyWeightKg === 'number' && Number.isFinite(bodyWeightKg) && bodyWeightKg > 0
    ? bodyWeightKg
    : REFERENCE_BODY_WEIGHT_KG;
}

export function thresholdsFor(
  lift: LiftStandard,
  bodyWeightKg: number | null,
): { beginnerKg: number; intermediateKg: number; advancedKg: number } {
  const bodyWeight = effectiveBodyWeightKg(bodyWeightKg);
  return {
    beginnerKg: lift.ratios.beginner * bodyWeight,
    intermediateKg: lift.ratios.intermediate * bodyWeight,
    advancedKg: lift.ratios.advanced * bodyWeight,
  };
}

export function classifyLift(
  e1rmKg: number,
  lift: LiftStandard,
  bodyWeightKg: number | null,
): { level: StrengthLevel; ratio: number; nextLevelKg: number | null; progressToNext: number } {
  const e1rm = Number.isFinite(e1rmKg) && e1rmKg > 0 ? e1rmKg : 0;
  const bodyWeight = effectiveBodyWeightKg(bodyWeightKg);
  const { beginnerKg, intermediateKg, advancedKg } = thresholdsFor(lift, bodyWeightKg);
  const ratio = e1rm / bodyWeight;

  let level: StrengthLevel;
  let floorKg: number;
  let nextLevelKg: number | null;
  if (e1rm >= advancedKg) {
    level = 'advanced';
    floorKg = advancedKg;
    nextLevelKg = null;
  } else if (e1rm >= intermediateKg) {
    level = 'intermediate';
    floorKg = intermediateKg;
    nextLevelKg = advancedKg;
  } else if (e1rm >= beginnerKg) {
    level = 'beginner';
    floorKg = beginnerKg;
    nextLevelKg = intermediateKg;
  } else {
    level = 'untrained';
    floorKg = 0;
    nextLevelKg = beginnerKg;
  }

  const progressToNext =
    nextLevelKg === null ? 1 : Math.min(1, Math.max(0, (e1rm - floorKg) / (nextLevelKg - floorKg)));
  return { level, ratio, nextLevelKg, progressToNext };
}

/**
 * The body weight to scale by: the latest logged weigh-in while body weight tracking is on and
 * the log has a usable entry, otherwise null (the 80 kg reference).
 */
export function pickBodyWeightKg(
  entries: readonly { date: string; weightKg: number }[],
  enabled: boolean,
): number | null {
  if (!enabled) return null;
  let latest: { date: string; weightKg: number } | null = null;
  for (const entry of entries) {
    if (!Number.isFinite(entry.weightKg) || entry.weightKg <= 0) continue;
    if (latest === null || entry.date > latest.date) latest = entry;
  }
  return latest ? latest.weightKg : null;
}

/**
 * Best estimated 1RM (kg) per lift across its exercise ids, or null when none has a positive
 * value. `getBest` reads one exercise's best estimated 1RM; a rejection propagates to the caller.
 */
export async function loadBestE1rms(
  getBest: (exerciseId: string) => Promise<number>,
): Promise<Record<LiftStandard['key'], number | null>> {
  const result: Record<LiftStandard['key'], number | null> = {
    bench: null,
    squat: null,
    deadlift: null,
    ohp: null,
  };
  await Promise.all(
    STANDARD_LIFTS.map(async lift => {
      const values = await Promise.all(lift.exerciseIds.map(getBest));
      const best = Math.max(0, ...values.filter(Number.isFinite));
      result[lift.key] = best > 0 ? best : null;
    }),
  );
  return result;
}
