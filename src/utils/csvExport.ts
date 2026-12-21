import type { Gym, SetType, Workout } from '../types';
import { kgToDisplay, type WeightUnit } from './units';

/** The Strong column set; `detectTrackerFormat` recognises it, so Lifts can re-import its own export. */
export const CSV_EXPORT_HEADER =
  'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Weight Unit,Reps,RPE,Distance,Distance Unit,Seconds,Notes,Workout Notes,Set Type,Gym,Exercise ID,Equipment,Primary Muscles'; // i18n-ignore: CSV column names, a file format the importer and other apps read back

/** The importer's `normalizeSetType` spelling for every set type. */
const CSV_SET_TYPE: Record<SetType, string> = {
  normal: 'normal',
  warmup: 'warmup',
  drop: 'drop',
  failure: 'failure',
};

const pad = (value: number): string => String(value).padStart(2, '0');

/** Local date as YYYY-MM-DD. */
function localDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** `lifts-workouts-YYYY-MM-DD.csv` for the local date of `now`. */
export function csvExportFilename(now: Date): string {
  return `lifts-workouts-${localDate(now)}.csv`;
}

/** Local `YYYY-MM-DD HH:MM:SS`, which the importer reads back as the same local instant. */
function localDateTime(iso: string): string {
  const date = new Date(iso);
  return `${localDate(date)} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Strong-style duration such as `1h 10m` or `45s`, as the importer's duration parser reads it. */
export function formatCsvDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (rest > 0 || parts.length === 0) parts.push(`${rest}s`);
  return parts.join(' ');
}

/** Quotes a field that holds a comma, quote or line break, or that starts or ends with a space. */
function csvField(value: string): string {
  if (/[",\r\n]/.test(value) || value.startsWith(' ') || value.endsWith(' ')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * One row per completed set of every finished workout, newest workout first, CRLF line ends and no
 * byte-order mark. Numbers use `.` and no thousands separator. Text columns are not prefixed
 * against spreadsheet formulas, because the importer would read the prefix back into the name.
 *
 * The first fifteen columns are Strong's, so other apps read the file. The trailing columns carry
 * what Strong has no column for: the gym (which the importer reads back, so machine history stays
 * apart per gym), the library exercise ID, its equipment and its primary muscles.
 */
export function buildWorkoutsCsv(workouts: Workout[], unit: WeightUnit, gyms: Gym[] = []): string {
  const gymNames = new Map(gyms.map(gym => [gym.id, gym.name]));
  const lines = [CSV_EXPORT_HEADER];
  const finished = workouts
    .filter(workout => workout.endTime)
    .sort((a, b) => Date.parse(b.startTime) - Date.parse(a.startTime));

  for (const workout of finished) {
    const date = localDateTime(workout.startTime);
    const duration = formatCsvDuration(workout.durationSeconds);
    for (const exercise of workout.exercises) {
      const completed = exercise.sets.filter(set => set.isCompleted);
      completed.forEach((set, index) => {
        const hasDistance = set.distanceM !== undefined && set.distanceM > 0;
        lines.push(
          [
            date,
            csvField(workout.name),
            duration,
            csvField(exercise.exercise.name),
            String(index + 1),
            String(kgToDisplay(set.weightKg, unit)),
            unit === 'lb' ? 'lbs' : 'kg',
            String(set.reps),
            typeof set.rpe === 'number' && Number.isFinite(set.rpe) ? String(set.rpe) : '',
            hasDistance ? String(set.distanceM) : '',
            hasDistance ? 'm' : '',
            set.durationSeconds === undefined ? '' : String(set.durationSeconds),
            csvField(exercise.notes ?? ''),
            csvField(workout.notes ?? ''),
            CSV_SET_TYPE[set.type] ?? CSV_SET_TYPE.normal,
            csvField(gymNames.get(workout.gymId) ?? ''),
            csvField(exercise.exerciseId),
            csvField(exercise.exercise.equipment ?? ''),
            csvField((exercise.exercise.primaryMuscles ?? []).join('; ')),
          ].join(','),
        );
      });
    }
  }
  return `${lines.join('\r\n')}\r\n`;
}
