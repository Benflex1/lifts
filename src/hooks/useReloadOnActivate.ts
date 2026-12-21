import { createContext, useContext, useEffect, useRef } from 'react';
import { InteractionManager } from 'react-native';

/**
 * Tabs mount on first visit and stay mounted (hidden) so switching back is instant; heavy tabs
 * are released again after a retention window (PERF-11). Each tab gets an activation emitter
 * through context; because the emitter object never changes, a hidden tab is never re-rendered
 * just because the selected tab changed.
 */
export interface ActivationEmitter {
  subscribe: (listener: () => void) => () => void;
  emit: () => void;
  /** Fires when the tab stops being the visible one. */
  subscribeBlur: (listener: () => void) => () => void;
  emitBlur: () => void;
}

export function createActivationEmitter(): ActivationEmitter {
  const listeners = new Set<() => void>();
  const blurListeners = new Set<() => void>();
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit() {
      listeners.forEach(listener => listener());
    },
    subscribeBlur(listener) {
      blurListeners.add(listener);
      return () => {
        blurListeners.delete(listener);
      };
    },
    emitBlur() {
      blurListeners.forEach(listener => listener());
    },
  };
}

export const TabActivationContext = createContext<ActivationEmitter | null>(null);

/**
 * Fires every mounted tab's activation emitter, so each one reloads its lists as if the person had
 * returned to it. Used after a restore or import brought data in while the tabs were open.
 */
export const ReloadAllTabsContext = createContext<() => void>(() => {});

/**
 * Refreshes a tab's data whenever the user returns to it. The refresh runs after the switch has
 * rendered, so it never delays the tap itself.
 */
export function useReloadOnActivate(reload: () => void) {
  const emitter = useContext(TabActivationContext);
  const reloadRef = useRef(reload);
  reloadRef.current = reload;

  useEffect(() => {
    if (!emitter) return;
    let task: { cancel: () => void } | null = null;
    const unsubscribe = emitter.subscribe(() => {
      task?.cancel();
      task = InteractionManager.runAfterInteractions(() => reloadRef.current());
    });
    return () => {
      task?.cancel();
      unsubscribe();
    };
  }, [emitter]);
}

/** Runs `onBlur` whenever the user leaves this tab (the tab stays mounted but hidden). */
export function useOnTabBlur(onBlur: () => void) {
  const emitter = useContext(TabActivationContext);
  const onBlurRef = useRef(onBlur);
  onBlurRef.current = onBlur;

  useEffect(() => {
    if (!emitter) return;
    return emitter.subscribeBlur(() => onBlurRef.current());
  }, [emitter]);
}
