import React, { Suspense, useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { loadAsync } from 'expo-font';
import { Dumbbell, History, BookOpen, TrendingUp } from 'lucide-react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StorageProvider, useStorage } from './src/context/StorageContext';
import { WorkoutProvider, useWorkout } from './src/context/WorkoutContext';
import { SettingsProvider } from './src/context/SettingsContext';
import { LocaleGate } from './src/context/LocaleGate';
import { WorkoutScreen } from './src/screens/WorkoutScreen';
import { ActiveWorkoutScreen } from './src/screens/ActiveWorkoutScreen';
import { ExercisesScreen } from './src/screens/ExercisesScreen';

// PERF-11: History and Analytics are code-split, so the analytics stack (including the
// progression chart) no longer ships in the initial bundle.
const HistoryScreen = React.lazy(() =>
  import('./src/screens/HistoryScreen').then(module => ({ default: module.HistoryScreen })),
);
const AnalyticsScreen = React.lazy(() =>
  import('./src/screens/AnalyticsScreen').then(module => ({ default: module.AnalyticsScreen })),
);

import { ActiveWorkoutMiniBar } from './src/components/ActiveWorkoutMiniBar';
import { GlassDock } from './src/components/GlassDock';
import { ScrollEdgeFade } from './src/components/ScrollEdgeFade';
import { GlassButton } from './src/components/ui';
import { GlassGroup } from './src/components/glass/GlassGroup';
import {
  CAPSULE_HEIGHT,
  DOCK_HEIGHT,
  SHELL_GAP,
  dockBottom,
  shellClearance,
} from './src/components/glass/lens';
import { DockInsetContext } from './src/navigation/dockInset';
import { DraftResumeBanner } from './src/components/DraftResumeBanner';
import { ReadOnlyBanner } from './src/components/ReadOnlyBanner';
import { PersistenceErrorBanner } from './src/components/PersistenceErrorBanner';
import { AppErrorBoundary } from './src/components/AppErrorBoundary';
import { setErrorSink } from './src/utils/errorReporting';
import { setSetting } from './src/database/db';
import { DialogProvider } from './src/context/DialogContext';
import { WorkoutSummaryModal } from './src/components/WorkoutSummaryModal';
import { OnboardingModal } from './src/components/OnboardingModal';
import { useOnboardingGate } from './src/hooks/useOnboardingGate';
import { useWorkoutReminderSync } from './src/hooks/useWorkoutReminderSync';
import { Workout } from './src/types';
import { saveCompletedWorkout } from './src/database/db';
import { saveCompletedWorkoutEdit } from './src/workout/completion';
import { colors, type } from './src/theme';
import { fontAssets } from './src/theme/fontAssets';
import { fontGate } from './src/theme/fontGate';
import {
  ActivationEmitter,
  ReloadAllTabsContext,
  TabActivationContext,
  createActivationEmitter,
} from './src/hooks/useReloadOnActivate';
import { useTabRetention } from './src/hooks/useTabRetention';
import type { TabKey } from './src/navigation/tabRoutes';
import { useWebTabHistory } from './src/navigation/useWebTabHistory';
import { useAndroidBackToWorkout } from './src/navigation/useAndroidBackToWorkout';
import { I18nProvider, useI18n, type MessageKey } from './src/i18n';

type Tab = TabKey;

const TABS: { key: Tab; labelKey: MessageKey; icon: typeof Dumbbell }[] = [
  { key: 'workout', labelKey: 'nav.workout', icon: Dumbbell },
  { key: 'history', labelKey: 'nav.history', icon: History },
  { key: 'exercises', labelKey: 'nav.exercises', icon: BookOpen },
  { key: 'analytics', labelKey: 'nav.progress', icon: TrendingUp },
];

/**
 * Longest the splash waits for a start-up dependency: the display face (then system fonts are used)
 * or the stored settings (then the app opens in the detected language).
 */
const STARTUP_CEILING_MS = 1_500;

/** Loads the bundled display face once; resolves on success, failure or timeout alike. */
function useDisplayFonts(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    void fontGate(() => loadAsync(fontAssets), STARTUP_CEILING_MS).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);
  return ready;
}

/** Delay before the code-split tabs are warmed in the background, keeping the first switch fast. */
const TAB_PREFETCH_DELAY_MS = 1_500;

/** Lightweight placeholder while a code-split tab is downloaded. */
function TabLoadingFallback() {
  return (
    <View style={styles.tabLoadingFallback}>
      <ActivityIndicator size="small" color={colors.textMuted} />
    </View>
  );
}

