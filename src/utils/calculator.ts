import { PlateCalculation } from '../types';
import type { OneRmFormula } from '../workout/preferences';
import { englishTranslate, type Translate } from '../i18n';

export const LB_PLATES = [45, 35, 25, 10, 5, 2.5];
export const KG_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25];

export function calculatePlates(
  targetWeight: number,
  barWeight: number = 20,
  availablePlates: number[] = KG_PLATES,
): PlateCalculation {
  if (targetWeight <= barWeight) {
    return {
      barWeight,
      targetWeight,
      weightPerSide: 0,
      plates: [],
      remainder: 0,
    };
  }

  const weightNeeded = targetWeight - barWeight;
  let perSide = weightNeeded / 2;
  const sortedPlates = [...availablePlates].sort((a, b) => b - a);
  const resultPlates: { weight: number; count: number }[] = [];

  for (const plate of sortedPlates) {
    if (perSide >= plate) {
      const count = Math.floor(perSide / plate);
      resultPlates.push({ weight: plate, count });
      perSide = Number((perSide - count * plate).toFixed(2));
    }
  }

  return {
    barWeight,
    targetWeight,
    weightPerSide: (targetWeight - barWeight) / 2,
    plates: resultPlates,
    remainder: perSide * 2,
  };
}

export function calculate1RM(
  weight: number,
  reps: number,
): { epley: number; brzycki: number; average: number } {
  if (reps <= 1) {
    return { epley: weight, brzycki: weight, average: weight };
  }

  const epley = weight * (1 + reps / 30);
  const brzycki = reps < 37 ? weight * (36 / (37 - reps)) : epley;
  const average = Math.round((epley + brzycki) / 2);

  return {
    epley: Math.round(epley),
    brzycki: Math.round(brzycki),
    average,
  };
}

let oneRmFormula: OneRmFormula = 'average';

/** Mirrors the Settings choice so records, charts and stats estimate with the same formula. */
export function setOneRmFormula(formula: OneRmFormula): void {
  oneRmFormula = formula;
}

export function currentOneRmFormula(): OneRmFormula {
  return oneRmFormula;
}

/** Estimated 1RM in the chosen formula (the current setting unless one is passed). */
export function estimate1RM(
  weight: number,
  reps: number,
  formula: OneRmFormula = oneRmFormula,
): number {
  const all = calculate1RM(weight, reps);
  return all[formula];
}

export function formatDuration(totalSeconds: number, t: Translate = englishTranslate): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return t('common.duration.hours', { hours, minutes });
  }
  if (minutes > 0) {
    return t('common.duration.minutes', { minutes, seconds });
  }
  return t('common.duration.seconds', { seconds });
}

/** Rest-length style duration: `30s`, `2m`, `1m 30s`; never hours. */
export function formatDurationCompact(
  totalSeconds: number,
  t: Translate = englishTranslate,
): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes > 0 && seconds > 0) return t('common.duration.minutes', { minutes, seconds });
  if (minutes > 0) return t('common.duration.minutesOnly', { minutes });
  return t('common.duration.seconds', { seconds });
}

export function formatTimer(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}
