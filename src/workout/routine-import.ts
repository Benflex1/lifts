import { englishTranslate, type Translate } from '../i18n';
import { Exercise, Routine } from '../types';
import { ExerciseMapper, normalizeExerciseName } from '../utils/importer/exercise-mapper';
import { validateTargetReps } from './sets';

/**
 * Routine import: a small, versioned JSON format that a person or an AI agent can write by hand,
 * plus the prompt that teaches an agent to write it. The same format is what Lifts writes when it
 * exports routines, so an agent can read the current plan and return an edited one.
 *
 * ```json
 * {
 *   "format": "lifts-routines",
 *   "version": 1,
 *   "routines": [
 *     {
 *       "name": "Upper A",
 *       "folder": "Upper / Lower",
 *       "notes": "optional",
 *       "exercises": [
 *         { "exerciseId": "Triceps_Pushdown", "sets": 3, "reps": "8-12", "restSeconds": 90 },
 *         { "exercise": "Butterfly", "sets": 2, "reps": "12-15", "superset": "A" }
 *       ]
 *     }
 *   ]
 * }
 * ```
 */
export const ROUTINE_IMPORT_FORMAT = 'lifts-routines';
export const ROUTINE_IMPORT_VERSION = 1;

export const ROUTINE_IMPORT_LIMITS = {
  routines: 50,
  exercisesPerRoutine: 40,
  minSets: 1,
  maxSets: 20,
  maxRestSeconds: 3600,
  nameLength: 80,
  folderLength: 80,
  notesLength: 2000,
} as const;

export interface PlannedRoutineExercise {
  exerciseId: string;
  exercise: Exercise;
  targetSets: number;
  targetReps: string;
  restTimerSeconds: number;
  supersetId?: string;
}

export interface PlannedRoutine {
  name: string;
  folderName: string;
  notes: string;
  exercises: PlannedRoutineExercise[];
}

export interface RoutineImportPlan {
  routines: PlannedRoutine[];
  /** Problems that block the import; nothing is saved while any exist. */
  errors: string[];
  /** Things the import changed or guessed, shown before the person confirms. */
  warnings: string[];
}