function MainAppContent() {
  const { isWorkingOut, isMinimized, gyms, activeWorkout, availableDrafts } = useWorkout();
  const insets = useSafeAreaInsets();
  const { t } = useI18n();
  const onboarding = useOnboardingGate();
  useWorkoutReminderSync();
  const [currentTab, setCurrentTab] = useState<Tab>('workout');
  const showLogger = isWorkingOut && !isMinimized;
  const visibleTab: Tab | null = showLogger ? null : currentTab;
  // One capsule at most floats above the dock: the minimised session, or paused drafts.
  const hasCapsule =
    (isWorkingOut && isMinimized && activeWorkout !== null) ||
    (!isWorkingOut && availableDrafts.length > 0);
  const shellBottom = dockBottom(insets.bottom);
  const dockTabs = useMemo(
    () => TABS.map(tab => ({ key: tab.key, label: t(tab.labelKey), icon: tab.icon })),
    [t],
  );

  // Mount on first visit, then preserve filters and scroll state across tabs and the logger.
  const { mountedTabs, mountTab } = useTabRetention<Tab>({
    initialTab: 'workout',
  });

  const selectTab = (tab: Tab) => {
    setCurrentTab(tab);
    mountTab(tab);
  };

  // ARCH-09/PROD-05: web URL history and shell-level Android back navigation.
  useWebTabHistory({ tab: currentTab, onSelectTab: selectTab });
  useAndroidBackToWorkout(currentTab, selectTab);

  // Warm the lazy screens shortly after startup so their first visit does not wait on the
  // network, without putting them back into the initial bundle.
  useEffect(() => {
    const timer = setTimeout(() => {
      void import('./src/screens/HistoryScreen');
      void import('./src/screens/AnalyticsScreen');
    }, TAB_PREFETCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  const [completedWorkout, setCompletedWorkout] = useState<Workout | null>(null);
  const [historyWorkoutUpdate, setHistoryWorkoutUpdate] = useState<Workout | null>(null);

  // One stable emitter per tab; firing it asks that tab to refresh its data in the background.
  const tabEmitters = useMemo(
    () =>
      Object.fromEntries(TABS.map(tab => [tab.key, createActivationEmitter()])) as Record<
        Tab,
        ActivationEmitter
      >,
    [],
  );
  // After a restore or import: every mounted tab reloads as if the person had returned to it.
  const reloadAllTabs = useCallback(() => {
    TABS.forEach(tab => tabEmitters[tab.key].emit());
  }, [tabEmitters]);
  const previousVisibleTabRef = useRef<Tab | null>(visibleTab);
  const shownTabsRef = useRef<Set<Tab>>(new Set(visibleTab ? [visibleTab] : []));

  useEffect(() => {
    const previous = previousVisibleTabRef.current;
    previousVisibleTabRef.current = visibleTab;
    if (visibleTab === previous) return;
    if (previous) tabEmitters[previous].emitBlur();
    if (!visibleTab) return;
    // A tab's first appearance mounts it and it loads on its own; only returning visits refresh.
    if (shownTabsRef.current.has(visibleTab)) {
      tabEmitters[visibleTab].emit();
    } else {
      shownTabsRef.current.add(visibleTab);
    }
  }, [visibleTab, tabEmitters]);

  const handleWorkoutCompleted = (workout: Workout) => {
    setCompletedWorkout(workout);
    setHistoryWorkoutUpdate(null);
    selectTab('history');
  };

  const handleSummaryDismissed = () => {
    setCompletedWorkout(null);
    setHistoryWorkoutUpdate(null);
    selectTab('history');
  };

  const handleSummaryWorkoutUpdate = async (updated: Workout) => {
    await saveCompletedWorkoutEdit(updated, saveCompletedWorkout);
    setCompletedWorkout(updated);
    setHistoryWorkoutUpdate(updated);
  };

  return (
    <ReloadAllTabsContext.Provider value={reloadAllTabs}>
      <View style={styles.appWrapper}>
        <StatusBar style="light" />

        {/* Autosave failures must stay visible over both tabs and the logger. */}
        <PersistenceErrorBanner workout={activeWorkout} />

        {/* Completion summary modal surviving logger unmount */}
        <WorkoutSummaryModal
          workout={completedWorkout}
          visible={completedWorkout !== null}
          gyms={gyms}
          onUpdate={handleSummaryWorkoutUpdate}
          onDismiss={handleSummaryDismissed}
        />

        <OnboardingModal visible={onboarding.visible} onFinish={onboarding.finish} />

        {showLogger && (
          <View style={styles.appWrapper}>
            <ReadOnlyBanner />
            <AppErrorBoundary
              scope="Active workout" // i18n-ignore: error scope name for the crash log, never shown
            >
              <ActiveWorkoutScreen onFinish={handleWorkoutCompleted} />
            </AppErrorBoundary>
          </View>
        )}

        <View style={[styles.appWrapper, showLogger && styles.hidden]}>
          {/* Screens run full height; the shell floats over them and they pad to clear it. */}
          <DockInsetContext.Provider value={shellClearance(hasCapsule)}>
            <View style={styles.screenContent}>
              <ReadOnlyBanner />
              {TABS.map(tab =>
                mountedTabs.has(tab.key) ? (
                  <View
                    key={tab.key}
                    style={[styles.tabPane, currentTab !== tab.key && styles.hidden]}
                  >
                    <AppErrorBoundary
                      scope={tab.key}
                      resetKey={currentTab === tab.key ? `${tab.key}:visible` : `${tab.key}:hidden`}
                    >
                      <TabActivationContext.Provider value={tabEmitters[tab.key]}>
                        <Suspense fallback={<TabLoadingFallback />}>
                          {tab.key === 'workout' && <WorkoutScreen />}
                          {tab.key === 'history' && (
                            <HistoryScreen workoutUpdate={historyWorkoutUpdate} />
                          )}
                          {tab.key === 'exercises' && <ExercisesScreen />}
                          {tab.key === 'analytics' && <AnalyticsScreen />}
                        </Suspense>
                      </TabActivationContext.Provider>
                    </AppErrorBoundary>
                  </View>
                ) : null,
              )}
            </View>
          </DockInsetContext.Provider>

          <ScrollEdgeFade
            height={shellBottom + DOCK_HEIGHT + (hasCapsule ? CAPSULE_HEIGHT + SHELL_GAP : 0) + 28}
          />

          <View style={[styles.shell, { bottom: shellBottom }]}>
            <GlassGroup spacing={SHELL_GAP * 2} style={styles.shellColumn}>
              <DraftResumeBanner />
              <ActiveWorkoutMiniBar />
              <GlassDock tabs={dockTabs} selected={currentTab} onSelect={selectTab} />
            </GlassGroup>
          </View>
        </View>
      </View>
    </ReloadAllTabsContext.Provider>
  );
}

const WORDMARK = 'Lifts'; // i18n-ignore: brand name, the same in every language

function StartupSplash() {
  return (
    <View style={styles.loadingContainer}>
      <StatusBar style="light" />
      <Text style={styles.wordmark}>{WORDMARK}</Text>
      <ActivityIndicator size="small" color={colors.textMuted} style={styles.spinner} />
    </View>
  );
}

function AppRoot() {
  const { isReady, error, retry } = useStorage();
  const { t } = useI18n();
  const fontsReady = useDisplayFonts();

  if ((!isReady || !fontsReady) && !error) {
    return <StartupSplash />;
  }

  if (error) {
    return (
      <View style={styles.loadingContainer}>
        <StatusBar style="light" />
        <Text style={styles.errorTitle}>{t('startup.errorTitle')}</Text>
        <Text style={styles.errorText}>{error || t('startup.errorFallback')}</Text>
        <GlassButton
          label={t('startup.retry')}
          tone="chalk"
          size="lg"
          onPress={retry}
          accessibilityHint={t('startup.retryHint')}
          style={styles.retry}
        />
      </View>
    );
  }

  return (
    <SettingsProvider>
      <LocaleGate fallback={<StartupSplash />} ceilingMs={STARTUP_CEILING_MS}>
        <WorkoutProvider>
          <MainAppContent />
        </WorkoutProvider>
      </LocaleGate>
    </SettingsProvider>
  );
}

export default function App() {
  // Persist the latest error breadcrumb so a crash survives a reload and can be
  // inspected afterwards. Best-effort: storage may be the failing dependency, so
  // write failures are intentionally ignored here.
  useEffect(() => {
    let lastRecord = '';
    setErrorSink((error, context) => {
      const record = JSON.stringify({
        message: error.message,
        scope: context.scope,
        componentStack: typeof context.componentStack === 'string' ? context.componentStack : null,
        at: new Date().toISOString(),
      });
      if (record === lastRecord) return;
      lastRecord = record;
      setSetting('last_app_error', record).catch(() => {
        // Intentional: the in-memory breadcrumb is already recorded.
      });
    });
    return () => setErrorSink(null);
  }, []);

  return (
    <SafeAreaProvider>
      <AppErrorBoundary
        scope="App" // i18n-ignore: error scope name for the crash log, never shown
      >
        <I18nProvider>
          <StorageProvider>
            <DialogProvider>
              <AppRoot />
            </DialogProvider>
          </StorageProvider>
        </I18nProvider>
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  appWrapper: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  screenContent: {
    flex: 1,
  },
  tabPane: {
    flex: 1,
  },
  tabLoadingFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hidden: {
    display: 'none',
  },
  shell: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  shellColumn: {
    width: '100%',
    maxWidth: 520,
    gap: SHELL_GAP,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  wordmark: {
    ...type.display,
    color: colors.text,
  },
  spinner: {
    marginTop: 28,
  },
  errorTitle: {
    ...type.title,
    color: colors.text,
    textAlign: 'center',
  },
  errorText: {
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 20,
    maxWidth: 360,
  },
  retry: {
    marginTop: 28,
    minWidth: 180,
  },
});
