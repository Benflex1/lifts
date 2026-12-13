import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { ActiveExercise, Exercise, Routine, RoutineExercise, Workout } from '../../src/types';
import { WeekSnapshot } from '../../src/workout/week-summary';
import { formatWeight } from '../../src/utils/units';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = {
    id: filename,
    filename,
    loaded: true,
    exports,
  } as NodeJS.Module;
}

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;

const announcements: string[] = [];
mockModule('react-native', {
  View: 'View',
  Text: 'Text',
  TouchableOpacity: 'TouchableOpacity',
  Modal: 'Modal',
  ScrollView: 'ScrollView',
  StyleSheet: { create: (styles: unknown) => styles },
  AccessibilityInfo: {
    announceForAccessibility: (message: string) => announcements.push(message),
  },
});
mockModule('lucide-react-native', iconProxy);
mockModule('../../src/components/ui', { IconButton: 'IconButton', PRMark: 'PRMark' });
mockModule('react-native-safe-area-context', { SafeAreaView: 'SafeAreaView' });
const settingsMock = { exerciseUnits: {} as Record<string, 'kg' | 'lb'> };
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({
    unit: 'kg',
    gymTrackingEnabled: false,
    exerciseUnits: settingsMock.exerciseUnits,
  }),
});
const notices: { title: string; message: string }[] = [];
mockModule('../../src/context/DialogContext', {
  useDialog: () => ({
    notify: async (options: { title: string; message: string }) => {
      notices.push(options);
    },
  }),
});
mockModule('../../src/hooks/useModalAccessibility', { useModalAccessibility: () => null });
mockModule('../../src/components/GymPickerModal', { GymPickerModal: () => null });
mockModule('../../src/components/ConfettiCelebration', { ConfettiCelebration: () => null });
mockModule('../../src/components/WorkoutDurationModal', { WorkoutDurationModal: () => null });
mockModule('../../src/components/PRBadge', { PRBadge: () => null });
const routineDb = {
  routines: {} as Record<string, Routine | undefined>,
  loadFails: false,
  saveFails: false,
  saves: [] as unknown[][],
};
mockModule('../../src/database/db', {
  getCompletedWorkoutsForExercises: async () => ({}),
  getExerciseGymScope: async () => null,
  getRoutineById: async (id: string) => {
    if (routineDb.loadFails) throw new Error('load failed');
    return routineDb.routines[id] ?? null;
  },
  saveRoutine: async (...args: unknown[]) => {
    if (routineDb.saveFails) throw new Error('save failed');
    routineDb.saves.push(args);
    return 'r1';
  },
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Renderer = TestRenderer.ReactTestRenderer;

function render(element: React.ReactElement): Renderer {
  let renderer!: Renderer;
  act(() => {
    renderer = TestRenderer.create(element);
  });
  return renderer;
}

function textOf(node: unknown): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (node && typeof node === 'object' && 'children' in node) {
    return textOf((node as { children: unknown }).children);
  }
  return '';
}

function allTexts(renderer: Renderer): string[] {
  return renderer.root.findAllByType('Text' as any).map(inst => textOf(inst));
}

function pressByLabel(renderer: Renderer, label: string): void {
  const nodes = renderer.root.findAll(node => node.props?.accessibilityLabel === label);
  assert.ok(nodes.length > 0, `no pressable with accessibility label "${label}"`);
  act(() => {
    nodes[0].props.onPress();
  });
}

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function makeWeek(overrides: Partial<WeekSnapshot> = {}): WeekSnapshot {
  return {
    days: DAY_LABELS.map((label, index) => ({
      label,
      dateKey: `2024-06-1${index}`,
      trained: index === 0,
      isToday: index === 1,
      isFuture: false,
    })),
    workouts: 3,
    volumeKg: 2500,
    durationSeconds: 5400,
    streakWeeks: 4,
    ...overrides,
  };
}

function makeExercise(id: string, name: string): Exercise {
  return {
    id,
    name,
    category: 'strength',
    equipment: 'barbell',
    primaryMuscles: ['chest'],
  };
}

function makeRoutineExercise(
  id: string,
  name: string,
  overrides: Partial<RoutineExercise> = {},
): RoutineExercise {
  return {
    id,
    exerciseId: `ex-${id}`,
    exercise: makeExercise(`ex-${id}`, name),
    orderIndex: 0,
    targetSets: 3,
    targetReps: '8-12',
    restTimerSeconds: 90,
    ...overrides,
  };
}

function makeRoutine(id: string, name: string, overrides: Partial<Routine> = {}): Routine {
  return {
    id,
    name,
    exercises: [],
    createdAt: '2024-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('WeekSummaryCard renders the streak, day dots, and stats', async () => {
  const { WeekSummaryCard } = await import('../../src/screens/workout/WeekSummaryCard');

  const renderer = render(React.createElement(WeekSummaryCard, { week: makeWeek(), unit: 'kg' }));
  const texts = allTexts(renderer);

  assert.ok(texts.includes('This week'));
  assert.ok(texts.includes('4 week streak'));
  assert.ok(texts.includes('3'), 'shows the workout count');
  assert.ok(texts.includes('workouts'));
  assert.ok(texts.includes(formatWeight(2500, 'kg')), 'shows the volume');
  assert.ok(texts.includes('volume'));
  assert.ok(texts.includes('1.5h'), 'shows the trained time');
  assert.ok(texts.includes('trained'));
  assert.equal(renderer.root.findAllByType('Check' as any).length, 1, 'marks the trained day');
});

test('WeekSummaryCard uses singular labels and drops the streak pill for the first week', async () => {
  const { WeekSummaryCard } = await import('../../src/screens/workout/WeekSummaryCard');

  const renderer = render(
    React.createElement(WeekSummaryCard, {
      week: makeWeek({ workouts: 1, streakWeeks: 1 }),
      unit: 'kg',
    }),
  );
  const texts = allTexts(renderer);

  assert.ok(texts.includes('workout'));
  assert.ok(!texts.includes('workouts'));
  assert.ok(!texts.some(text => text.includes('week streak')));
});

test('RoutineCard renders the summary tags and forwards its actions', async () => {
  const { RoutineCard } = await import('../../src/screens/workout/RoutineCard');

  const events: string[] = [];
  const routine = makeRoutine('r1', 'Push Day', {
    folderName: 'Push',
    exercises: [
      makeRoutineExercise('re1', 'Bench Press', { supersetId: 'ss1', targetSets: 3 }),
      makeRoutineExercise('re2', 'Incline Press', { supersetId: 'ss1', targetSets: 4 }),
    ],
  });

  const renderer = render(
    React.createElement(RoutineCard, {
      routine,
      showFolderTag: true,
      onOpenMenu: (r: Routine) => events.push(`menu:${r.id}`),
      onStart: (r: Routine) => events.push(`start:${r.id}`),
    }),
  );
  const texts = allTexts(renderer);

  assert.ok(texts.includes('Push Day'));
  assert.ok(texts.includes('2 exercises · 7 sets'));
  assert.ok(texts.includes('Push'), 'shows the folder tag');
  assert.ok(texts.includes('Supersets'), 'shows the superset tag');
  assert.ok(texts.includes('Bench Press · Incline Press'), 'shows the exercise preview');

  pressByLabel(renderer, 'Start Push Day');
  pressByLabel(renderer, 'Push Day options');
  assert.deepEqual(events, ['start:r1', 'menu:r1']);
});

test('RoutineCard hides the folder tag outside All and pluralizes one exercise', async () => {
  const { RoutineCard } = await import('../../src/screens/workout/RoutineCard');

  const routine = makeRoutine('r2', 'Accessory', {
    folderName: 'Push',
    exercises: [makeRoutineExercise('re3', 'Curl', { targetSets: 3 })],
  });

  const renderer = render(
    React.createElement(RoutineCard, {
      routine,
      showFolderTag: false,
      onOpenMenu: () => {},
      onStart: () => {},
    }),
  );
  const texts = allTexts(renderer);

  assert.ok(texts.includes('1 exercise · 3 sets'));
  assert.ok(!texts.includes('Push'), 'hides the folder tag outside the All view');
  assert.ok(!texts.includes('Supersets'));
});

function summaryWorkout(id: string, routineId: string | undefined, sets: number): Workout {
  const exercise: Exercise = {
    id: 'e1',
    name: 'Bench',
    category: 'Chest',
    equipment: 'Barbell',
    primaryMuscles: ['Chest'],
  };
  const active: ActiveExercise = {
    id: 'ae1',
    exerciseId: 'e1',
    exercise,
    restTimerSeconds: 90,
    sets: Array.from({ length: sets }, (_, i) => ({
      id: `s${i}`,
      setNumber: i + 1,
      type: 'normal' as const,
      weightKg: 50,
      reps: 8,
      isCompleted: true,
    })),
  };
  return {
    id,
    name: 'Push',
    routineId,
    gymId: 'g1',
    startTime: '2026-12-01T10:00:00.000Z',
    durationSeconds: 3600,
    totalVolumeKg: 1200,
    exercises: [active],
  };
}

async function renderSummary(workout: Workout): Promise<Renderer> {
  const { WorkoutSummaryModal } = await import('../../src/components/WorkoutSummaryModal');
  const props = {
    workout,
    visible: true,
    gyms: [],
    onUpdate: async () => {},
    onDismiss: () => {},
  };
  let renderer!: Renderer;
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(WorkoutSummaryModal, props));
    await new Promise(resolve => setImmediate(resolve));
  });
  return renderer;
}

