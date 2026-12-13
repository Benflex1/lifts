import React, {
  createContext,
  useRef,
  useContext,
  useState,
  useEffect,
  ReactNode,
  useCallback,
} from 'react';
import { getStore, initDatabase } from '../database/db';
import { reportError } from '../utils/errorReporting';
import { errorMessage } from '../utils/invariant';
import { useI18n } from '../i18n';

export interface StorageContextValue {
  isReady: boolean;
  isReadOnly: boolean;
  error: string | null;
  retry: () => Promise<void>;
  takeOverLease: () => Promise<boolean>;
}

const StorageContext = createContext<StorageContextValue>({
  isReady: false,
  isReadOnly: false,
  error: null,
  retry: async () => {},
  takeOverLease: async () => false,
});

export function useStorage() {
  return useContext(StorageContext);
}

export function StorageProvider({ children }: { children: ReactNode }) {
  const [isReady, setIsReady] = useState(false);
  const [isReadOnly, setIsReadOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Read through a ref: a language change must not re-run the database initialisation.
  const { t } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;

  const init = useCallback(async () => {
    setIsReady(false);
    setError(null);
    try {
      await initDatabase();
      const store = await getStore();
      setIsReadOnly(Boolean(store.isReadOnly?.()));
      setIsReady(true);
    } catch (err: unknown) {
      reportError(err, { scope: 'storage.init' });
      setError(errorMessage(err) || tRef.current('startup.initFailed'));
      setIsReady(false);
    }
  }, []);

  const takeOverLease = useCallback(async () => {
    try {
      const store = await getStore();
      if (store.tryAcquireLease) {
        const acquired = await store.tryAcquireLease();
        setIsReadOnly(!acquired);
        return acquired;
      }
      return true;
    } catch (err: unknown) {
      reportError(err, { scope: 'storage.take-over-lease' });
      return false;
    }
  }, []);

  useEffect(() => {
    init();
  }, [init]);

  useEffect(() => {
    if (!isReady) return;
    let unsubscribe: (() => void) | undefined;
    getStore()
      .then(store => {
        setIsReadOnly(Boolean(store.isReadOnly?.()));
        if (store.onReadOnlyChange) {
          unsubscribe = store.onReadOnlyChange(ro => {
            setIsReadOnly(ro);
          });
        }
      })
      .catch(err => {
        reportError(err, { scope: 'storage.read-only-subscription' });
      });

    return () => {
      unsubscribe?.();
    };
  }, [isReady]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.addEventListener) return;
    const handleFocus = async () => {
      try {
        const store = await getStore();
        if (store.isReadOnly) {
          setIsReadOnly(Boolean(store.isReadOnly()));
        }
      } catch (err) {
        reportError(err, { scope: 'storage.focus-refresh' });
      }
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  return (
    <StorageContext.Provider
      value={{
        isReady,
        isReadOnly,
        error,
        retry: init,
        takeOverLease,
      }}
    >
      {children}
    </StorageContext.Provider>
  );
}
