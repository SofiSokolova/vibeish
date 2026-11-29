import { Pressable, StyleSheet } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { useEffects, useTheme } from '@/hooks/use-theme';

type RoundButtonProps = {
  icon: IconName;
  /** What the button does, read out instead of the icon. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

/** A round glass button with an icon, as in screen headers: back, close or settings. */
export function RoundButton({ icon, label, onPress, disabled = false }: RoundButtonProps) {
  const theme = useTheme();
  const fx = useEffects();

  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: fx.glass, borderColor: fx.glassBorder, boxShadow: fx.glassShadow },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <Icon name={icon} color={theme.text} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.4,
  },
});
