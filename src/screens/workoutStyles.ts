import { StyleSheet } from 'react-native';
import { colors, radii, slate, type } from '../theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 120,
  },

  // Start an empty workout: chalk glass when it leads, clear glass once a rotation does.
  quickStart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 68,
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 18,
    marginTop: 4,
    marginBottom: 32,
  },
  quickStartQuiet: {
    minHeight: 56,
    paddingVertical: 8,
    paddingLeft: 10,
  },
  quickStartIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.black,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickStartIconQuiet: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
  },
  quickStartInfo: {
    flex: 1,
  },
  quickStartTitle: {
    color: colors.onPrimary,
    fontSize: 17,
    fontWeight: '600',
  },
  quickStartSubtitle: {
    color: colors.onPrimary,
    opacity: 0.6,
    fontSize: 13,
    fontWeight: '500',
    marginTop: 1,
  },
  quickStartTitleQuiet: {
    color: colors.text,
    fontSize: 15,
  },
  quickStartSubtitleQuiet: {
    color: colors.textMuted,
    opacity: 1,
  },

  makeRotation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  makeRotationIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  makeRotationText: {
    flex: 1,
  },
  makeRotationTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  makeRotationSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 1,
  },

  sectionHeader: {
    paddingHorizontal: 4,
  },
  folderChipsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  folderChipsScroll: {
    flex: 1,
  },
  folderChipsContainer: {
    gap: 8,
    paddingRight: 8,
  },

  // Routine card: slate content, a round chalk start at the right edge.
  routineCard: {
    ...slate,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
    borderRadius: radii.xl,
    paddingVertical: 16,
    paddingLeft: 18,
    paddingRight: 12,
    marginBottom: 10,
  },
  routineBody: {
    flex: 1,
    minWidth: 0,
  },
  routineSide: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: -6,
  },
  routineName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 22,
    marginBottom: 6,
  },
  routineMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  routineMeta: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  metaTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surfaceAlt,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  supersetTag: {
    backgroundColor: colors.purpleSoft,
  },
  metaTagText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  exPreview: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },

  emptyRoutinesBox: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 24,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 4,
  },
  emptyFolderBox: {
    padding: 30,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
  },

  // This week: day beads over three condensed stats.
  weekCard: {
    ...slate,
    borderRadius: radii.xl,
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 18,
    marginBottom: 12,
  },
  weekHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  weekTitle: {
    ...type.headline,
    color: colors.text,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.warningSoft,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  streakText: {
    color: colors.warning,
    fontSize: 12,
    fontWeight: '600',
  },
  weekDays: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  weekDay: {
    alignItems: 'center',
    gap: 7,
  },
  weekBead: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekBeadFuture: {
    borderColor: colors.border,
  },
  weekBeadToday: {
    borderWidth: 2,
    borderColor: colors.text,
  },
  weekBeadTrained: {
    borderWidth: 0,
    backgroundColor: colors.primary,
  },
  weekDayLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  weekDayLabelToday: {
    color: colors.text,
    fontWeight: '600',
  },
  weekStats: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
    paddingTop: 14,
  },
  weekStat: {
    flex: 1,
  },
  weekStatValue: {
    ...type.number,
    color: colors.text,
    fontSize: 26,
    lineHeight: 30,
  },
  weekStatLabel: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 1,
  },
});