export interface RoutineImportOptions {
  /** Rest for an exercise that names none: the app's default rest (0 is off). */
  defaultRestSeconds: number;
  /** Folder for a routine that names none. */
  defaultFolder: string;
  /** Routines already on the device, to warn about a name that would appear twice. */
  existingRoutines?: Pick<Routine, 'name' | 'folderName'>[];
  /** Makes superset IDs; injectable for tests. */
  createId?: () => string;
}

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Agents often wrap JSON in a Markdown fence or add a sentence around it; keep only the JSON. */
export function extractJsonText(text: string): string {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) return fence[1].trim();
  const start = trimmed.search(/[[{]/);
  if (start <= 0) return trimmed;
  return trimmed.slice(start);
}

function optionalString(value: unknown): string | undefined {
  if (typeof value === 'string') return value.trim() || undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

let fallbackIdCounter = 0;
function defaultCreateId(): string {
  const runtimeCrypto = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof runtimeCrypto?.randomUUID === 'function') return runtimeCrypto.randomUUID();
  fallbackIdCounter += 1;
  return `${Date.now().toString(36)}-${fallbackIdCounter}`;
}

/**
 * Resolves an exercise by ID, then by exact name, then by the CSV importer's alias and fuzzy
 * matching. A name nothing matches is an error rather than a new custom exercise, because an
 * agent that invents a name should be told so instead of filling the library with guesses.
 */
class RoutineExerciseResolver {
  private byId = new Map<string, Exercise>();
  private byName = new Map<string, Exercise>();
  private mapper: ExerciseMapper;

  constructor(exercises: Exercise[]) {
    for (const exercise of exercises) {
      this.byId.set(exercise.id, exercise);
      const key = normalizeExerciseName(exercise.name);
      if (!this.byName.has(key)) this.byName.set(key, exercise);
    }
    this.mapper = new ExerciseMapper(exercises);
  }

  resolve(
    exerciseId: string | undefined,
    name: string | undefined,
  ): { exercise: Exercise; approximate: boolean } | null {
    if (exerciseId) {
      const byId = this.byId.get(exerciseId);
      if (byId) return { exercise: byId, approximate: false };
    }
    const label = name ?? exerciseId;
    if (!label) return null;
    const exact = this.byName.get(normalizeExerciseName(label));
    if (exact) return { exercise: exact, approximate: false };
    // The mapper would invent a custom exercise for an unknown name; that counts as no match.
    const mapped = this.mapper.getOrCreateExercise(label);
    if (mapped.isNew || !this.byId.has(mapped.exercise.id)) return null;
    return { exercise: mapped.exercise, approximate: true };
  }
}

/**
 * Reads pasted text in the routine format and checks every field. The plan holds every routine
 * that is valid; `errors` lists everything wrong, so an agent can fix all of it in one go.
 */
export function planRoutineImport(
  text: string,
  exercises: Exercise[],
  options: RoutineImportOptions,
  t: Translate = englishTranslate,
): RoutineImportPlan {
  const errors: string[] = [];
  const warnings: string[] = [];
  const routines: PlannedRoutine[] = [];
  const createId = options.createId ?? defaultCreateId;

  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonText(text));
  } catch {
    return { routines, errors: [t('routines.import.errJson')], warnings };
  }

  let rawRoutines: unknown;
  if (Array.isArray(parsed)) {
    rawRoutines = parsed;
  } else if (isObject(parsed)) {
    if (parsed.format !== undefined && parsed.format !== ROUTINE_IMPORT_FORMAT) {
      errors.push(t('routines.import.errFormat', { format: String(parsed.format) }));
    }
    if (
      parsed.version !== undefined &&
      (typeof parsed.version !== 'number' || parsed.version > ROUTINE_IMPORT_VERSION)
    ) {
      errors.push(t('routines.import.errVersion', { version: String(parsed.version) }));
    }
    rawRoutines = Array.isArray(parsed.routines)
      ? parsed.routines
      : Array.isArray(parsed.exercises)
        ? [parsed]
        : undefined;
  }

  if (!Array.isArray(rawRoutines) || rawRoutines.length === 0) {
    errors.push(t('routines.import.errNoRoutines'));
    return { routines, errors, warnings };
  }
  if (rawRoutines.length > ROUTINE_IMPORT_LIMITS.routines) {
    errors.push(t('routines.import.errTooManyRoutines', { max: ROUTINE_IMPORT_LIMITS.routines }));
    return { routines, errors, warnings };
  }

  const resolver = new RoutineExerciseResolver(exercises);
  const existingKeys = new Set(
    (options.existingRoutines ?? []).map(
      routine =>
        `${(routine.folderName ?? '').trim().toLowerCase()}\u0000${routine.name.trim().toLowerCase()}`,
    ),
  );

  rawRoutines.forEach((rawRoutine, routineIndex) => {
    const where = { routine: routineIndex + 1 };
    if (!isObject(rawRoutine)) {
      errors.push(t('routines.import.errRoutineShape', where));
      return;
    }
    const routineErrorsBefore = errors.length;
    const name = optionalString(rawRoutine.name);
    const label = { ...where, name: name ?? `#${routineIndex + 1}` };
    if (!name) errors.push(t('routines.import.errRoutineName', where));
    else if (name.length > ROUTINE_IMPORT_LIMITS.nameLength) {
      errors.push(
        t('routines.import.errRoutineNameLength', {
          ...label,
          max: ROUTINE_IMPORT_LIMITS.nameLength,
        }),
      );
    }

    const folderName =
      optionalString(rawRoutine.folder ?? rawRoutine.folderName) ?? options.defaultFolder;
    if (folderName.length > ROUTINE_IMPORT_LIMITS.folderLength) {
      errors.push(
        t('routines.import.errFolderLength', { ...label, max: ROUTINE_IMPORT_LIMITS.folderLength }),
      );
    }
    const notes = optionalString(rawRoutine.notes) ?? '';
    if (notes.length > ROUTINE_IMPORT_LIMITS.notesLength) {
      errors.push(
        t('routines.import.errNotesLength', { ...label, max: ROUTINE_IMPORT_LIMITS.notesLength }),
      );
    }

    const rawExercises = rawRoutine.exercises;
    if (!Array.isArray(rawExercises) || rawExercises.length === 0) {
      errors.push(t('routines.import.errNoExercises', label));
      return;
    }
    if (rawExercises.length > ROUTINE_IMPORT_LIMITS.exercisesPerRoutine) {
      errors.push(
        t('routines.import.errTooManyExercises', {
          ...label,
          max: ROUTINE_IMPORT_LIMITS.exercisesPerRoutine,
        }),
      );
      return;
    }

    const planned: PlannedRoutineExercise[] = [];
    const supersetLabels: Array<string | undefined> = [];
    rawExercises.forEach((rawExercise, exerciseIndex) => {
      const at = { ...label, exercise: exerciseIndex + 1 };
      if (!isObject(rawExercise)) {
        errors.push(t('routines.import.errExerciseShape', at));
        return;
      }
      const exerciseId = optionalString(rawExercise.exerciseId ?? rawExercise.id);
      const exerciseName = optionalString(rawExercise.exercise ?? rawExercise.name);
      const resolved = resolver.resolve(exerciseId, exerciseName);
      if (!resolved) {
        errors.push(
          t('routines.import.errUnknownExercise', {
            ...at,
            value: exerciseName ?? exerciseId ?? '?',
          }),
        );
        return;
      }
      if (resolved.approximate) {
        warnings.push(
          t('routines.import.warnApproximate', {
            ...at,
            value: exerciseName ?? exerciseId ?? '',
            match: resolved.exercise.name,
          }),
        );
      }

      const sets = rawExercise.sets ?? rawExercise.targetSets;
      if (
        typeof sets !== 'number' ||
        !Number.isInteger(sets) ||
        sets < ROUTINE_IMPORT_LIMITS.minSets ||
        sets > ROUTINE_IMPORT_LIMITS.maxSets
      ) {
        errors.push(
          t('routines.import.errSets', {
            ...at,
            min: ROUTINE_IMPORT_LIMITS.minSets,
            max: ROUTINE_IMPORT_LIMITS.maxSets,
          }),
        );
        return;
      }

      const reps = optionalString(rawExercise.reps ?? rawExercise.targetReps);
      const repsCheck = validateTargetReps(reps, t);
      if (!reps || !repsCheck.isValid) {
        errors.push(t('routines.import.errReps', { ...at, error: repsCheck.error ?? '' }));
        return;
      }

      const rawRest = rawExercise.restSeconds ?? rawExercise.restTimerSeconds;
      let restTimerSeconds = options.defaultRestSeconds;
      if (rawRest !== undefined && rawRest !== null) {
        if (
          typeof rawRest !== 'number' ||
          !Number.isInteger(rawRest) ||
          rawRest < 0 ||
          rawRest > ROUTINE_IMPORT_LIMITS.maxRestSeconds
        ) {
          errors.push(
            t('routines.import.errRest', { ...at, max: ROUTINE_IMPORT_LIMITS.maxRestSeconds }),
          );
          return;
        }
        restTimerSeconds = rawRest;
      }

      planned.push({
        exerciseId: resolved.exercise.id,
        exercise: resolved.exercise,
        targetSets: sets,
        targetReps: reps,
        restTimerSeconds,
      });
      supersetLabels.push(optionalString(rawExercise.superset)?.toUpperCase());
    });

    if (errors.length > routineErrorsBefore) return;

    // A superset label links the exercises that share it; a label on one exercise links nothing.
    const counts = new Map<string, number>();
    for (const supersetLabel of supersetLabels) {
      if (supersetLabel) counts.set(supersetLabel, (counts.get(supersetLabel) ?? 0) + 1);
    }
    const ids = new Map<string, string>();
    planned.forEach((exercise, index) => {
      const supersetLabel = supersetLabels[index];
      if (!supersetLabel) return;
      if ((counts.get(supersetLabel) ?? 0) < 2) {
        warnings.push(
          t('routines.import.warnSupersetAlone', { ...label, superset: supersetLabel }),
        );
        counts.set(supersetLabel, 0);
        return;
      }
      if (!ids.has(supersetLabel)) ids.set(supersetLabel, `ss-${createId()}`);
      exercise.supersetId = ids.get(supersetLabel);
    });

    const key = `${folderName.trim().toLowerCase()}\u0000${name!.trim().toLowerCase()}`;
    if (existingKeys.has(key)) {
      warnings.push(t('routines.import.warnDuplicate', { name: name!, folder: folderName }));
    }
    existingKeys.add(key);
    routines.push({ name: name!, folderName, notes, exercises: planned });
  });

  return { routines: errors.length > 0 ? [] : routines, errors, warnings };
}

