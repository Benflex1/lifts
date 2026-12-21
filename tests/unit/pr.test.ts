import { afterEach, describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  evaluateRank,
  insertSortedDistinct,
  evaluateWorkoutPRs,
  formatPRBadgeLabel,
  formatPRDescription,
  extractExercisePodium,
} from '../../src/workout/pr';
import { Exercise, Gym, Workout } from '../../src/types';
import { setOneRmFormula } from '../../src/utils/calculator';

describe('PR Calculation Engine & Multi-Gym Rules', () => {
  it('insertSortedDistinct maintains descending order without duplicates', () => {
    const list = [100, 90, 80];
    insertSortedDistinct(list, 95);
    assert.deepEqual(list, [100, 95, 90, 80]);

    insertSortedDistinct(list, 110);
    assert.deepEqual(list, [110, 100, 95, 90, 80]);

    insertSortedDistinct(list, 70);
    assert.deepEqual(list, [110, 100, 95, 90, 80, 70]);

    // Duplicate does not insert
    insertSortedDistinct(list, 100);
    assert.deepEqual(list, [110, 100, 95, 90, 80, 70]);

    // Non-positive does not insert
    insertSortedDistinct(list, 0);
    insertSortedDistinct(list, -5);
    assert.deepEqual(list, [110, 100, 95, 90, 80, 70]);
  });

  it('evaluateRank correctly assigns Gold (1st), Silver (2nd), and Bronze (3rd)', () => {
    // 1. Empty history
    assert.deepEqual(evaluateRank(100, []), { rank: 1 });

    // 2. Full top 3 history: [100, 90, 80]
    const history = [100, 90, 80];
    assert.deepEqual(evaluateRank(105, history), { rank: 1, previousRecord: 100, isTie: false });
    assert.equal(evaluateRank(100, history), null); // Tie 1st returns null (no PR inflation)
    assert.deepEqual(evaluateRank(95, history), { rank: 2, previousRecord: 90 });
    assert.deepEqual(evaluateRank(85, history), { rank: 3, previousRecord: 80 });
    assert.equal(evaluateRank(75, history), null); // Below 3rd
    assert.equal(evaluateRank(90, history), null); // Tie 2nd (no duplicate)
    assert.equal(evaluateRank(80, history), null); // Tie 3rd (no duplicate)

    // 3. Only 2 historical records: [100, 90]
    const twoHistory = [100, 90];
    assert.deepEqual(evaluateRank(105, twoHistory), { rank: 1, previousRecord: 100, isTie: false });
    assert.deepEqual(evaluateRank(95, twoHistory), { rank: 2, previousRecord: 90 });
    // 85 is < 90, but >= 0.75 * 100 (75) -> Bronze (3rd)
    assert.deepEqual(evaluateRank(85, twoHistory), { rank: 3 });
    // 50 is < 75 -> No medal (filters out trivial warmup)
    assert.equal(evaluateRank(50, twoHistory), null);

    // 4. Only 1 historical record: [100]
    const oneHistory = [100];
    assert.deepEqual(evaluateRank(105, oneHistory), { rank: 1, previousRecord: 100, isTie: false });
    // 90 is < 100, but >= 0.8 * 100 (80) -> Silver (2nd)
    assert.deepEqual(evaluateRank(90, oneHistory), { rank: 2 });
    // 60 is < 80 -> No medal
    assert.equal(evaluateRank(60, oneHistory), null);

    // 5. Warmup safeguard when history contains a light warmup/empty bar: [100, 20]
    const warmupHistory = [100, 20];
    // 25 kg is > 20, but < 80 kg (0.8 * 100) -> MUST NOT award Silver!
    assert.equal(evaluateRank(25, warmupHistory), null);
    // 85 kg is >= 80 kg -> Silver (2nd)
    assert.deepEqual(evaluateRank(85, warmupHistory), { rank: 2, previousRecord: 20 });
  });

  const barbellBench: Exercise = {
    id: 'bench',
    name: 'Barbell Bench Press',
    category: 'chest',
    equipment: 'barbell',
    primaryMuscles: ['chest'],
  };

  const legPressMachine: Exercise = {
    id: 'leg_press',
    name: 'Leg Press Machine',
    category: 'legs',
    equipment: 'machine',
    primaryMuscles: ['quadriceps'],
  };

  const pullUps: Exercise = {
    id: 'pull_ups',
    name: 'Pull Up',
    category: 'back',
    equipment: 'bodyweight',
    primaryMuscles: ['lats'],
  };

  const gymA: Gym = {
    id: 'gym-a',
    name: 'Gold Gym',
    isDefault: true,
    color: '#F59E0B',
    createdAt: '2026-01-01',
  };
  const gymB: Gym = {
    id: 'gym-b',
    name: 'FitX',
    isDefault: false,
    color: '#3B82F6',
    createdAt: '2026-01-01',
  };
  const allGyms = [gymA, gymB];

  it('evaluates global barbell exercise with Gold, Silver, and Bronze PRs across workouts', () => {
    // Workout 1: Baseline bench press: 100 kg x 5 and 90 kg x 5
    const workout1: Workout = {
      id: 'w1',
      name: 'Chest Day 1',
      gymId: gymA.id,
      startTime: '2026-08-01T10:00:00.000Z',
      durationSeconds: 3600,
      totalVolumeKg: 1500,
      exercises: [
        {
          id: 'ae1',
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 90,
          sets: [
            {
              id: 'w1-s1',
              setNumber: 1,
              type: 'warmup',
              weightKg: 60,
              reps: 10,
              isCompleted: true,
            },
            { id: 'w1-s2', setNumber: 2, type: 'normal', weightKg: 90, reps: 5, isCompleted: true },
            {
              id: 'w1-s3',
              setNumber: 3,
              type: 'normal',
              weightKg: 100,
              reps: 5,
              isCompleted: true,
            },
          ],
        },
      ],
    };

    // First workout evaluation
    const summary1 = evaluateWorkoutPRs(workout1, {}, allGyms, true);
    // Warmup is excluded
    assert.equal(summary1.setPRs.get('w1-s1'), undefined);
    // Set 2 was 90 kg (ramp-up set in same session), so it does not get a duplicate PR
    assert.equal(summary1.setPRs.get('w1-s2'), undefined);
    // Set 3 improves to 100 kg, gets Gold
    assert.equal(summary1.setPRs.get('w1-s3')?.primary?.rank, 1);
    assert.equal(summary1.setPRs.get('w1-s3')?.primary?.metric, 'weight');
    assert.equal(summary1.goldCount, 1);

    // Workout 2: Silver PR session (top lift is 95 kg, which beats 90 kg to become 2nd best ever)
    const workout2: Workout = {
      id: 'w2',
      name: 'Chest Day 2',
      gymId: gymB.id,
      startTime: '2026-08-15T10:00:00.000Z',
      durationSeconds: 3600,
      totalVolumeKg: 1800,
      exercises: [
        {
          id: 'ae2',
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 90,
          sets: [
            { id: 'w2-s1', setNumber: 1, type: 'normal', weightKg: 95, reps: 5, isCompleted: true },
            { id: 'w2-s2', setNumber: 2, type: 'normal', weightKg: 80, reps: 5, isCompleted: true },
          ],
        },
      ],
    };

    const summary2 = evaluateWorkoutPRs(workout2, { [barbellBench.id]: [workout1] }, allGyms, true);
    // 95 kg is 2nd best ever (Silver)
    assert.equal(summary2.setPRs.get('w2-s1')?.primary?.rank, 2);
    assert.equal(summary2.setPRs.get('w2-s1')?.primary?.previousRecord, 90);

    // Workout 3: Gold PR session (top lift 105 kg, breaks all-time 100 kg)
    const workout3: Workout = {
      id: 'w3',
      name: 'Chest Day 3',
      gymId: gymA.id,
      startTime: '2026-09-01T10:00:00.000Z',
      durationSeconds: 3600,
      totalVolumeKg: 2000,
      exercises: [
        {
          id: 'ae3',
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 90,
          sets: [
            {
              id: 'w3-s1',
              setNumber: 1,
              type: 'normal',
              weightKg: 105,
              reps: 5,
              isCompleted: true,
            },
            {
              id: 'w3-s2',
              setNumber: 2,
              type: 'normal',
              weightKg: 100,
              reps: 5,
              isCompleted: true,
            },
          ],
        },
      ],
    };

    const summary3 = evaluateWorkoutPRs(
      workout3,
      { [barbellBench.id]: [workout1, workout2] },
      allGyms,
      true,
    );
    assert.equal(summary3.setPRs.get('w3-s1')?.primary?.rank, 1);
    assert.equal(summary3.setPRs.get('w3-s1')?.primary?.previousRecord, 100);
    // Back-off set 100 kg does not earn another medal
    assert.equal(summary3.setPRs.get('w3-s2'), undefined);
    assert.equal(summary3.goldCount, 1);

    // Workout 4: Repeating existing top lift (105 kg) does NOT award tied PR
    const workout4: Workout = {
      id: 'w4',
      name: 'Chest Day 4',
      gymId: gymA.id,
      startTime: '2026-09-15T10:00:00.000Z',
      durationSeconds: 3600,
      totalVolumeKg: 2000,
      exercises: [
        {
          id: 'ae4',
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 90,
          sets: [
            {
              id: 'w4-s1',
              setNumber: 1,
              type: 'normal',
              weightKg: 105,
              reps: 5,
              isCompleted: true,
            },
          ],
        },
      ],
    };

    const summary4 = evaluateWorkoutPRs(
      workout4,
      { [barbellBench.id]: [workout1, workout2, workout3] },
      allGyms,
      true,
    );
    assert.equal(summary4.setPRs.get('w4-s1'), undefined);
    assert.equal(summary4.goldCount, 0);
    assert.equal(summary4.totalCount, 0);
  });

  it('evaluates machine exercise with Multi-Gym isolation', () => {
    // Workout at Gym A (Gold Gym): Leg press 200 kg
    const gymAWorkout: Workout = {
      id: 'w-gymA',
      name: 'Legs at Gold Gym',
      gymId: gymA.id,
      startTime: '2026-08-01T10:00:00.000Z',
      durationSeconds: 3000,
      totalVolumeKg: 2000,
      exercises: [
        {
          id: 'ae-lp-a',
          exerciseId: legPressMachine.id,
          exercise: legPressMachine,
          restTimerSeconds: 90,
          sets: [
            {
              id: 's-ga-1',
              setNumber: 1,
              type: 'normal',
              weightKg: 200,
              reps: 10,
              isCompleted: true,
            },
          ],
        },
      ],
    };

    // Workout at Gym B (FitX):
    // First time doing Leg Press at FitX!
    // Set 1: 180 kg x 10.
    // 180 kg is less than 200 kg (so NOT an all-time global PR).
    // But this is user's 1st time on FitX's leg press machine -> Gym B Gold PR!
    const gymBWorkout: Workout = {
      id: 'w-gymB',
      name: 'Legs at FitX',
      gymId: gymB.id,
      startTime: '2026-09-01T10:00:00.000Z',
      durationSeconds: 3000,
      totalVolumeKg: 1800,
      exercises: [
        {
          id: 'ae-lp-b',
          exerciseId: legPressMachine.id,
          exercise: legPressMachine,
          restTimerSeconds: 90,
          sets: [
            {
              id: 's-gb-1',
              setNumber: 1,
              type: 'normal',
              weightKg: 180,
              reps: 10,
              isCompleted: true,
            },
          ],
        },
      ],
    };

    const summaryB = evaluateWorkoutPRs(
      gymBWorkout,
      { [legPressMachine.id]: [gymAWorkout] },
      allGyms,
      true, // gym tracking enabled
    );

    const prSet = summaryB.setPRs.get('s-gb-1');
    assert.ok(prSet);
    assert.ok(prSet.primary);
    assert.equal(prSet.primary.rank, 1);
    assert.equal(prSet.primary.scope, 'gym'); // Gym PR!
    assert.equal(prSet.primary.gymName, 'FitX');

    const label = formatPRBadgeLabel(prSet.primary, true);
    assert.equal(label, 'FitX PR');

    // If gym tracking is disabled, 180 kg is compared against global 200 kg (no Gold)
    const summaryDisabled = evaluateWorkoutPRs(
      gymBWorkout,
      { [legPressMachine.id]: [gymAWorkout] },
      allGyms,
      false, // gym tracking disabled
    );
    // 180 < 200, so it's 2nd best all-time (Silver) rather than Gold Gym PR
    assert.equal(summaryDisabled.setPRs.get('s-gb-1')?.primary?.rank, 2);
    assert.equal(summaryDisabled.setPRs.get('s-gb-1')?.primary?.scope, 'global');

    // Crucial isolation test: If user does 250 kg at Gym B (heavier than Gym A 200 kg):
    // It must award a Gym PR at FitX, and must NOT be awarded as a global PR!
    const gymBHeavyWorkout: Workout = {
      id: 'w-gymB-heavy',
      name: 'Heavy Legs at FitX',
      gymId: gymB.id,
      startTime: '2026-09-02T10:00:00.000Z',
      durationSeconds: 3000,
      totalVolumeKg: 2500,
      exercises: [
        {
          id: 'ae-lp-b2',
          exerciseId: legPressMachine.id,
          exercise: legPressMachine,
          restTimerSeconds: 90,
          sets: [
            {
              id: 's-gb-heavy',
              setNumber: 1,
              type: 'normal',
              weightKg: 250,
              reps: 10,
              isCompleted: true,
            },
          ],
        },
      ],
    };

    const summaryHeavy = evaluateWorkoutPRs(
      gymBHeavyWorkout,
      { [legPressMachine.id]: [gymAWorkout] },
      allGyms,
      true, // gym tracking enabled
    );
    const heavyPr = summaryHeavy.setPRs.get('s-gb-heavy')?.primary;
    assert.ok(heavyPr);
    assert.equal(heavyPr.rank, 1);
    assert.equal(heavyPr.scope, 'gym'); // Stays gym isolated!
    assert.equal(heavyPr.gymName, 'FitX');
  });

  it('formats tied PRs and imperial volume correctly', () => {
    // 1. Tied PR formatting
    const tiedPR = {
      rank: 1 as const,
      metric: 'weight' as const,
      scope: 'global' as const,
      value: 100,
      previousRecord: 100,
      isTie: true,
    };
    assert.equal(formatPRBadgeLabel(tiedPR), 'Tied PR');
    const tiedDesc = formatPRDescription(tiedPR, 'kg');
    assert.ok(tiedDesc.includes('(ties 100 kg)'));

    // 2. Imperial volume formatting
    const volumePR = {
      rank: 1 as const,
      metric: 'volume' as const,
      scope: 'global' as const,
      value: 1000, // 1000 kg volume
      previousRecord: 900, // 900 kg volume
    };
    const descKg = formatPRDescription(volumePR, 'kg');
    assert.ok(descKg.includes('beats 900 kg'));

    const descLb = formatPRDescription(volumePR, 'lb');
    // 900 kg / 0.453592 = 1984.2 lb
    assert.ok(descLb.includes('beats 1984.2 lb'));
  });

  it('evaluates bodyweight exercises on reps', () => {
    const workout: Workout = {
      id: 'w-bw',
      name: 'Calisthenics',
      gymId: gymA.id,
      startTime: '2026-09-10T10:00:00.000Z',
      durationSeconds: 1200,
      totalVolumeKg: 0,
      exercises: [
        {
          id: 'ae-pullups',
          exerciseId: pullUps.id,
          exercise: pullUps,
          restTimerSeconds: 60,
          sets: [
            {
              id: 's-pu-1',
              setNumber: 1,
              type: 'normal',
              weightKg: 0,
              reps: 12,
              isCompleted: true,
            },
            {
              id: 's-pu-2',
              setNumber: 2,
              type: 'normal',
              weightKg: 0,
              reps: 15,
              isCompleted: true,
            },
            {
              id: 's-pu-3',
              setNumber: 3,
              type: 'normal',
              weightKg: 0,
              reps: 10,
              isCompleted: true,
            },
          ],
        },
      ],
    };

    const summary = evaluateWorkoutPRs(workout, {}, allGyms, true);
    // Set 1 hit 12 reps, but Set 2 hit 15 reps in the same workout, so Set 1 is not awarded a duplicate PR
    assert.equal(summary.setPRs.get('s-pu-1'), undefined);

    // Set 2 hit 15 reps (top performance in session) -> Gold Reps PR
    assert.equal(summary.setPRs.get('s-pu-2')?.primary?.rank, 1);
    assert.equal(summary.setPRs.get('s-pu-2')?.primary?.metric, 'reps');
    assert.equal(summary.goldCount, 1);

    // Set 3 hit 10 reps (less than 15) -> No medal
    assert.equal(summary.setPRs.get('s-pu-3'), undefined);
  });

  it('extractExercisePodium returns 1st, 2nd, and 3rd best performances respecting thresholds', () => {
    const w1: Workout = {
      id: 'w1',
      name: 'Bench Session 1',
      gymId: gymA.id,
      startTime: '2026-08-01T10:00:00.000Z',
      durationSeconds: 3000,
      totalVolumeKg: 1000,
      exercises: [
        {
          id: 'ae1',
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 90,
          sets: [
            { id: 's1', setNumber: 1, type: 'normal', weightKg: 100, reps: 5, isCompleted: true },
          ],
        },
      ],
    };

    const w2: Workout = {
      id: 'w2',
      name: 'Bench Session 2',
      gymId: gymA.id,
      startTime: '2026-08-10T10:00:00.000Z',
      durationSeconds: 3000,
      totalVolumeKg: 1000,
      exercises: [
        {
          id: 'ae2',
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 90,
          sets: [
            { id: 's2', setNumber: 1, type: 'normal', weightKg: 110, reps: 5, isCompleted: true },
          ],
        },
      ],
    };

    const w3: Workout = {
      id: 'w3',
      name: 'Bench Session 3',
      gymId: gymA.id,
      startTime: '2026-08-20T10:00:00.000Z',
      durationSeconds: 3000,
      totalVolumeKg: 1000,
      exercises: [
        {
          id: 'ae3',
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 90,
          sets: [
            { id: 's3', setNumber: 1, type: 'normal', weightKg: 105, reps: 5, isCompleted: true },
          ],
        },
      ],
    };

    const podium = extractExercisePodium([w1, w2, w3], barbellBench.id, allGyms, null);

    assert.equal(podium.weight.length, 3);
    assert.equal(podium.weight[0].rank, 1);
    assert.equal(podium.weight[0].value, 110);
    assert.equal(podium.weight[0].date, '2026-08-10T10:00:00.000Z');

    assert.equal(podium.weight[1].rank, 2);
    assert.equal(podium.weight[1].value, 105);
    assert.equal(podium.weight[1].date, '2026-08-20T10:00:00.000Z');

    assert.equal(podium.weight[2].rank, 3);
    assert.equal(podium.weight[2].value, 100);
    assert.equal(podium.weight[2].date, '2026-08-01T10:00:00.000Z');
  });

  it('95x10 dethrones 95x9 on the weight podium and in workout PR evaluation', () => {
    const session1: Workout = {
      id: 'w-prev',
      name: 'Bench Session 95x9',
      gymId: gymA.id,
      startTime: '2026-08-01T10:00:00.000Z',
      durationSeconds: 3000,
      totalVolumeKg: 855,
      exercises: [
        {
          id: 'ae-prev',
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 0,
          sets: [
            {
              id: 's-95x9',
              setNumber: 1,
              type: 'normal',
              weightKg: 95,
              reps: 9,
              isCompleted: true,
            },
          ],
        },
      ],
    };

    const session2: Workout = {
      id: 'w-curr',
      name: 'Bench Session 95x10',
      gymId: gymA.id,
      startTime: '2026-08-10T10:00:00.000Z',
      durationSeconds: 3000,
      totalVolumeKg: 950,
      exercises: [
        {
          id: 'ae-curr',
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 0,
          sets: [
            {
              id: 's-95x10',
              setNumber: 1,
              type: 'normal',
              weightKg: 95,
              reps: 10,
              isCompleted: true,
            },
          ],
        },
      ],
    };

    // 1. Check podium extraction: 95x10 should be the podium entry for 95 kg, NOT 95x9
    const podium = extractExercisePodium([session1, session2], barbellBench.id, allGyms, null);
    assert.equal(podium.weight.length, 1);
    assert.equal(podium.weight[0].weightKg, 95);
    assert.equal(podium.weight[0].reps, 10);
    assert.equal(podium.weight[0].date, '2026-08-10T10:00:00.000Z');

    // 2. Check workout PR evaluation: performing 95x10 after 95x9 should award Rank 1 Gold PR for weight
    const summary = evaluateWorkoutPRs(session2, { [barbellBench.id]: [session1] }, allGyms, false);
    const setPrResult = summary.setPRs.get('s-95x10');
    assert.ok(setPrResult, '95x10 should earn PR result');
    const weightAch = setPrResult.achievements.find(a => a.metric === 'weight');
    assert.ok(weightAch, 'Should earn weight PR achievement');
    assert.equal(
      weightAch.rank,
      1,
      'Should earn Rank 1 Gold for weight PR by beating reps at max weight',
    );
  });

  describe('1RM formula choice', () => {
    afterEach(() => setOneRmFormula('average'));

    const session = (id: string, startTime: string, weightKg: number, reps: number): Workout => ({
      id,
      name: id,
      gymId: gymA.id,
      startTime,
      durationSeconds: 3600,
      totalVolumeKg: weightKg * reps,
      exercises: [
        {
          id: `${id}-ex`,
          exerciseId: barbellBench.id,
          exercise: barbellBench,
          restTimerSeconds: 90,
          sets: [
            { id: `${id}-s`, setNumber: 1, type: 'normal', weightKg, reps, isCompleted: true },
          ],
        },
      ],
    });

    const oneRmAchievement = () => {
      // 110 x 5 earlier, then 90 x 12: Epley rates the first higher, Brzycki the second.
      const before = session('before', '2026-08-01T10:00:00.000Z', 110, 5);
      const after = session('after', '2026-08-08T10:00:00.000Z', 90, 12);
      const summary = evaluateWorkoutPRs(after, { [barbellBench.id]: [before] }, allGyms, true);
      return summary.setPRs.get('after-s')?.achievements.find(a => a.metric === '1rm');
    };

    it('estimates both sides of the comparison with the chosen formula', () => {
      // average: 126 -> 128, brzycki: 124 -> 130, epley: 128 -> 126
      assert.equal(oneRmAchievement()?.rank, 1);
      assert.equal(oneRmAchievement()?.previousRecord, 126);

      setOneRmFormula('brzycki');
      assert.equal(oneRmAchievement()?.rank, 1);
      assert.equal(oneRmAchievement()?.previousRecord, 124);

      setOneRmFormula('epley');
      // 126 is within 80% of the earlier 128, so it earns silver instead of gold.
      assert.equal(oneRmAchievement()?.rank, 2);
    });
  });
});
