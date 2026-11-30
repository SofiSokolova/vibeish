import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { usePhotoUrl } from '@/lib/avatar';

type AvatarProps = {
  /** The photo's path in Storage, or null for someone without a photo. */
  path: string | null;
  /** The first letter stands in for the photo until it loads, or when there is none. */
  name: string;
  size: number;
  /** A local photo shown instead, such as a new one that is not saved yet. */
  previewUri?: string | null;
  /** Colours for the letter when there is no photo: a background (a colour or gradient), the letter and a glow. */
  tint?: { background: string; text: string; shadow?: string };
};

/** A round profile photo. It sits next to the person's name, so screen readers skip it. */
export function Avatar({ path, name, size, previewUri, tint }: AvatarProps) {
  const theme = useTheme();
  const signedUrl = usePhotoUrl(previewUri ? null : path);
  const letter = Array.from(name.trim())[0]?.toUpperCase() ?? '';

  let face: ReactNode;
  if (previewUri) {
    face = <Image source={{ uri: previewUri }} style={StyleSheet.absoluteFill} contentFit="cover" />;
  } else if (signedUrl && path) {
    // The link changes every time, the path does not, so the path is the cache key.
    face = (
      <Image
        source={{ uri: signedUrl, cacheKey: path }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={150}
      />
    );
  } else {
    face = (
      <ThemedText
        themeColor="textSecondary"
        style={[
          { fontSize: size * 0.4, lineHeight: size * 0.5, fontWeight: 600 },
          tint && { color: tint.text, fontWeight: 800 },
        ]}>
        {letter}
      </ThemedText>
    );
  }

  return (
    <View
      aria-hidden
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2 },
        tint
          ? { backgroundImage: tint.background, boxShadow: tint.shadow }
          : { backgroundColor: theme.backgroundElement },
      ]}>
      {face}
    </View>
  );
}

/** How thick the gradient ring is. */
const RING = 3;

/** A profile photo in the glowing gradient ring of the profile screen, with the letter on a plain circle. */
export function RingedAvatar(props: Omit<AvatarProps, 'tint'>) {
  const theme = useTheme();
  const fx = useEffects();
  const plain = `linear-gradient(${theme.backgroundElement}, ${theme.backgroundElement})`;

  return (
    <View
      aria-hidden
      style={[
        styles.ring,
        { borderRadius: props.size / 2 + RING, backgroundImage: fx.avatarRing.background, boxShadow: fx.avatarRing.shadow },
      ]}>
      <Avatar {...props} tint={{ background: plain, text: theme.text }} />
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    padding: RING,
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
