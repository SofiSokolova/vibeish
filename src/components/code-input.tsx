import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';

type CodeInputProps = {
  label: string;
  /** How many digits the code has. */
  length: number;
  value: string;
  onChangeText: (code: string) => void;
  /** Called with the full code as soon as the last digit is in. */
  onComplete?: (code: string) => void;
  error?: string | null;
  editable?: boolean;
  autoFocus?: boolean;
};

/**
 * A one-time code shown as one box per digit. Underneath is a single invisible text
 * field, so typing, deleting, pasting and the system's code autofill all work as usual,
 * and screen readers meet one labelled field instead of many.
 */
export function CodeInput({
  label,
  length,
  value,
  onChangeText,
  onComplete,
  error,
  editable = true,
  autoFocus = false,
}: CodeInputProps) {
  const theme = useTheme();
  const fx = useEffects();
  const [focused, setFocused] = useState(autoFocus);
  const activeIndex = Math.min(value.length, length - 1);

  function cellBorder(index: number) {
    if (error) return theme.danger;
    return focused && index === activeIndex ? theme.picked : fx.glassBorder;
  }

  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{label}</ThemedText>
      <View>
        <View aria-hidden style={styles.cells}>
          {Array.from({ length }, (_, index) => (
            <View key={index} style={[styles.cell, { backgroundColor: fx.glass, borderColor: cellBorder(index) }]}>
              <ThemedText style={styles.digit}>{value[index] ?? ''}</ThemedText>
            </View>
          ))}
        </View>
        <TextInput
          value={value}
          onChangeText={(text) => {
            const code = text.replace(/\D/g, '').slice(0, length);
            onChangeText(code);
            if (code.length === length && code !== value) onComplete?.(code);
          }}
          // The cursor always stays at the end, so a tap on any box never puts digits in the middle.
          selection={{ start: value.length, end: value.length }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          editable={editable}
          autoFocus={autoFocus}
          accessibilityLabel={label}
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          inputMode="numeric"
          keyboardType="number-pad"
          caretHidden
          style={styles.input}
        />
      </View>
      {error ? (
        <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.two,
  },
  cells: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  // The boxes share the width of the field.
  cell: {
    flex: 1,
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: 800,
  },
  // Covers the boxes, so a tap anywhere on them focuses the field, but stays invisible.
  input: {
    ...StyleSheet.absoluteFill,
    opacity: 0,
  },
});
