import Constants from 'expo-constants';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

const NAME = Constants.expoConfig?.name ?? '';

/**
 * The wordmark: the app's name over a pink and a cyan copy, shifted apart like a neon sign.
 * `size` is the font size: 24 in headers, larger on the sign-in screen.
 */
export function Logo({ size = 24 }: { size?: number }) {
  const theme = useTheme();
  const shift = size >= 40 ? 3 : 2;
  const word = [styles.word, { fontSize: size, lineHeight: Math.round(size * 1.25) }];

  return (
    <View accessible accessibilityRole="header" accessibilityLabel={NAME}>
      <ThemedText aria-hidden style={[word, styles.copy, { left: -shift, color: theme.brandPink }]}>
        {NAME}
      </ThemedText>
      <ThemedText aria-hidden style={[word, styles.copy, { left: shift, color: theme.brandCyan }]}>
        {NAME}
      </ThemedText>
      <ThemedText aria-hidden style={word}>
        {NAME}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  word: {
    fontWeight: 800,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  copy: {
    position: 'absolute',
    top: 0,
  },
});
