export type FontGateResult = 'loaded' | 'failed' | 'timeout';

/**
 * Runs a font load but never lets it hold the app hostage: a failure or a load
 * slower than `timeoutMs` resolves too, and the app renders with system fonts.
 */
export function fontGate(load: () => Promise<unknown>, timeoutMs: number): Promise<FontGateResult> {
  return new Promise(resolve => {
    let settled = false;
    const finish = (result: FontGateResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => finish('timeout'), timeoutMs);
    try {
      load().then(
        () => finish('loaded'),
        () => finish('failed'),
      );
    } catch {
      finish('failed');
    }
  });
}
