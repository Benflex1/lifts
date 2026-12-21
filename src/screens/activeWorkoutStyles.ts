import { StyleSheet } from 'react-native';
import { colors, radii, slate, type } from '../theme';
import { sheetChrome } from '../components/sheetChrome';
import { STOPWATCH_SLOT_WIDTH } from './activeWorkout/activeWorkoutLogic';

export const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  // Floating header: one body of glass over the stream.
  headerFloat: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 10,
    zIndex: 20,
  },
  headerGlass: {
    overflow: 'hidden',
  },
  barButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  // Top App Bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 8,
    paddingLeft: 8,
    paddingRight: 8,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  topRightWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  finishBtn: {
    height: 40,
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 20,
    marginLeft: 2,
    backgroundColor: colors.primary,
    boxShadow: 'inset 0 1px 0 0 rgba(255, 255, 255, 0.9), inset 0 -2px 3px 0 rgba(0, 0, 0, 0.12)',
  },
  finishBtnText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  moreBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  btnDisabled: {
    opacity: 0.5,
  },

  // Metrics Strip (Lyfta Screenshot 2)
  metricsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
  },
  metricColumn: {
    flex: 1,
  },
  metricColLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },
  metricColValue: {
    ...type.number,
    color: colors.text,
    fontSize: 24,
    lineHeight: 28,
  },
  metricClock: {
    color: colors.live,
  },

  // Scroll Content
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 130,
  },

  // Collapsed Card (Lyfta Screenshot 1)
  collapsedCard: {
    ...slate,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    padding: 10,
    marginBottom: 8,
  },
  exerciseAvatar: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: colors.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  collapsedContent: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  collapsedTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  collapsedMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  collapsedSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  completedSubtitleText: {
    color: colors.success,
    fontWeight: '600',
  },
  collapsedActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  // Expanded Exercise Card
  exerciseCard: {
    ...slate,
    borderRadius: radii.xl,
    paddingTop: 12,
    paddingBottom: 10,
    paddingHorizontal: 10,
    marginBottom: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  exerciseTitleGroup: {
    flex: 1,
    marginLeft: 12,
    marginRight: 6,
  },
  exerciseName: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '600',
    marginBottom: 3,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  muscleBadge: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
    textTransform: 'capitalize',
    flexShrink: 1,
  },
  targetBadge: {
    color: colors.textSoft,
    backgroundColor: colors.surfaceHigh,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Note Row (Lyfta style)
  exerciseNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
    marginHorizontal: 2,
  },
  exerciseNoteInput: {
    flex: 1,
    color: colors.textSoft,
    fontSize: 13,
    padding: 0,
  },
  addNotePrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  addNotePromptText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },

  // Rest Timer Row (Lyfta style)
  restTimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.surfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  restTimerRowText: {
    color: colors.textSoft,
    fontSize: 12,
    fontWeight: '600',
  },

  // Table Header
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 6,
    marginBottom: 2,
  },
  colHeader: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '500',
  },

  // Set Rows
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    borderRadius: 12,
  },
  setRowCompleted: {
    backgroundColor: colors.surfaceAlt,
  },
  setBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    marginLeft: 2,
    borderWidth: 1,
  },
  setBadgeText: {
    ...type.number,
    fontSize: 17,
  },
  previousCell: {
    flex: 1,
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
  prBadgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  prOptionsBanner: {
    backgroundColor: '#78350F25',
    borderColor: '#F59E0B60',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
    gap: 6,
  },
  prOptionsBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  prOptionsBannerTitle: {
    color: colors.gold,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  prOptionsDetailText: {
    color: colors.goldLight,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  previousButton: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previousText: {
    ...type.number,
    color: colors.textSecondary,
    fontSize: 15,
  },
  previousTextClickable: {
    color: colors.textSoft,
    textDecorationLine: 'underline',
    textDecorationStyle: 'dotted',
    textDecorationColor: colors.textMuted,
  },
  previousPlaceholder: {
    color: colors.textFaint,
    fontSize: 14,
  },
  inputWrapWeight: {
    width: 76,
    paddingHorizontal: 3,
  },
  inputWrapReps: {
    width: 66,
    paddingHorizontal: 3,
    position: 'relative',
  },
  cellInput: {
    ...type.number,
    backgroundColor: colors.surfaceSunken,
    borderRadius: 12,
    height: 42,
    color: colors.text,
    fontSize: 21,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    boxShadow: 'inset 0 2px 3px 0 rgba(0, 0, 0, 0.6)',
  },
  inputCompleted: {
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    boxShadow: 'none',
    color: colors.text,
  },
  compactRpeBadge: {
    position: 'absolute',
    top: -6,
    right: 0,
    backgroundColor: colors.purpleSoft,
    borderColor: colors.purpleBorder,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  compactRpeText: {
    color: colors.purpleLight,
    fontSize: 9,
    fontWeight: '800',
  },
  // Stopwatch button on open timed rows, and the empty cell holding its place on completed rows.
  stopwatchSlot: {
    width: STOPWATCH_SLOT_WIDTH,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopwatchHeaderSpacer: {
    width: STOPWATCH_SLOT_WIDTH,
  },
  rpeColCell: {
    width: 44,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceSunken,
    borderWidth: 1,
    borderColor: colors.border,
    marginRight: 2,
  },
  rpeColCellText: {
    ...type.number,
    color: colors.textSecondary,
    fontSize: 16,
  },
  checkBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
    marginRight: 2,
  },
  checkBtnInactive: {
    backgroundColor: colors.surfaceHigh,
  },
  checkBtnActive: {
    backgroundColor: colors.success,
  },

  // Wide Add Set Button (Lyfta Style)
  addSetBtnWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 22,
    marginTop: 8,
    marginHorizontal: 2,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderStyle: 'dashed',
  },
  addSetBtnWideText: {
    color: colors.textSoft,
    fontSize: 14,
    fontWeight: '600',
  },

  // Add Exercise Main Button
  addExerciseMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 54,
    borderRadius: 27,
    gap: 8,
    marginTop: 8,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  addExerciseMainBtnText: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },

  // Modals & Sheets
  modalBackdrop: {
    ...sheetChrome.scrim,
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    ...sheetChrome.sheet,
    padding: 20,
  },
  setOptionsSheet: {
    ...sheetChrome.sheet,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  modalHeaderTitle: {
    ...sheetChrome.title,
    flexShrink: 1,
    marginRight: 12,
  },
  modalHeaderSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  optionsSection: {
    marginBottom: 18,
  },
  sectionLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  typeChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  typeChip: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  typeChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  typeChipText: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
  },
  typeChipTextActive: {
    color: colors.text,
  },

  // 1-Tap RPE Grid
  rpeSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  rpeSublabel: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '600',
  },
  rpeChipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  rpeChip: {
    width: '18%',
    aspectRatio: 1.3,
    backgroundColor: colors.surfaceAlt,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  rpeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  rpeChipText: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '700',
  },
  rpeChipTextActive: {
    color: colors.onPrimary,
  },
  rpeLegend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
    backgroundColor: colors.surfaceSunken,
    padding: 8,
    borderRadius: 8,
  },
  rpeLegendItem: {
    color: colors.textSecondary,
    fontSize: 11,
    marginRight: 6,
  },

  setOptionsActions: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  shortcutBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surfaceAlt,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  shortcutBtnText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  shortcutDeleteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.dangerSoft,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.dangerSoft,
  },
  shortcutDeleteText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '700',
  },
  doneModalBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  doneModalBtnText: {
    color: colors.onPrimary,
    fontSize: 15,
    fontWeight: '700',
  },

  // Menu items
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderStrong,
  },
  menuItemText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  menuItemDisabled: {
    opacity: 0.45,
  },
  menuItemDestructive: {
    borderBottomWidth: 0,
    marginTop: 4,
  },
  menuItemTextDestructive: {
    color: colors.danger,
    fontSize: 15,
    fontWeight: '600',
  },

  // Bottom of Card Actions Row (Add Set + Warmup)

  // Supersets & Giant Sets
  supersetGroupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceSunken,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderLeftWidth: 3,
    marginBottom: 6,
    marginTop: 4,
  },
  supersetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  supersetPillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  supersetCountText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  supersetConnectorWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginVertical: 4,
  },
  supersetConnectorLine: {
    width: 20,
    height: 2,
    borderRadius: 1,
    opacity: 0.6,
  },
  supersetConnectorText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  ssPositionBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    borderWidth: 1,
  },
  ssPositionText: {
    fontSize: 10,
    fontWeight: '700',
  },
  supersetFloatingCue: {
    position: 'absolute',
    bottom: 80,
    left: 12,
    right: 12,
    paddingLeft: 18,
    paddingRight: 14,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    zIndex: 900,
  },
  supersetCueBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: '#8B5CF625',
    borderWidth: 1,
    borderColor: '#8B5CF680',
  },
  supersetCueBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.purpleLight,
  },
  supersetCueText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
  },
  dropHelperBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: '#EC489940',
    gap: 6,
  },
  dropHelperTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#F472B6',
    letterSpacing: 0.5,
  },
  dropHelperDesc: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  dropChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dropChip: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: colors.surfaceSunken,
    borderWidth: 1,
    borderColor: colors.control,
    alignItems: 'center',
  },
  dropChipActive: {
    backgroundColor: '#EC489925',
    borderColor: '#EC4899',
  },
  dropChipPct: {
    fontSize: 10,
    fontWeight: '800',
    color: '#F472B6',
  },
  dropChipPctActive: {
    color: '#F472B6',
  },
  dropChipWeight: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.text,
    marginTop: 2,
  },
  dropChipWeightActive: {
    color: colors.text,
  },
  topBarTitleWrap: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 6,
  },
  topBarTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  topBarSubtitle: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  metricColValueMuted: {
    color: colors.textMuted,
  },
  progressTrack: {
    height: 3,
    marginHorizontal: 18,
    marginBottom: 10,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: colors.live,
  },
  exerciseMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  addExerciseMainBtnSolid: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  emptyWorkout: {
    alignItems: 'center',
    paddingTop: 48,
    paddingBottom: 28,
  },
  emptyWorkoutIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyWorkoutTitle: {
    ...type.title,
    color: colors.text,
    marginBottom: 4,
  },
  emptyWorkoutText: {
    color: colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
  },
  overloadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.successSoft,
  },
  overloadPillText: {
    color: colors.successLight,
    fontSize: 12,
    fontWeight: '700',
  },
  topBarDeload: {
    color: colors.warning,
  },
  deloadPill: {
    backgroundColor: colors.warningSoft,
  },
  deloadPillText: {
    color: colors.warning,
  },
});