const flushAsync = () => act(async () => new Promise<void>(resolve => setImmediate(resolve)));

function resetRoutineDb(): void {
  routineDb.routines = {
    r1: {
      id: 'r1',
      name: 'Push Day',
      folderName: 'Upper',
      notes: 'Keep elbows in',
      createdAt: '2026-01-01T00:00:00.000Z',
      exercises: [makeRoutineExercise('re1', 'Bench', { exerciseId: 'e1', targetSets: 3 })],
    },
  };
  routineDb.loadFails = false;
  routineDb.saveFails = false;
  routineDb.saves = [];
  notices.length = 0;
  announcements.length = 0;
}

test('the summary offers Update routine for a changed workout and saves everything else unchanged', async () => {
  resetRoutineDb();
  const renderer = await renderSummary(summaryWorkout('w1', 'r1', 4));
  assert.ok(allTexts(renderer).includes('You changed this workout'));

  pressByLabel(renderer, 'Update routine');
  pressByLabel(renderer, 'Update routine'); // double press while in flight
  await flushAsync();

  assert.equal(routineDb.saves.length, 1);
  const [name, folder, rows, notes, id] = routineDb.saves[0] as [
    string,
    string,
    { targetSets: number }[],
    string,
    string,
  ];
  assert.deepEqual([name, folder, notes, id], ['Push Day', 'Upper', 'Keep elbows in', 'r1']);
  assert.equal(rows[0].targetSets, 4);
  const texts = allTexts(renderer);
  assert.ok(texts.includes('Routine updated'));
  assert.ok(!texts.includes('Update routine'));
  const status = renderer.root
    .findAllByType('Text' as any)
    .find(node => textOf(node) === 'Routine updated');
  assert.equal(status?.props.accessibilityLiveRegion, 'polite');
  assert.deepEqual(announcements, ['Routine updated']);
});

