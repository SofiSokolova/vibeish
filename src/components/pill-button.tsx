import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useEffects, useTheme } from '@/hooks/use-theme';

type PillButtonProps = {
  title: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  /** `danger` for removing something, like the profile photo. */
  tone?: 'default' | 'danger';
};

/** A small round-ended glass button for actions next to content, like «Edit profile». */
export function PillButton({ title, onPress, loading = false, disabled = false, tone = 'default' }: PillButtonProps) {
  const theme = useTheme();
  const fx = useEffects();
  const inactive = disabled || loading;
  const color = tone === 'danger' ? theme.danger : theme.text;

  return (
    <Pressable
      role="button"
      aria-label={title}
      aria-disabled={inactive}
      aria-busy={loading}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: fx.glass, borderColor: fx.glassBorder, boxShadow: fx.glassShadow },
        pressed && styles.pressed,
        disabled && !loading && styles.disabled,
      ]}>
      {loading ? <ActivityIndicator color={color} /> : <ThemedText style={[styles.title, { color }]}>{title}</ThemedText>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
  },
  title: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
