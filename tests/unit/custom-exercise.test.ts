import assert from 'node:assert/strict';
import test, { before, beforeEach, describe, it } from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { Exercise } from '../../src/types';
import {
  CUSTOM_EQUIPMENT_OPTIONS,
  CUSTOM_MUSCLE_OPTIONS,
  customExerciseDefaults,
  EQUIPMENT_LIST,
  MUSCLE_GROUPS,
  resolveCustomEquipment,
  resolveCustomMuscle,
} from '../../src/workout/exercise-options';

function mockModule(specifier: string, exports: Record<string, unknown>): void {
  const filename = require.resolve(specifier);
  require.cache[filename] = {
    id: filename,
    filename,
    loaded: true,
    exports,
  } as NodeJS.Module;
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

mockModule('react-native', {
  Modal: 'Modal',
  View: 'View',
  Text: 'Text',
  TextInput: 'TextInput',
  TouchableOpacity: 'TouchableOpacity',
  StyleSheet: { create: (styles: unknown) => styles },
  Platform: {
    OS: 'web',
    select: (options: Record<string, unknown>) => options.web ?? options.default,
  },
});

const iconProxy = new Proxy({}, { get: (_target, name) => name }) as Record<string, unknown>;
mockModule('lucide-react-native', iconProxy);
mockModule('../../src/components/ui', { AppTouchable: 'TouchableOpacity' });

interface CustomExercisePayload {
  name: string;
  category: string;
  equipment: string;
  primaryMuscles: string[];
}

const deleteState = {
  confirmAnswer: true,
  confirmCalls: [] as Array<{ title: string; message: string; destructive?: boolean }>,
  deleteResult: { deleted: true } as
    { deleted: true } | { deleted: false; workouts: number; routines: number; drafts: number },
  deleteError: null as Error | null,
  deleteGate: null as Promise<void> | null,
  forgotten: [] as string[],
  forgetError: null as Error | null,
  deleteCalls: [] as string[],
};

mockModule('../../src/context/DialogContext', {
  useDialog: () => ({
    confirm: async (options: { title: string; message: string; destructive?: boolean }) => {
      deleteState.confirmCalls.push(options);
      return deleteState.confirmAnswer;
    },
    notify: async () => {},
  }),
});
mockModule('../../src/context/SettingsContext', {
  useSettings: () => ({
    forgetExercise: async (id: string) => {
      deleteState.forgotten.push(id);
      if (deleteState.forgetError) throw deleteState.forgetError;
    },
  }),
});

const dbCalls = {
  create: [] as CustomExercisePayload[],
  update: [] as Array<{ id: string; payload: CustomExercisePayload }>,
};

mockModule('../../src/database/db', {
  createCustomExercise: async (payload: CustomExercisePayload) => {
    dbCalls.create.push(payload);
    return { ...payload, id: 'custom-created' };
  },
  updateCustomExercise: async (id: string, payload: CustomExercisePayload) => {
    dbCalls.update.push({ id, payload });
    return { ...payload, id };
  },
  deleteCustomExercise: async (id: string) => {
    deleteState.deleteCalls.push(id);
    if (deleteState.deleteGate) await deleteState.deleteGate;
    if (deleteState.deleteError) throw deleteState.deleteError;
    return deleteState.deleteResult;
  },
});

let CustomExerciseModal: typeof import('../../src/components/CustomExerciseModal').CustomExerciseModal;

before(async () => {
  ({ CustomExerciseModal } = await import('../../src/components/CustomExerciseModal'));
});

async function flush(): Promise<void> {
  await new Promise(resolve => setImmediate(resolve));
}

interface ModalResult {
  renderer: TestRenderer.ReactTestRenderer;
  saved: Array<{ exercise: Exercise; mode: string }>;
  closed: () => number;
}

async function renderModal(exercise: Exercise | null, allowDelete = false): Promise<ModalResult> {
  const saved: Array<{ exercise: Exercise; mode: string }> = [];
  let closedCount = 0;
  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(
      React.createElement(CustomExerciseModal, {
        visible: true,
        exercise,
        allowDelete,
        onClose: () => {
          closedCount += 1;
        },
        onSaved: (savedExercise: Exercise, mode: string) => {
          saved.push({ exercise: savedExercise, mode });
        },
      }),
    );
    await flush();
  });
  return { renderer, saved, closed: () => closedCount };
}