test('the summary shows no card when the workout matches, has no routine or the routine is gone', async () => {
  resetRoutineDb();
  for (const w of [
    summaryWorkout('w2', 'r1', 3),
    summaryWorkout('w3', undefined, 4),
    summaryWorkout('w4', 'missing', 4),
  ]) {
    const texts = allTexts(await renderSummary(w));
    assert.ok(!texts.includes('You changed this workout'), w.id);
  }
});

test('a routine load failure hides the card without a dialog', async () => {
  resetRoutineDb();
  routineDb.loadFails = true;
  const renderer = await renderSummary(summaryWorkout('w5', 'r1', 4));
  assert.ok(!allTexts(renderer).includes('Update routine'));
  assert.equal(notices.length, 0);
});

test('a failed save notifies, keeps the button and allows a retry', async () => {
  resetRoutineDb();
  routineDb.saveFails = true;
  const renderer = await renderSummary(summaryWorkout('w6', 'r1', 4));
  pressByLabel(renderer, 'Update routine');
  await flushAsync();
  assert.equal(notices.length, 1);
  assert.ok(allTexts(renderer).includes('Update routine'));
  assert.ok(!allTexts(renderer).includes('Routine updated'));
  assert.deepEqual(announcements, []);

  routineDb.saveFails = false;
  pressByLabel(renderer, 'Update routine');
  await flushAsync();
  assert.equal(routineDb.saves.length, 1);
});

