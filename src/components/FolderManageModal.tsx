import React, { useState } from 'react';
import { Modal, View, Text, StyleSheet, TextInput } from 'react-native';
import { AppTouchable } from './ui';
import { X, Edit2, Trash2, Check } from 'lucide-react-native';
import { renameFolder, deleteFolder } from '../database/db';
import { useDialog } from '../context/DialogContext';
import { colors } from '../theme';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { sheetChrome } from './sheetChrome';
import { useI18n } from '../i18n';

interface Props {
  visible: boolean;
  folders: string[];
  onClose: () => void;
  onFoldersChanged: () => void;
  /** Keeps a folder's rotation attached to it. Failures are reported by the caller. */
  onFolderRenamed?: (oldName: string, newName: string) => Promise<void>;
  onFolderDeleted?: (name: string) => Promise<void>;
}

export const FolderManageModal: React.FC<Props> = ({
  visible,
  folders,
  onClose,
  onFoldersChanged,
  onFolderRenamed,
  onFolderDeleted,
}) => {
  const { confirm, notify } = useDialog();
  const { t } = useI18n();
  const [editingFolder, setEditingFolder] = useState<string | null>(null);
  const [newName, setNewName] = useState('');

  const handleRename = async (oldName: string) => {
    if (!newName.trim() || newName === oldName) {
      setEditingFolder(null);
      return;
    }
    try {
      await renameFolder(oldName, newName.trim());
      await onFolderRenamed?.(oldName, newName.trim()).catch(() => {});
      onFoldersChanged();
    } catch (e) {
      await notify({ title: t('common.error'), message: t('routines.folder.renameFailed') });
    }
    setEditingFolder(null);
    setNewName('');
  };

  const handleDelete = async (name: string) => {
    const shouldDelete = await confirm({
      title: t('routines.folder.deleteTitle'),
      message: t('routines.folder.deleteMessage', { name }),
      confirmLabel: t('common.delete'),
      destructive: true,
    });
    if (!shouldDelete) return;

    try {
      await deleteFolder(name);
      await onFolderDeleted?.(name).catch(() => {});
      onFoldersChanged();
    } catch (e) {
      await notify({ title: t('common.error'), message: t('routines.folder.deleteFailed') });
    }
  };

  // A11Y-04: modal container traps screen-reader focus and takes iOS focus on open.

  const modalA11yRef = useModalAccessibility(visible);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View ref={modalA11yRef} accessibilityViewIsModal style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.title}>{t('routines.folder.manageTitle')}</Text>
            <AppTouchable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('routines.folder.closeA11y')}
            >
              <X color={colors.textSecondary} size={22} />
            </AppTouchable>
          </View>

          {folders.length === 0 ? (
            <Text style={styles.emptyText}>{t('routines.folder.none')}</Text>
          ) : (
            folders.map(f => (
              <View key={f} style={styles.folderRow}>
                {editingFolder === f ? (
                  <>
                    <TextInput
                      style={styles.renameInput}
                      value={newName}
                      onChangeText={setNewName}
                      autoFocus
                      onSubmitEditing={() => handleRename(f)}
                    />
                    <AppTouchable
                      onPress={() => handleRename(f)}
                      style={styles.confirmBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t('routines.folder.saveNameA11y', { name: f })}
                    >
                      <Check size={18} color={colors.success} />
                    </AppTouchable>
                  </>
                ) : (
                  <>
                    <Text style={styles.folderName}>{f}</Text>
                    <View style={styles.actions}>
                      <AppTouchable
                        onPress={() => {
                          setEditingFolder(f);
                          setNewName(f);
                        }}
                        style={styles.iconBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t('routines.folder.renameA11y', { name: f })}
                      >
                        <Edit2 size={16} color={colors.textSecondary} />
                      </AppTouchable>
                      <AppTouchable
                        onPress={() => handleDelete(f)}
                        style={styles.iconBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t('routines.folder.deleteA11y', { name: f })}
                      >
                        <Trash2 size={16} color={colors.danger} />
                      </AppTouchable>
                    </View>
                  </>
                )}
              </View>
            ))
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { ...sheetChrome.scrim, justifyContent: 'center', padding: 24 },
  container: {
    ...sheetChrome.dialog,
    padding: 20,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: { color: colors.text, fontSize: 18, fontWeight: '700' },
  emptyText: { color: colors.textMuted, fontSize: 14, textAlign: 'center', paddingVertical: 20 },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  folderName: { color: colors.text, fontSize: 15, fontWeight: '600', flex: 1 },
  actions: { flexDirection: 'row', gap: 8 },
  iconBtn: { padding: 8, borderRadius: 8, backgroundColor: colors.surfaceAlt },
  renameInput: {
    flex: 1,
    backgroundColor: colors.border,
    borderRadius: 8,
    color: colors.text,
    fontSize: 15,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
  },
  confirmBtn: { padding: 8, borderRadius: 8, backgroundColor: colors.successSoft },
});