test('shared filter lists and resolvers keep the screen and picker in sync', () => {
  assert.equal(MUSCLE_GROUPS[0], 'All');
  assert.equal(EQUIPMENT_LIST[0], 'All');
  assert.ok(!CUSTOM_MUSCLE_OPTIONS.includes('All'));
  assert.ok(!CUSTOM_EQUIPMENT_OPTIONS.includes('All'));

  assert.equal(resolveCustomMuscle('lats'), 'Back');
  assert.equal(resolveCustomMuscle('QUADRICEPS'), 'Quadriceps');
  assert.equal(resolveCustomMuscle('unknown muscle'), 'Chest');

  assert.equal(resolveCustomEquipment('smith machine'), 'Machine');
  assert.equal(resolveCustomEquipment('kettlebells'), 'Dumbbell');
  assert.equal(resolveCustomEquipment('resistance band'), 'Cable');
  assert.equal(resolveCustomEquipment('body weight'), 'Bodyweight');
  assert.equal(resolveCustomEquipment('unknown gear'), 'Barbell');
});

test('customExerciseDefaults prefills from an existing exercise', () => {
  assert.deepEqual(customExerciseDefaults(null), {
    name: '',
    muscle: 'Chest',
    equipment: 'Barbell',
  });
  assert.deepEqual(
    customExerciseDefaults({
      id: 'e-lat',
      name: 'Lat Pulldown',
      category: 'back',
      equipment: 'bands',
      primaryMuscles: ['lats'],
    }),
    { name: 'Lat Pulldown', muscle: 'Back', equipment: 'Cable' },
  );
});

test('CustomExerciseModal creates a custom exercise with normalized options', async () => {
  dbCalls.create.length = 0;
  dbCalls.update.length = 0;
  const { renderer, saved, closed } = await renderModal(null);

  const input = renderer.root.findByProps({ testID: 'custom-exercise-name' });
  await act(async () => {
    input.props.onChangeText('  Weighted Dip  ');
  });
  await act(async () => {
    renderer.root.findByProps({ testID: 'custom-muscle-triceps' }).props.onPress();
  });
  await act(async () => {
    renderer.root.findByProps({ testID: 'custom-equipment-bodyweight' }).props.onPress();
  });
  await act(async () => {
    renderer.root.findByProps({ testID: 'custom-exercise-save' }).props.onPress();
    await flush();
  });

  assert.equal(dbCalls.create.length, 1);
  assert.deepEqual(dbCalls.create[0], {
    name: 'Weighted Dip',
    category: 'strength',
    equipment: 'bodyweight',
    primaryMuscles: ['triceps'],
  });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].mode, 'created');
  assert.equal(saved[0].exercise.id, 'custom-created');
  assert.equal(closed(), 1);
});

test('CustomExerciseModal edits an exercise and resolves stored aliases', async () => {
  dbCalls.create.length = 0;
  dbCalls.update.length = 0;
  const exercise: Exercise = {
    id: 'e-cable-row',
    name: 'Cable Row',
    category: 'back',
    equipment: 'bands',
    primaryMuscles: ['lats'],
  };
  const { renderer, saved, closed } = await renderModal(exercise);

  const input = renderer.root.findByProps({ testID: 'custom-exercise-name' });
  assert.equal(input.props.value, 'Cable Row');

  await act(async () => {
    renderer.root.findByProps({ testID: 'custom-exercise-save' }).props.onPress();
    await flush();
  });

  assert.equal(dbCalls.update.length, 1);
  assert.deepEqual(dbCalls.update[0], {
    id: 'e-cable-row',
    payload: {
      name: 'Cable Row',
      category: 'back',
      equipment: 'cable',
      primaryMuscles: ['back'],
    },
  });
  assert.equal(saved.length, 1);
  assert.equal(saved[0].mode, 'updated');
  assert.equal(closed(), 1);
});

test('CustomExerciseModal ignores saves with an empty name', async () => {
  dbCalls.create.length = 0;
  dbCalls.update.length = 0;
  const { renderer, saved, closed } = await renderModal(null);

  await act(async () => {
    renderer.root.findByProps({ testID: 'custom-exercise-save' }).props.onPress();
    await flush();
  });

  assert.equal(dbCalls.create.length, 0);
  assert.equal(dbCalls.update.length, 0);
  assert.equal(saved.length, 0);
  assert.equal(closed(), 0);
});

