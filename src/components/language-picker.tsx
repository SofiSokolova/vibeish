import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/chip';
import { Dialog } from '@/components/dialog';
import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { isAppLanguage, LANGUAGE_NAMES, SUPPORTED_LANGUAGES, setAppLanguage, type AppLanguage } from '@/i18n';

/** Interface language choice. The names are never translated, so everyone finds their own. */
export function LanguagePicker({
  label,
  showLabel = true,
  onChoose,
}: {
  /** Names the choice; also read out for the group of languages. */
  label: string;
  /** False inside a dialog whose title already says it. */
  showLabel?: boolean;
  onChoose?: (language: AppLanguage) => void;
}) {
  const { i18n } = useTranslation();

  return (
    <View style={styles.group}>
      {showLabel ? <ThemedText type="smallBold">{label}</ThemedText> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.options}>
        {SUPPORTED_LANGUAGES.map((language) => (
          <Chip
            key={language}
            label={LANGUAGE_NAMES[language]}
            selected={language === i18n.resolvedLanguage}
            onPress={() => {
              setAppLanguage(language);
              onChoose?.(language);
            }}
          />
        ))}
      </View>
    </View>
  );
}

/** The current interface language as a small button that opens the list in a dialog. */
export function LanguageButton() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const [open, setOpen] = useState(false);
  const current: AppLanguage = isAppLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : 'en';

  return (
    <>
      <Pressable
        role="button"
        aria-label={t('auth.languageLabel', { language: LANGUAGE_NAMES[current] })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: fx.glass, borderColor: fx.glassBorder, boxShadow: fx.glassShadow },
          pressed && styles.pressed,
        ]}>
        <Icon name={ICONS.language} color={theme.text} size={16} />
        <ThemedText style={styles.buttonText}>{LANGUAGE_NAMES[current]}</ThemedText>
        <Icon name={ICONS.chooseMore} color={theme.text} size={14} />
      </Pressable>
      <LanguageDialog visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Every interface language in a dialog, which closes as soon as one is picked. */
export function LanguageDialog({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();

  return (
    <Dialog visible={visible} title={t('auth.language')} closeLabel={t('common.done')} onClose={onClose}>
      <LanguagePicker label={t('auth.language')} showLabel={false} onChoose={onClose} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: Spacing.two,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
  },
  buttonText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 700,
  },
  pressed: {
    opacity: 0.7,
  },
});
