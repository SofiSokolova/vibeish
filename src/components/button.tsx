import { ActivityIndicator, Pressable, StyleSheet, type PressableProps } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';

/**
 * `primary` for the main action of a screen, `accent` for one in the neon gradient (such as
 * publishing a meetup), `secondary` for others, `danger` for one that destroys something (such
 * as deleting the account), `dangerFilled` for confirming such a step in a sheet, like blocking
 * someone, `link` for quiet text actions.
 */
export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'danger' | 'dangerFilled' | 'link';

type ButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  title: string;
  variant?: ButtonVariant;
  /** An icon before the title, in the title's color. */
  icon?: IconName;
  /** Shows a spinner and ignores presses while an action is running. */
  loading?: boolean;
};

export function Button({ title, variant = 'primary', icon, loading = false, disabled, ...props }: ButtonProps) {
  const theme = useTheme();
  const fx = useEffects();
  const inactive = Boolean(disabled) || loading;

  // The accent button's gradient is a background image of its own.
  const backgrounds: Record<ButtonVariant, string> = {
    primary: theme.text,
    accent: 'transparent',
    secondary: fx.glass,
    danger: fx.glass,
    dangerFilled: theme.danger,
    link: 'transparent',
  };
  const colors: Record<ButtonVariant, string> = {
    primary: theme.background,
    accent: fx.create.icon,
    secondary: theme.text,
    danger: theme.danger,
    dangerFilled: theme.background,
    link: theme.textSecondary,
  };
  const background = backgrounds[variant];
  const color = colors[variant];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      aria-disabled={inactive}
      aria-busy={loading}
      disabled={inactive}
      style={({ pressed }) => [
        variant === 'link' ? styles.link : styles.button,
        { backgroundColor: background },
        variant === 'accent' && { backgroundImage: fx.create.background },
        // Glass with a faint edge, which keeps it visible on cards and in dialogs too.
        (variant === 'secondary' || variant === 'danger') && { borderWidth: 1, borderColor: theme.border },
        pressed && styles.pressed,
        Boolean(disabled) && !loading && styles.disabled,
      ]}
      {...props}>
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {icon ? <Icon name={icon} color={color} size={18} /> : null}
          <ThemedText
            type={variant === 'link' ? 'small' : 'default'}
            style={[
              { color },
              variant === 'link' && styles.linkText,
              (variant === 'accent' || variant === 'dangerFilled') && styles.accentText,
            ]}>
            {title}
          </ThemedText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.four,
    borderRadius: Spacing.three,
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  link: {
    minHeight: 40,
    paddingVertical: Spacing.two,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  linkText: {
    textDecorationLine: 'underline',
  },
  accentText: {
    fontWeight: 800,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
