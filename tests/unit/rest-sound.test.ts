import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import { playRestEndTone, restEndToneSchedule } from '../../src/utils/restSound.web';
import { playRestEndTone as playBase } from '../../src/utils/restSound';

describe('rest end tone', () => {
  it('beeps twice at 880 Hz', () => {
    assert.deepEqual(restEndToneSchedule(), [
      { atMs: 0, frequencyHz: 880, durationMs: 150 },
      { atMs: 250, frequencyHz: 880, durationMs: 150 },
    ]);
  });

  it('does not throw when Web Audio is unavailable', () => {
    assert.equal(typeof (globalThis as { AudioContext?: unknown }).AudioContext, 'undefined');
    assert.doesNotThrow(() => playRestEndTone());
  });

  it('starts one oscillator per scheduled beep when Web Audio exists', () => {
    const started: { frequency: number; start: number; stop: number }[] = [];
    class FakeContext {
      currentTime = 10;
      state = 'running';
      destination = {};
      createOscillator() {
        const osc = {
          frequency: { value: 0 },
          connect: () => {},
          start: (t: number) => {
            started.push({ frequency: osc.frequency.value, start: t, stop: -1 });
          },
          stop: (t: number) => {
            started[started.length - 1].stop = t;
          },
        };
        return osc;
      }
      createGain() {
        return { gain: { value: 0 }, connect: () => {} };
      }
      close() {
        return Promise.resolve();
      }
    }
    const g = globalThis as { AudioContext?: unknown };
    g.AudioContext = FakeContext;
    try {
      playRestEndTone();
    } finally {
      delete g.AudioContext;
    }
    assert.deepEqual(started, [
      { frequency: 880, start: 10, stop: 10.15 },
      { frequency: 880, start: 10.25, stop: 10.4 },
    ]);
  });

  it('base module is a silent no-op', () => {
    assert.doesNotThrow(() => playBase());
  });
});
