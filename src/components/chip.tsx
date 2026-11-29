import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useTheme } from '@/hooks/use-theme';

type ChipProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** `radio` when only one chip in the group can be chosen, `checkbox` when several can. */
  role?: 'radio' | 'checkbox';
};

/** A choice in a wrapping row of options, such as a language or a city: what is chosen glows in the picked color. */
export function Chip({ label, selected, onPress, role = 'radio' }: ChipProps) {
  const theme = useTheme();

  return (
    <Pressable
      // aria-* rather than accessibilityState, which React Native for Web no longer reads.
      role={role}
      aria-checked={selected}
      aria-label={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected
          ? { borderColor: theme.picked, backgroundColor: `${theme.picked}1F` }
          : // The faint border keeps a chip visible where its background matches the surface, as in dialogs.
            { borderColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <ThemedText style={[styles.label, { color: selected ? theme.picked : theme.textSecondary }]}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
  },
  label: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  pressed: {
    opacity: 0.7,
  },
});
