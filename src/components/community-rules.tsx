import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import type { ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** The community rules, each with its mark: a short text or an icon, in its own colour. */
const RULES = [
  { key: 'adults', mark: '18+', color: 'brandPink' },
  { key: 'respect', icon: ICONS.respect, color: 'levelBeginner' },
  { key: 'friendship', icon: ICONS.people, color: 'levelExperienced' },
  { key: 'safety', icon: ICONS.place, color: 'picked' },
  { key: 'ai', icon: ICONS.moderation, color: 'levelPro' },
  { key: 'report', icon: ICONS.report, color: 'accent' },
] as const satisfies readonly { key: string; mark?: string; icon?: IconName; color: ThemeColor }[];

/** The rules as cards: people agree to them in onboarding and can read them again in settings. */
export function CommunityRules() {
  const { t } = useTranslation();

  return (
    <View role="list" style={styles.rules}>
      {RULES.map((rule) => (
        <RuleCard key={rule.key} rule={rule} text={t(`onboarding.rules.list.${rule.key}`)} />
      ))}
    </View>
  );
}

function RuleCard({ rule, text }: { rule: (typeof RULES)[number]; text: string }) {
  const theme = useTheme();
  const color = theme[rule.color];

  return (
    <View role="listitem" style={[styles.rule, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
      <View aria-hidden style={[styles.mark, { backgroundColor: `${color}26` }]}>
        {'mark' in rule ? (
          <ThemedText style={[styles.markText, { color }]}>{rule.mark}</ThemedText>
        ) : (
          <Icon name={rule.icon} color={color} size={20} />
        )}
      </View>
      <ThemedText style={styles.text}>{text}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  rules: {
    gap: 10,
  },
  rule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  mark: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markText: {
    fontSize: 13,
    lineHeight: 16,
    fontWeight: 800,
  },
  text: {
    flex: 1,
    fontSize: 15,
    lineHeight: 21,
  },
});
