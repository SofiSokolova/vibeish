import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

/**
 * A section's small uppercase title, as on the profile and in settings, with an optional
 * button at the other end of the line, such as a pencil.
 */
export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  const theme = useTheme();

  return (
    <View style={[styles.row, action ? styles.withAction : null]}>
      <ThemedText role="heading" style={[styles.title, { color: theme.textSecondary }]}>
        {title}
      </ThemedText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // A 44-point button would make the line taller than the title; the line keeps the title's height.
  withAction: {
    marginVertical: -12,
  },
  title: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 800,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
});
