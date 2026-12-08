import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type LocationBlockProps = {
  /** The place's name, or null while none is picked: then `chooseLabel` shows and the map asks. */
  name: string | null;
  /** The address or city under the name. */
  details?: string;
  /** What screen readers say for the block. */
  label: string;
  /** Opens the choice of place; without it the block only shows where the meetup is. */
  onPress?: () => void;
  chooseLabel?: string;
  error?: boolean;
};

/**
 * The «location block»: where a meetup is, with the place on the left and a small map on the
 * right. The create form opens the place search from it; the meetup's screen only shows it.
 */
export function LocationBlock({ name, details, label, onPress, chooseLabel, error = false }: LocationBlockProps) {
  const theme = useTheme();

  let content: ReactNode;
  if (name) {
    content = (
      <>
        <View style={styles.nameRow}>
          <Icon name={ICONS.place} color={theme.picked} size={18} />
          <ThemedText numberOfLines={2} style={[styles.name, { color: theme.picked }]}>
            {name}
          </ThemedText>
        </View>
        {details ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {details}
          </ThemedText>
        ) : null}
      </>
    );
  } else {
    content = <ThemedText style={[styles.name, { color: theme.picked }]}>{chooseLabel}</ThemedText>;
  }

  return (
    <View
      style={[
        styles.block,
        { borderColor: error ? theme.danger : `${theme.picked}55`, backgroundColor: theme.backgroundElement },
      ]}>
      {onPress ? (
        <Pressable
          role="button"
          aria-label={label}
          onPress={onPress}
          style={({ pressed }) => [styles.address, pressed && styles.pressed]}>
          {content}
        </Pressable>
      ) : (
        <View accessible aria-label={label} style={styles.address}>
          {content}
        </View>
      )}
      <MapSketch known={name !== null} />
    </View>
  );
}

/**
 * A drawing that stands in for the map until the app shows real maps: streets and a pin, or
 * a question mark while no place is picked.
 */
function MapSketch({ known }: { known: boolean }) {
  const theme = useTheme();
  return (
    <View aria-hidden style={[styles.map, { borderLeftColor: `${theme.picked}33`, backgroundColor: theme.backgroundSelected }]}>
      <View style={[styles.street, styles.streetAcross, { backgroundColor: theme.border }]} />
      <View style={[styles.street, styles.streetDown, { backgroundColor: theme.border }]} />
      <View style={[styles.pin, { borderColor: known ? theme.accent : theme.textSecondary, backgroundColor: theme.background }]}>
        {known ? null : <ThemedText style={[styles.question, { color: theme.textSecondary }]}>?</ThemedText>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: {
    flexDirection: 'row',
    minHeight: 112,
    overflow: 'hidden',
    borderRadius: 18,
    borderWidth: 1,
  },
  address: {
    flex: 55,
    justifyContent: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.three,
    paddingHorizontal: 14,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 800,
  },
  map: {
    flex: 45,
    alignItems: 'center',
    justifyContent: 'center',
    borderLeftWidth: 1,
  },
  street: {
    position: 'absolute',
  },
  streetAcross: {
    left: 0,
    right: 0,
    top: '68%',
    height: 5,
    transform: [{ rotate: '-6deg' }],
  },
  streetDown: {
    top: 0,
    bottom: 0,
    left: '28%',
    width: 5,
  },
  pin: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  question: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 800,
  },
  pressed: {
    opacity: 0.7,
  },
});
