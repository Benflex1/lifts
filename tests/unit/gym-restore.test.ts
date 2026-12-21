import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { buildGymRestoreMapping, remapGymReferences } from '../../src/utils/gym-restore';
import { DataSnapshot } from '../../src/database/contract';

describe('gym restore mapping', () => {
  it('remaps colliding gym IDs across workouts, drafts, and linked scopes', () => {
    const sourceGyms = [
      {
        id: 'source-default',
        name: 'Source Default',
        color: '#3B82F6',
        isDefault: true,
        createdAt: '2026-09-10T00:00:00.000Z',
      },
      {
        id: 'gym-a',
        name: 'Imported Gym',
        color: '#10B981',
        isDefault: false,
        createdAt: '2026-09-10T00:00:00.000Z',
      },
    ];
    const destinationGyms = [
      {
        id: 'gym-default',
        name: 'Default Gym',
        color: '#3B82F6',
        isDefault: true,
        createdAt: '2026-09-10T00:00:00.000Z',
      },
      {
        id: 'gym-a',
        name: 'Different Gym',
        color: '#F59E0B',
        isDefault: false,
        createdAt: '2026-09-10T00:00:00.000Z',
      },
    ];
    const snapshot = {
      workouts: [{ id: 'w1', name: 'Workout', gymId: 'gym-a' }],
      routines: [],
      exercises: [],
      drafts: [
        {
          version: 1,
          workout: { id: 'd1', name: 'Draft', gymId: 'gym-a' },
          savedAt: '2026-09-10T00:00:00.000Z',
          revision: 1,
          restTimer: null,
        },
      ],
      settings: {},
      gyms: sourceGyms,
      exerciseGymScopes: [
        { exerciseId: 'ex1', scopeType: 'linked_group', linkedGymIds: ['source-default', 'gym-a'] },
      ],
    } as unknown as DataSnapshot;

    const mapping = buildGymRestoreMapping(sourceGyms, destinationGyms);
    const remapped = remapGymReferences(snapshot, mapping.idMap);
    const importedId = mapping.idMap.get('gym-a')!;

    assert.match(importedId, /^gym-import-restore-/);
    assert.equal(mapping.gymsToInsert.length, 1);
    assert.equal(mapping.gymsToInsert[0].id, importedId);
    assert.equal(remapped.workouts[0].gymId, importedId);
    assert.equal(remapped.drafts[0].workout.gymId, importedId);
    assert.deepEqual(remapped.exerciseGymScopes[0].linkedGymIds, ['gym-default', importedId]);
  });

  it('keeps a non-default gym on the reserved ID apart from the destination default', () => {
    const sourceGyms = [
      {
        id: 'source-default',
        name: 'Default',
        color: '#3B82F6',
        isDefault: true,
        createdAt: '2026-09-10T00:00:00.000Z',
      },
      {
        id: 'gym-default',
        name: 'Reserved',
        color: '#10B981',
        isDefault: false,
        createdAt: '2026-09-10T00:00:00.000Z',
      },
    ];
    const destinationGyms = [
      {
        id: 'destination-default',
        name: 'Home',
        color: '#3B82F6',
        isDefault: true,
        createdAt: '2026-09-10T00:00:00.000Z',
      },
    ];

    const mapping = buildGymRestoreMapping(sourceGyms, destinationGyms);
    assert.equal(mapping.idMap.get('source-default'), 'destination-default');
    const reservedTarget = mapping.idMap.get('gym-default')!;
    assert.notEqual(reservedTarget, 'destination-default');
    assert.notEqual(reservedTarget, 'gym-default');
    assert.equal(mapping.gymsToInsert.length, 1);
    assert.deepEqual(
      { ...mapping.gymsToInsert[0], id: undefined },
      { ...sourceGyms[1], id: undefined },
    );
  });

  it('does not merge the seeded gym into a fresh install once another gym became the default', () => {
    // The lifter trained at the seeded gym, then made a second gym the default. A fresh install
    // seeds its own `gym-default`, which is where the backup's default lands.
    const sourceGyms = [
      {
        id: 'gym-default',
        name: 'Uni Gym',
        color: '#3B82F6',
        isDefault: false,
        createdAt: '2026-04-01T00:00:00.000Z',
      },
      {
        id: 'gym-home',
        name: 'Home Gym',
        color: '#10B981',
        isDefault: true,
        createdAt: '2026-11-01T00:00:00.000Z',
      },
    ];
    const destinationGyms = [
      {
        id: 'gym-default',
        name: 'Default Gym',
        color: '#3B82F6',
        isDefault: true,
        createdAt: '2026-12-20T00:00:00.000Z',
      },
    ];
    const snapshot = {
      workouts: [
        { id: 'w-uni', name: 'Push A', gymId: 'gym-default' },
        { id: 'w-home', name: 'Push A', gymId: 'gym-home' },
      ],
      routines: [],
      exercises: [],
      drafts: [],
      settings: {},
      gyms: sourceGyms,
      exerciseGymScopes: [],
    } as unknown as DataSnapshot;

    const mapping = buildGymRestoreMapping(sourceGyms, destinationGyms);
    const remapped = remapGymReferences(snapshot, mapping.idMap);
    const [uni, home] = remapped.workouts;

    assert.equal(home.gymId, 'gym-default');
    assert.equal(mapping.defaultGymUpdate?.name, 'Home Gym');
    assert.notEqual(uni.gymId, home.gymId);
    assert.equal(mapping.gymsToInsert.length, 1);
    assert.equal(mapping.gymsToInsert[0].id, uni.gymId);
    assert.equal(mapping.gymsToInsert[0].name, 'Uni Gym');
    assert.equal(mapping.gymsToInsert[0].isDefault, false);
  });

  it('maps an identical non-default seeded gym onto itself when restoring on the same device', () => {
    const gyms = [
      {
        id: 'gym-default',
        name: 'Uni Gym',
        color: '#3B82F6',
        isDefault: false,
        createdAt: '2026-04-01T00:00:00.000Z',
      },
      {
        id: 'gym-home',
        name: 'Home Gym',
        color: '#10B981',
        isDefault: true,
        createdAt: '2026-11-01T00:00:00.000Z',
      },
    ];

    const mapping = buildGymRestoreMapping(gyms, gyms);
    assert.equal(mapping.idMap.get('gym-default'), 'gym-default');
    assert.equal(mapping.idMap.get('gym-home'), 'gym-home');
    assert.equal(mapping.gymsToInsert.length, 0);
    assert.equal(mapping.defaultGymUpdate, undefined);
  });

  it('still treats the seeded ID as the default when an older backup marks none', () => {
    const sourceGyms = [
      {
        id: 'gym-default',
        name: 'Default Gym',
        color: '#3B82F6',
        isDefault: false,
        createdAt: '2026-04-01T00:00:00.000Z',
      },
    ];
    const destinationGyms = [
      {
        id: 'destination-default',
        name: 'Home',
        color: '#3B82F6',
        isDefault: true,
        createdAt: '2026-09-10T00:00:00.000Z',
      },
    ];
    const mapping = buildGymRestoreMapping(sourceGyms, destinationGyms);
    assert.equal(mapping.idMap.get('gym-default'), 'destination-default');
    assert.equal(mapping.gymsToInsert.length, 0);
  });
});