describe('CustomExerciseModal delete', () => {
  const custom: Exercise = {
    id: 'custom-1',
    name: 'Zercher Squat',
    category: 'strength',
    equipment: 'barbell',
    primaryMuscles: ['quadriceps'],
    isCustom: true,
  };

  beforeEach(() => {
    deleteState.confirmAnswer = true;
    deleteState.confirmCalls.length = 0;
    deleteState.deleteResult = { deleted: true };
    deleteState.deleteError = null;
    deleteState.deleteGate = null;
    deleteState.forgotten.length = 0;
    deleteState.forgetError = null;
    deleteState.deleteCalls.length = 0;
  });

  const press = async (renderer: TestRenderer.ReactTestRenderer) => {
    await act(async () => {
      renderer.root.findByProps({ testID: 'custom-exercise-delete' }).props.onPress();
      await flush();
    });
  };
  const notice = (renderer: TestRenderer.ReactTestRenderer) =>
    renderer.root.findAllByProps({ testID: 'custom-exercise-delete-notice' })[0]?.props.children;

  it('shows no delete button while creating', async () => {
    const { renderer } = await renderModal(null);
    assert.equal(renderer.root.findAllByProps({ testID: 'custom-exercise-delete' }).length, 0);
  });

  it('hides the delete button while editing unless delete is allowed', async () => {
    const { renderer } = await renderModal(custom);
    assert.equal(renderer.root.findAllByProps({ testID: 'custom-exercise-delete' }).length, 0);
    assert.equal(renderer.root.findAllByProps({ testID: 'custom-exercise-save' }).length, 1);
  });

  it('disables save while a delete is in flight', async () => {
    let release!: () => void;
    deleteState.deleteGate = new Promise<void>(resolve => (release = resolve));
    const { renderer } = await renderModal(custom, true);
    await act(async () => {
      renderer.root.findByProps({ testID: 'custom-exercise-delete' }).props.onPress();
      await flush();
    });
    assert.equal(
      renderer.root.findByProps({ testID: 'custom-exercise-save' }).props.disabled,
      true,
    );
    await act(async () => {
      release();
      await flush();
    });
  });

  it('shows an accessible destructive delete button while editing', async () => {
    const { renderer } = await renderModal(custom, true);
    const button = renderer.root.findByProps({ testID: 'custom-exercise-delete' });
    assert.equal(button.props.accessibilityRole, 'button');
    assert.equal(button.props.accessibilityLabel, 'Delete exercise');
    const style = StyleSheetFlatten(button.props.style);
    assert.ok((style.minHeight as number) >= 44);
  });

  it('does nothing when the confirmation is declined', async () => {
    deleteState.confirmAnswer = false;
    const { renderer, saved, closed } = await renderModal(custom, true);
    await press(renderer);
    assert.equal(deleteState.confirmCalls.length, 1);
    assert.equal(deleteState.confirmCalls[0].destructive, true);
    assert.match(deleteState.confirmCalls[0].message, /Zercher Squat/);
    assert.deepEqual(deleteState.deleteCalls, []);
    assert.equal(saved.length, 0);
    assert.equal(closed(), 0);
  });

  it('shows what uses the exercise and stays open when the store refuses', async () => {
    deleteState.deleteResult = { deleted: false, workouts: 3, routines: 1, drafts: 0 };
    const { renderer, saved, closed } = await renderModal(custom, true);
    await press(renderer);
    assert.equal(
      notice(renderer),
      'Used in 3 workouts and 1 routine. Move its history to another exercise from Exercise details, and remove it from routines.',
    );
    assert.deepEqual(deleteState.forgotten, []);
    assert.equal(saved.length, 0);
    assert.equal(closed(), 0);
  });

  it('shows a failure notice and stays open when the store rejects', async () => {
    deleteState.deleteError = new Error('disk full');
    const { renderer, saved, closed } = await renderModal(custom, true);
    await press(renderer);
    assert.equal(notice(renderer), 'The exercise could not be deleted. Please try again.');
    assert.deepEqual(deleteState.forgotten, []);
    assert.equal(saved.length, 0);
    assert.equal(closed(), 0);
  });

  it('forgets the exercise, reports deleted and closes after a successful delete', async () => {
    const { renderer, saved, closed } = await renderModal(custom, true);
    await press(renderer);
    assert.deepEqual(deleteState.deleteCalls, ['custom-1']);
    assert.deepEqual(deleteState.forgotten, ['custom-1']);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].mode, 'deleted');
    assert.equal(saved[0].exercise.id, 'custom-1');
    assert.equal(closed(), 1);
  });

  it('still reports the delete as done when cleaning up the settings fails', async () => {
    deleteState.forgetError = new Error('settings write failed');
    const { renderer, saved, closed } = await renderModal(custom, true);
    await press(renderer);
    assert.equal(saved[0]?.mode, 'deleted');
    assert.equal(closed(), 1);
    assert.equal(notice(renderer), undefined);
  });

  it('disables the button while the delete is in flight', async () => {
    let release!: () => void;
    deleteState.deleteGate = new Promise<void>(resolve => (release = resolve));
    const { renderer } = await renderModal(custom, true);
    await act(async () => {
      renderer.root.findByProps({ testID: 'custom-exercise-delete' }).props.onPress();
      await flush();
    });
    assert.equal(
      renderer.root.findByProps({ testID: 'custom-exercise-delete' }).props.disabled,
      true,
    );
    await act(async () => {
      release();
      await flush();
    });
    assert.deepEqual(deleteState.deleteCalls, ['custom-1']);
  });
});

function StyleSheetFlatten(style: unknown): Record<string, unknown> {
  return Object.assign({}, ...(Array.isArray(style) ? style : [style]).filter(Boolean));
}
