import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';

type TextFieldProps = TextInputProps & {
  label: string;
  /** Shown under the field while there is no error. */
  hint?: string;
  error?: string | null;
  /** Shown at the end of the label's line, such as how many characters are used. */
  counter?: string;
  /** Draws an outline: in a dialog, which has the field's own color, the field needs one to be seen. */
  outlined?: boolean;
};

/** A labelled text input with an optional hint or error underneath. */
export function TextField({ label, hint, error, counter, outlined, style, ...props }: TextFieldProps) {
  const theme = useTheme();
  const fx = useEffects();
  const note = error ?? hint;
  const borderColor = outlined ? theme.border : theme.backgroundElement;

  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <ThemedText type="smallBold" style={styles.label}>
          {label}
        </ThemedText>
        {counter ? (
          <ThemedText type="small" themeColor="textSecondary" aria-hidden>
            {counter}
          </ThemedText>
        ) : null}
      </View>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={note ?? undefined}
        placeholderTextColor={theme.textSecondary}
        style={[
          styles.input,
          props.multiline && styles.multiline,
          {
            color: theme.text,
            backgroundColor: outlined ? fx.glass : theme.backgroundElement,
            borderColor: error ? theme.danger : borderColor,
          },
          style,
        ]}
        {...props}
      />
      {note ? (
        <ThemedText
          type="small"
          themeColor={error ? 'danger' : 'textSecondary'}
          accessibilityLiveRegion={error ? 'polite' : 'none'}>
          {note}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.two,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.three,
  },
  label: {
    flex: 1,
  },
  input: {
    minHeight: 48,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
    fontFamily: Fonts.sans,
    fontSize: 16,
  },
  multiline: {
    minHeight: 104,
    paddingVertical: Spacing.three,
    textAlignVertical: 'top',
  },
});