/** The given routines in the import format, so an agent can read and rewrite the current plan. */
export function serializeRoutinesForImport(
  routines: Array<Pick<Routine, 'name' | 'folderName' | 'notes' | 'exercises'>>,
): string {
  return JSON.stringify(
    {
      format: ROUTINE_IMPORT_FORMAT,
      version: ROUTINE_IMPORT_VERSION,
      routines: routines.map(routine => {
        const labels = new Map<string, string>();
        return {
          name: routine.name,
          ...(routine.folderName ? { folder: routine.folderName } : {}),
          ...(routine.notes ? { notes: routine.notes } : {}),
          exercises: [...routine.exercises]
            .sort((a, b) => a.orderIndex - b.orderIndex)
            .map(item => {
              let superset: string | undefined;
              if (item.supersetId) {
                if (!labels.has(item.supersetId)) {
                  labels.set(item.supersetId, String.fromCharCode(65 + (labels.size % 26)));
                }
                superset = labels.get(item.supersetId);
              }
              return {
                exerciseId: item.exerciseId,
                exercise: item.exercise.name,
                sets: item.targetSets,
                reps: item.targetReps,
                restSeconds: item.restTimerSeconds,
                ...(superset ? { superset } : {}),
              };
            }),
        };
      }),
    },
    null,
    2,
  );
}