test('the updated state does not leak into the next workout shown by the same modal', async () => {
  resetRoutineDb();
  const { WorkoutSummaryModal } = await import('../../src/components/WorkoutSummaryModal');
  const element = (w: Workout) =>
    React.createElement(WorkoutSummaryModal, {
      workout: w,
      visible: true,
      gyms: [],
      onUpdate: async () => {},
      onDismiss: () => {},
    });
  let renderer!: Renderer;
  await act(async () => {
    renderer = TestRenderer.create(element(summaryWorkout('w7', 'r1', 4)));
    await new Promise(resolve => setImmediate(resolve));
  });
  pressByLabel(renderer, 'Update routine');
  await flushAsync();
  assert.ok(allTexts(renderer).includes('Routine updated'));

  await act(async () => {
    renderer.update(element(summaryWorkout('w8', 'r1', 5)));
    await new Promise(resolve => setImmediate(resolve));
  });
  const texts = allTexts(renderer);
  assert.ok(!texts.includes('Routine updated'));
  assert.ok(texts.includes('Update routine'));
});

test('the summary shows an lb exercise in lb while the workout volume stays in the app unit', async () => {
  resetRoutineDb();
  settingsMock.exerciseUnits = { e1: 'lb' };
  try {
    const renderer = await renderSummary(summaryWorkout('w9', undefined, 2));
    const texts = allTexts(renderer);
    assert.ok(texts.includes('1200 kg'), 'volume stays in the app unit');
    assert.ok(
      texts.some(text => text.includes('Top: 110.2 lb')),
      `top set in lb, got ${JSON.stringify(texts)}`,
    );
    assert.ok(!texts.some(text => text.includes('Top: 50 kg')));
    const prLines = texts.filter(text => text.includes(' × 8 · '));
    assert.ok(prLines.length > 0, 'the workout has PR lines');
    for (const line of prLines) {
      assert.ok(line.startsWith('110.2 lb × 8'), `PR line in lb: ${line}`);
    }
  } finally {
    settingsMock.exerciseUnits = {};
  }
});

test('the summary reads German: title, duration and the routine offer', async () => {
  resetRoutineDb();
  const { WorkoutSummaryModal } = await import('../../src/components/WorkoutSummaryModal');
  const { I18nProvider } = await import('../../src/i18n');
  let renderer!: Renderer;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(I18nProvider, {
        initialLocale: 'de',
        deviceTags: [],
        children: React.createElement(WorkoutSummaryModal, {
          workout: summaryWorkout('w1', 'r1', 4),
          visible: true,
          gyms: [],
          onUpdate: async () => {},
          onDismiss: () => {},
        }),
      }),
    );
    await new Promise(resolve => setImmediate(resolve));
  });
  const texts = allTexts(renderer);
  assert.ok(texts.includes('Training abgeschlossen!'));
  assert.ok(texts.includes('1 Std. 0 Min.'));
  assert.ok(texts.includes('Dauer'));
  assert.ok(texts.includes('Du hast dieses Training geändert'));
  assert.ok(texts.includes('Übungsübersicht'));
  assert.ok(texts.includes('Fertig'));
});

test('in German a failed gym change on the summary leads with a German sentence', async () => {
  resetRoutineDb();
  const { WorkoutSummaryModal } = await import('../../src/components/WorkoutSummaryModal');
  const { I18nProvider, translate } = await import('../../src/i18n');
  let renderer!: Renderer;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(I18nProvider, {
        initialLocale: 'de',
        deviceTags: [],
        children: React.createElement(WorkoutSummaryModal, {
          workout: summaryWorkout('w1', 'r1', 4),
          visible: true,
          gyms: [],
          onUpdate: async () => {
            throw new Error('Workout w1 does not exist.');
          },
          onDismiss: () => {},
        }),
      }),
    );
    await new Promise(resolve => setImmediate(resolve));
  });
  const picker = renderer.root.find(
    node => typeof node.props.onSelect === 'function' && Array.isArray(node.props.gyms),
  );
  await act(async () => {
    await assert.rejects(picker.props.onSelect('g2'), /does not exist/);
  });
  assert.deepEqual(notices, [
    {
      title: translate('de', 'summary.gymError'),
      message: `${translate('de', 'summary.gymErrorMessage')}\nWorkout w1 does not exist.`,
    },
  ]);
});
