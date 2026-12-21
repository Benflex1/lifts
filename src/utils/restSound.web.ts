export interface RestEndBeep {
  atMs: number;
  frequencyHz: number;
  durationMs: number;
}

/** Two short beeps, 250 ms apart. */
export function restEndToneSchedule(): RestEndBeep[] {
  return [
    { atMs: 0, frequencyHz: 880, durationMs: 150 },
    { atMs: 250, frequencyHz: 880, durationMs: 150 },
  ];
}

const TONE_VOLUME = 0.2;

/** Plays the rest-end beeps with Web Audio. Never throws: a blocked or missing audio context is ignored. */
export function playRestEndTone(): void {
  try {
    const AudioContextClass = typeof AudioContext === 'undefined' ? undefined : AudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    void context.resume?.();
    const gain = context.createGain();
    gain.gain.value = TONE_VOLUME;
    gain.connect(context.destination);
    let lastEnd = 0;
    for (const beep of restEndToneSchedule()) {
      const oscillator = context.createOscillator();
      oscillator.frequency.value = beep.frequencyHz;
      oscillator.connect(gain);
      const start = context.currentTime + beep.atMs / 1000;
      const end = start + beep.durationMs / 1000;
      oscillator.start(start);
      oscillator.stop(end);
      lastEnd = Math.max(lastEnd, beep.atMs + beep.durationMs);
    }
    setTimeout(() => {
      void context.close?.();
    }, lastEnd + 200);
  } catch {
    // Intentional: the on-screen countdown remains the fallback when audio is blocked.
  }
}