export interface RoutinePromptInput {
  exercises: Exercise[];
  /** Exercises the lifter has logged, most used first; the agent is told to prefer them. */
  usedExerciseIds?: string[];
  /** The current routines, so the agent can build on them. */
  currentRoutines?: Array<Pick<Routine, 'name' | 'folderName' | 'notes' | 'exercises'>>;
}

function exerciseLine(exercise: Exercise): string {
  const muscles = exercise.primaryMuscles?.length ? `; ${exercise.primaryMuscles.join(', ')}` : '';
  return `- ${exercise.id}: ${exercise.name} [${exercise.equipment || 'other'}${muscles}]`;
}

/**
 * The prompt a person pastes into an AI agent, followed by what they want. It is written in
 * English because it is a file-format specification; the agent is told to name routines in the
 * language the person writes in. The exercise list is the person's own library, custom exercises
 * included, so every ID in it imports.
 */
export function buildRoutineImportPrompt(input: RoutinePromptInput): string {
  const byId = new Map(input.exercises.map(exercise => [exercise.id, exercise]));
  const used = (input.usedExerciseIds ?? [])
    .map(id => byId.get(id))
    .filter((exercise): exercise is Exercise => exercise !== undefined);
  const usedIds = new Set(used.map(exercise => exercise.id));
  const rest = input.exercises
    .filter(exercise => !usedIds.has(exercise.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  const sections = [
    'You are writing a training plan for the Lifts workout app. After this prompt I describe what I want.',
    'Reply with exactly one JSON object in the format below and nothing else: no Markdown, no comments. Lifts imports it as routines.',
    '',
    '## Format',
    '```json',
    JSON.stringify(
      {
        format: ROUTINE_IMPORT_FORMAT,
        version: ROUTINE_IMPORT_VERSION,
        routines: [
          {
            name: 'Upper A',
            folder: 'Upper / Lower',
            notes: 'Optional notes for the whole routine',
            exercises: [
              { exerciseId: 'Triceps_Pushdown', sets: 3, reps: '8-12', restSeconds: 90 },
              { exerciseId: 'Butterfly', sets: 2, reps: '12-15', restSeconds: 60, superset: 'A' },
              {
                exerciseId: 'Reverse_Machine_Flyes',
                sets: 2,
                reps: '12-15',
                restSeconds: 60,
                superset: 'A',
              },
            ],
          },
        ],
      },
      null,
      2,
    ),
    '```',
    '',
    '## Rules',
    `- "format" is "${ROUTINE_IMPORT_FORMAT}" and "version" is ${ROUTINE_IMPORT_VERSION}.`,
    `- "routines": 1 to ${ROUTINE_IMPORT_LIMITS.routines} routines. Each needs a "name" (at most ${ROUTINE_IMPORT_LIMITS.nameLength} characters) and 1 to ${ROUTINE_IMPORT_LIMITS.exercisesPerRoutine} "exercises", in the order they are done.`,
    '- "folder" groups routines, e.g. one folder per program. Optional.',
    '- "exerciseId" must be copied exactly from the exercise list below. Never invent an ID; if nothing fits, pick the closest listed exercise.',
    `- "sets" is a whole number from ${ROUTINE_IMPORT_LIMITS.minSets} to ${ROUTINE_IMPORT_LIMITS.maxSets} (working sets).`,
    '- "reps" is a string: a number ("10"), a range ("8-12"), one target per set ("10, 8, 6") or "AMRAP". Rep targets go from 1 to 100.',
    `- "restSeconds" is a whole number from 0 to ${ROUTINE_IMPORT_LIMITS.maxRestSeconds}; 0 turns the rest timer off. Optional.`,
    '- "superset" is a short letter. Exercises with the same letter in one routine are done as a superset; use it on two or more exercises. Optional.',
    '- Weights are not part of a routine: Lifts suggests them from my own history at each gym.',
    '- Name routines and folders in the language I write in.',
    '',
  ];

  if (input.currentRoutines && input.currentRoutines.length > 0) {
    sections.push(
      '## My current routines',
      'In the same format. Build on them when I ask for changes; return complete routines, not a diff.',
      '```json',
      serializeRoutinesForImport(input.currentRoutines),
      '```',
      '',
    );
  }

  if (used.length > 0) {
    sections.push(
      '## Exercises I already do (prefer these; my gyms have the equipment)',
      ...used.map(exerciseLine),
      '',
    );
  }

  sections.push(
    '## Exercise list (exerciseId: name [equipment; primary muscles])',
    ...rest.map(exerciseLine),
  );
  return `${sections.join('\n')}\n`;
}

export type SaveRoutineFn = (
  name: string,
  folderName: string,
  exercises: {
    exerciseId: string;
    targetSets: number;
    targetReps: string;
    restTimerSeconds: number;
    supersetId?: string;
  }[],
  notes?: string,
) => Promise<string>;

/**
 * Saves planned routines one by one, in file order. Returns how many were saved before a failure,
 * with the error, so the screen can say which part was added.
 */
export async function saveRoutineImportPlan(
  plan: Pick<RoutineImportPlan, 'routines'>,
  saveRoutine: SaveRoutineFn,
): Promise<{ saved: number; error?: unknown }> {
  let saved = 0;
  for (const routine of plan.routines) {
    try {
      await saveRoutine(
        routine.name,
        routine.folderName,
        routine.exercises.map(item => ({
          exerciseId: item.exerciseId,
          targetSets: item.targetSets,
          targetReps: item.targetReps,
          restTimerSeconds: item.restTimerSeconds,
          ...(item.supersetId ? { supersetId: item.supersetId } : {}),
        })),
        routine.notes,
      );
      saved += 1;
    } catch (error) {
      return { saved, error };
    }
  }
  return { saved };
}

/** The exercise IDs the lifter uses most, for the prompt's "already do" list. */
export function mostUsedExerciseIds(
  usage: Record<string, { count: number; lastUsedAt: string }>,
  limit = 60,
): string[] {
  return Object.entries(usage)
    .sort(([, a], [, b]) => b.count - a.count || b.lastUsedAt.localeCompare(a.lastUsedAt))
    .slice(0, limit)
    .map(([id]) => id);
}
