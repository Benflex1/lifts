import React from 'react';
import { Modal, View, Text, FlatList, StyleSheet } from 'react-native';
import { AppTouchable } from './ui';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Play, Trash2, X, Clock, Dumbbell } from 'lucide-react-native';
import { WorkoutDraft } from '../database/contract';
import { formatDuration } from '../utils/calculator';
import { getPausedWorkoutModalSubtitle, pausedWorkoutModalTitle } from '../workout/session-copy';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';
import { useI18n } from '../i18n';
import { formatDate } from '../utils/dates';

interface DraftRecoveryModalProps {
  visible: boolean;
  drafts: WorkoutDraft[];
  onResume: (draft: WorkoutDraft) => void;
  onDiscard: (draftId: string) => void;
  onClose: () => void;
}

export function DraftRecoveryModal({
  visible,
  drafts,
  onResume,
  onDiscard,
  onClose,
}: DraftRecoveryModalProps) {
  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.
  const modalA11yRef = useModalAccessibility(visible);
  const { t, tn, formatLocale } = useI18n();
  if (!visible) return null;

  const formatDraftDate = (isoString: string) => formatDate(isoString, 'dateTime', formatLocale);

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={onClose}>
      <SafeAreaView ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>{pausedWorkoutModalTitle(t)}</Text>
              <Text style={styles.subtitle}>{getPausedWorkoutModalSubtitle(drafts.length, t)}</Text>
            </View>
            <AppTouchable
              style={styles.closeBtn}
              onPress={onClose}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel={t('draft.closeA11y')}
            >
              <X size={20} color={colors.textSecondary} />
            </AppTouchable>
          </View>

          <FlatList
            data={drafts}
            keyExtractor={item => item.workout.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => {
              const exerciseCount = item.workout.exercises?.length || 0;
              const completedSetsCount =
                item.workout.exercises?.reduce(
                  (acc, ex) => acc + (ex.sets?.filter(s => s.isCompleted).length || 0),
                  0,
                ) || 0;

              return (
                <View style={styles.card}>
                  <View style={styles.cardInfo}>
                    <Text style={styles.workoutName}>
                      {item.workout.name || t('draft.untitled')}
                    </Text>
                    <Text style={styles.cardMeta}>
                      {t('draft.saved', { date: formatDraftDate(item.savedAt) })}
                    </Text>
                    <View style={styles.badgeRow}>
                      <View style={styles.badge}>
                        <Clock size={12} color={colors.textSecondary} />
                        <Text style={styles.badgeText}>
                          {formatDuration(item.workout.durationSeconds || 0, t)}
                        </Text>
                      </View>
                      <View style={styles.badge}>
                        <Dumbbell size={12} color={colors.textSecondary} />
                        <Text style={styles.badgeText}>
                          {t('draft.summary', {
                            exercises: tn('draft.exercises', exerciseCount),
                            sets: tn('history.card.sets', completedSetsCount),
                          })}
                        </Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.cardActions}>
                    <AppTouchable
                      style={styles.discardBtn}
                      onPress={() => onDiscard(item.workout.id)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={t('draft.discardA11y', {
                        name: item.workout.name || t('draft.workoutFallback'),
                      })}
                    >
                      <Trash2 size={16} color={colors.danger} />
                    </AppTouchable>
                    <AppTouchable
                      style={styles.resumeBtn}
                      onPress={() => onResume(item)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel={t('draft.continueA11y', {
                        name: item.workout.name || t('draft.workoutFallback'),
                      })}
                    >
                      <Play size={14} color={colors.black} fill={colors.black} />
                      <Text style={styles.resumeText}>{t('draft.continue')}</Text>
                    </AppTouchable>
                  </View>
                </View>
              );
            }}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...sheetChrome.scrim,
    justifyContent: 'flex-end',
  },
  container: {
    ...sheetChrome.sheet,
    maxHeight: '80%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    ...sheetChrome.title,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.border,
  },
  list: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardInfo: {
    flex: 1,
    marginRight: 12,
  },
  workoutName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  cardMeta: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 3,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeText: {
    color: colors.textSoft,
    fontSize: 11,
    fontWeight: '500',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  discardBtn: {
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.dangerSoft,
  },
  resumeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.success,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  resumeText: {
    color: colors.black,
    fontSize: 13,
    fontWeight: '700',
  },
});
