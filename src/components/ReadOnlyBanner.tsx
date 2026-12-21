import React, { useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { AppTouchable } from './ui';
import { AlertCircle } from 'lucide-react-native';
import { useStorage } from '../context/StorageContext';
import { colors, radii } from '../theme';
import { useI18n } from '../i18n';

export function ReadOnlyBanner() {
  const { isReadOnly, takeOverLease } = useStorage();
  const { t } = useI18n();
  const [loading, setLoading] = useState(false);

  if (!isReadOnly) {
    return null;
  }

  const handleTakeOver = async () => {
    setLoading(true);
    try {
      await takeOverLease();
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.banner}>
      <View style={styles.content}>
        <AlertCircle size={18} color={colors.warning} style={styles.icon} />
        <View style={styles.textContainer}>
          <Text style={styles.title}>{t('dialogs.readOnly.title')}</Text>
          <Text style={styles.description}>{t('dialogs.readOnly.description')}</Text>
        </View>
      </View>
      <AppTouchable
        style={styles.actionButton}
        onPress={handleTakeOver}
        disabled={loading}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={t('dialogs.readOnly.takeOverA11y')}
        accessibilityState={{ busy: loading, disabled: loading }}
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors.onPrimary} />
        ) : (
          <Text style={styles.actionText}>{t('dialogs.readOnly.takeOver')}</Text>
        )}
      </AppTouchable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginHorizontal: 12,
    marginTop: 8,
    paddingLeft: 16,
    paddingRight: 10,
    paddingVertical: 12,
    borderRadius: radii.xl,
    backgroundColor: colors.warningSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.warning,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  content: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  icon: {
    marginTop: 1,
    alignSelf: 'flex-start',
  },
  textContainer: {
    flex: 1,
  },
  title: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  description: {
    color: colors.textSecondary,
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  actionButton: {
    minWidth: 92,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.warning,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: {
    color: colors.onPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
});
