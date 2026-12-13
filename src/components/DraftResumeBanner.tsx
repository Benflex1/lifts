import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Pause, Play, Trash2, List } from 'lucide-react-native';
import { useWorkout } from '../context/WorkoutContext';
import { formatDuration } from '../utils/calculator';
import { DraftRecoveryModal } from './DraftRecoveryModal';
import { useDialog } from '../context/DialogContext';
import { getPausedWorkoutCountLabel } from '../workout/session-copy';
import { useI18n } from '../i18n';
import { colors } from '../theme';
import { swell } from '../theme/motion';
import { GlassSurface } from './glass/GlassSurface';
import { GlassPressable } from './glass/GlassPressable';
import { CAPSULE_HEIGHT } from './glass/lens';

export const DraftResumeBanner: React.FC = () => {
  const { confirm } = useDialog();
  const { t } = useI18n();
  const {
    availableDrafts,
    resumeDraft,
    discardDraft,
    isWorkingOut,
    isDraftModalOpen,
    openDraftModal,
    closeDraftModal,
  } = useWorkout();

  if (availableDrafts.length === 0 || isWorkingOut) return null;

  const firstDraft = availableDrafts[0];

  const handleDiscard = async (id: string) => {
    const shouldDiscard = await confirm({
      title: t('draft.discardTitle'),
      message: t('draft.discardMessage'),
      confirmLabel: t('draft.discard'),
      destructive: true,
    });
    if (shouldDiscard) {
      await discardDraft(id);
    }
  };

  const single = availableDrafts.length === 1;

  return (
    <>
      <GlassSurface material="regular" lens radius={CAPSULE_HEIGHT / 2} style={styles.capsule}>
        <Pause size={16} color={colors.warning} fill={colors.warning} />
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={1}>
            {single
              ? firstDraft.workout.name
              : getPausedWorkoutCountLabel(availableDrafts.length, t)}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {single
              ? t('draft.pausedAt', {
                  duration: formatDuration(firstDraft.workout.durationSeconds || 0, t),
                })
              : t('draft.pickOne')}
          </Text>
        </View>
        {single ? (
          <>
            <GlassPressable
              material="clear"
              radius={20}
              swell={swell.small}
              style={styles.round}
              onPress={() => handleDiscard(firstDraft.workout.id)}
              accessibilityLabel={t('draft.discardPausedA11y')}
            >
              <Trash2 size={16} color={colors.danger} />
            </GlassPressable>
            <GlassPressable
              material="chalk"
              radius={20}
              swell={swell.small}
              style={styles.action}
              onPress={() => resumeDraft(firstDraft)}
              accessibilityLabel={t('draft.continuePausedA11y')}
            >
              <Play size={13} color={colors.onPrimary} fill={colors.onPrimary} />
              <Text style={styles.actionText}>{t('draft.continue')}</Text>
            </GlassPressable>
          </>
        ) : (
          <GlassPressable
            material="chalk"
            radius={20}
            swell={swell.small}
            style={styles.action}
            onPress={openDraftModal}
            accessibilityLabel={t('draft.reviewA11y')}
          >
            <List size={14} color={colors.onPrimary} />
            <Text style={styles.actionText}>{t('draft.review')}</Text>
          </GlassPressable>
        )}
      </GlassSurface>

      <DraftRecoveryModal
        visible={isDraftModalOpen}
        drafts={availableDrafts}
        onResume={d => resumeDraft(d)}
        onDiscard={handleDiscard}
        onClose={closeDraftModal}
      />
    </>
  );
};

const styles = StyleSheet.create({
  capsule: {
    height: CAPSULE_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 20,
    paddingRight: 8,
  },
  body: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  meta: { marginTop: 1, color: colors.warning, fontSize: 12, fontWeight: '500' },
  round: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  action: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  actionText: { color: colors.onPrimary, fontSize: 14, fontWeight: '600' },
});
