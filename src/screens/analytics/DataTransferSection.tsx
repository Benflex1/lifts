import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  ChevronRight,
  Download,
  FileSpreadsheet,
  ListPlus,
  Share2,
  Upload,
} from 'lucide-react-native';
import { useI18n } from '../../i18n';
import { CsvImportModal } from '../../components/CsvImportModal';
import { RoutineImportModal } from '../../components/RoutineImportModal';
import { colors, slate } from '../../theme';
import { Gym } from '../../types';
import type { BackupTransfer } from '../../hooks/useBackupTransfer';
import type { CsvImportFlow } from '../../hooks/useCsvImportFlow';

/**
 * ARCH-02: the Tools tab's data-ownership card (backup download / share / restore) and the CSV
 * import modal driven by useCsvImportFlow.
 */
export function DataTransferSection({
  backup,
  csv,
  gyms,
  onRoutinesImported,
}: {
  backup: BackupTransfer;
  csv: CsvImportFlow;
  gyms: Gym[];
  /** Runs after a routine import saved something, so the routine lists reload. */
  onRoutinesImported?: () => void | Promise<void>;
}) {
  const { t } = useI18n();
  const [showRoutineImport, setShowRoutineImport] = useState(false);
  return (
    <>
      {/* Data Ownership */}
      <Text style={styles.groupHeading}>{t('data.groupTitle')}</Text>
      <View style={styles.listCard}>
        <TouchableOpacity
          style={[styles.listRow]}
          onPress={backup.saveBackup}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('data.saveBackup')}
        >
          <View style={styles.listRowIcon}>
            <Download size={18} color={colors.textSoft} />
          </View>
          <View style={styles.listRowText}>
            <Text style={styles.listRowTitle}>{t('data.saveBackup')}</Text>
            <Text style={styles.listRowSub}>{t('data.saveBackupSub')}</Text>
          </View>
          <ChevronRight size={18} color={colors.textFaint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.listRow, styles.listRowDivider]}
          onPress={backup.shareBackup}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('data.shareBackupA11y')}
        >
          <View style={styles.listRowIcon}>
            <Share2 size={18} color={colors.textSoft} />
          </View>
          <View style={styles.listRowText}>
            <Text style={styles.listRowTitle}>{t('data.shareBackup')}</Text>
            <Text style={styles.listRowSub}>{t('data.shareBackupSub')}</Text>
          </View>
          <ChevronRight size={18} color={colors.textFaint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.listRow, styles.listRowDivider]}
          onPress={backup.restoreBackup}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('data.restoreBackupA11y')}
        >
          <View style={styles.listRowIcon}>
            <Upload size={18} color={colors.textSoft} />
          </View>
          <View style={styles.listRowText}>
            <Text style={styles.listRowTitle}>{t('data.restoreBackup')}</Text>
            <Text style={styles.listRowSub}>{t('data.restoreBackupSub')}</Text>
          </View>
          <ChevronRight size={18} color={colors.textFaint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.listRow,
            styles.listRowDivider,
            backup.isExportingCsv && styles.rowDisabled,
          ]}
          onPress={backup.exportCsv}
          disabled={backup.isExportingCsv}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('data.exportCsv')}
          accessibilityState={{ disabled: backup.isExportingCsv }}
        >
          <View style={styles.listRowIcon}>
            <FileSpreadsheet size={18} color={colors.textSoft} />
          </View>
          <View style={styles.listRowText}>
            <Text style={styles.listRowTitle}>{t('data.exportCsv')}</Text>
            <Text style={styles.listRowSub}>{t('data.exportCsvSub')}</Text>
          </View>
          <ChevronRight size={18} color={colors.textFaint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.listRow, styles.listRowDivider]}
          onPress={csv.startImport}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('data.importCsvA11y')}
        >
          <View style={styles.listRowIcon}>
            <FileSpreadsheet size={18} color={colors.textSoft} />
          </View>
          <View style={styles.listRowText}>
            <Text style={styles.listRowTitle}>{t('data.importCsv')}</Text>
            <Text style={styles.listRowSub}>{t('data.importCsvSub')}</Text>
          </View>
          <ChevronRight size={18} color={colors.textFaint} />
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.listRow, styles.listRowDivider]}
          onPress={() => setShowRoutineImport(true)}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t('data.importRoutinesA11y')}
        >
          <View style={styles.listRowIcon}>
            <ListPlus size={18} color={colors.textSoft} />
          </View>
          <View style={styles.listRowText}>
            <Text style={styles.listRowTitle}>{t('data.importRoutines')}</Text>
            <Text style={styles.listRowSub}>{t('data.importRoutinesSub')}</Text>
          </View>
          <ChevronRight size={18} color={colors.textFaint} />
        </TouchableOpacity>
      </View>
      <Text style={styles.dataFootnote}>{t('data.footnote')}</Text>

      <RoutineImportModal
        visible={showRoutineImport}
        onClose={() => setShowRoutineImport(false)}
        onImported={async () => {
          await onRoutinesImported?.();
        }}
      />

      <CsvImportModal
        visible={csv.preview !== null}
        preview={csv.preview}
        fileName={csv.fileName}
        gyms={gyms}
        selectedGymId={csv.gymId}
        onSelectGymId={csv.selectGym}
        skipDuplicates={csv.skipDuplicates}
        onToggleSkipDuplicates={csv.toggleSkipDuplicates}
        onConfirmImport={csv.confirmImport}
        onClose={csv.closePreview}
        isImporting={csv.isImporting}
        onAssignExercise={csv.assignExercise}
        onSetCustomExercise={csv.setCustomExercise}
      />
    </>
  );
}

const styles = StyleSheet.create({
  groupHeading: {
    color: colors.textSecondary,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
    marginBottom: 8,
    marginLeft: 4,
  },
  listCard: {
    ...slate,
    borderRadius: 20,
    overflow: 'hidden',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  rowDisabled: {
    opacity: 0.5,
  },
  listRowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderStrong,
  },
  listRowIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listRowSub: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 2,
  },
  listRowText: {
    flex: 1,
  },
  listRowTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  dataFootnote: {
    color: colors.textFaint,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 14,
    paddingHorizontal: 24,
    lineHeight: 17,
  },
});
