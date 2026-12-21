import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

export type IconName = SymbolViewProps['name'];

type IconProps = {
  /** SF Symbols name on iOS, Material Symbols name on Android and web (see src/constants/icons.ts). */
  name: IconName;
  color: string;
  size?: number;
};

/** A decorative icon. The control it sits in carries the label for screen readers. */
export function Icon({ name, color, size = 24 }: IconProps) {
  const { fontScale } = useWindowDimensions();

  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants">
      <SymbolView
        name={name}
        // Android draws the icon as text, so larger system text would make it outgrow its box and cut it off.
        size={size / fontScale}
        tintColor={color}
        style={[styles.box, { width: size, height: size }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
