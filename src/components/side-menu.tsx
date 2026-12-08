import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { FieldError } from '@/components/form-controls';
import { Icon, type IconName } from '@/components/icon';
import { Logo } from '@/components/logo';
import { RoundButton } from '@/components/round-button';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { loadUnreadCounts } from '@/lib/chat';
import { setThemePreference, ThemePreference } from '@/lib/theme-preference';

const MENU_WIDTH = 300;
/** On narrow phones the dimmed feed still shows this much beside the menu. */
const MIN_GAP = 60;
/** Pushed this much further out when closed, so that its glow is hidden too. */
const SHADOW_ROOM = 48;
const OPEN_MS = 220;
const CLOSE_MS = 180;
/** How far the menu has to be dragged to the left, or how fast, for letting go to close it. */
const CLOSE_DISTANCE = 80;
const CLOSE_VELOCITY = 600;

/** The menu offers only these two; following the device's theme is chosen in settings. */
const MENU_THEMES = [ThemePreference.Light, ThemePreference.Dark];

type SideMenuProps = {
  visible: boolean;
  onClose: () => void;
};

/**
 * The menu that slides in from the left over the feed: the person's meetups, and at the
 * bottom the light or dark theme and signing out. The close button, a tap beside the menu,
 * a swipe to the left, the Android back button and Escape on the web close it.
 */
export function SideMenu({ visible, onClose }: SideMenuProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.min(MENU_WIDTH, screenWidth - MIN_GAP) + insets.left;
  // The menu stays on screen after closing until it has slid out.
  const [shown, setShown] = useState(visible);
  if (visible && !shown) setShown(true);
  // 0 when closed and 1 when open; drag follows a finger pulling the menu to the left.
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  // Unread chat messages across the person's meetups, counted each time the menu opens.
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let current = true;
    void loadUnreadCounts().then((counts) => {
      if (current && counts) setUnread([...counts.values()].reduce((sum, count) => sum + count, 0));
    });
    return () => {
      current = false;
    };
  }, [visible]);

  useEffect(() => {
    if (visible) {
      drag.set(0);
      progress.set(withTiming(1, { duration: OPEN_MS }));
    } else {
      progress.set(
        withTiming(0, { duration: CLOSE_MS }, (finished) => {
          if (finished) scheduleOnRN(setShown, false);
        }),
      );
    }
  }, [visible, progress, drag]);

  const pan = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-20, 20],
    onUpdate: (event) => {
      drag.set(Math.min(0, event.translationX));
    },
    onDeactivate: (event) => {
      if (event.translationX < -CLOSE_DISTANCE || event.velocityX < -CLOSE_VELOCITY) scheduleOnRN(onClose);
      else drag.set(withSpring(0));
    },
  });

  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress.get() - 1) * (width + SHADOW_ROOM) + drag.get() }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.get() * interpolate(drag.get(), [-width, 0], [0, 1], Extrapolation.CLAMP),
  }));

  function open(href: Href) {
    onClose();
    router.push(href);
  }

  return (
    <Modal
      visible={shown}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent>
      {/* Gestures inside a modal need a root of their own on Android. Nothing reacts while it slides out. */}
      <GestureHandlerRootView style={[styles.root, { pointerEvents: visible ? 'auto' : 'none' }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: fx.menu.backdrop }, backdropStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} focusable={false} />
        </Animated.View>

        <GestureDetector gesture={pan}>
          <Animated.View
            role="dialog"
            aria-modal
            aria-label={t('menu.title')}
            onAccessibilityEscape={onClose}
            style={[
              styles.panel,
              {
                width,
                paddingTop: insets.top + 16,
                paddingBottom: insets.bottom + 28,
                paddingLeft: insets.left + 16,
                backgroundColor: fx.menu.background,
                borderRightColor: fx.menu.border,
                boxShadow: fx.menu.shadow,
              },
              panelStyle,
            ]}>
            <View style={styles.top}>
              <Logo />
              <RoundButton icon={ICONS.close} label={t('nav.close')} onPress={onClose} />
            </View>

            <View style={styles.links}>
              <MenuLink
                icon={ICONS.meetups}
                label={t('meetups.mine')}
                accessibleLabel={unread > 0 ? t('menu.meetupsWithNew', { number: unread }) : undefined}
                badge={unread}
                color={theme.brandPink}
                onPress={() => open('/meetups')}
              />
            </View>

            <MenuFooter />
          </Animated.View>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

type MenuLinkProps = {
  icon: IconName;
  label: string;
  /** What screen readers say instead of the label, such as how many messages are new. */
  accessibleLabel?: string;
  /** New things there: a badge, and the row lit in its color. Nothing shows for 0. */
  badge?: number;
  color: string;
  onPress: () => void;
};

/** A place the menu leads to, with its icon on a tile in its own color. */
function MenuLink({ icon, label, accessibleLabel, badge = 0, color, onPress }: MenuLinkProps) {
  const theme = useTheme();
  return (
    <Pressable
      role="link"
      aria-label={accessibleLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [styles.link, (pressed || badge > 0) && { backgroundColor: `${color}14` }]}>
      <View style={[styles.linkIcon, { backgroundColor: `${color}26` }]}>
        <Icon name={icon} color={color} size={22} />
      </View>
      <ThemedText style={styles.linkLabel}>{label}</ThemedText>
      {badge > 0 ? (
        // The page's own background reads well on the pink in both themes.
        <View style={[styles.badge, { backgroundColor: color }]}>
          <ThemedText style={[styles.badgeText, { color: theme.background }]}>{badge}</ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

/** The sun and the moon for the theme, and signing out. */
function MenuFooter() {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const { signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  // The theme on screen, whether it was chosen or follows the device.
  const current = useColorScheme() === 'dark' ? ThemePreference.Dark : ThemePreference.Light;

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutFailed(false);
    // On success the root layout closes the app's screens, this menu with them, and opens sign-in.
    if (!(await signOut())) {
      setSigningOut(false);
      setSignOutFailed(true);
    }
  }

  return (
    <View style={[styles.footer, { borderTopColor: theme.border }]}>
      <FieldError error={signOutFailed ? t('common.errors.network') : null} />
      <View style={styles.footerRow}>
        <View role="radiogroup" aria-label={t('settings.theme')} style={[styles.themes, { backgroundColor: `${theme.text}0D` }]}>
          {MENU_THEMES.map((option) => {
            const chosen = option === current;
            return (
              <Pressable
                key={option}
                role="radio"
                aria-checked={chosen}
                aria-label={t(`settings.themes.${option}`)}
                // Choosing the theme already on screen changes nothing, so a device theme stays followed.
                onPress={() => {
                  if (!chosen) setThemePreference(option);
                }}
                style={({ pressed }) => [
                  styles.theme,
                  chosen && { backgroundImage: fx.create.background },
                  pressed && styles.pressed,
                ]}>
                <Icon
                  name={option === ThemePreference.Light ? ICONS.themeLight : ICONS.themeDark}
                  color={chosen ? fx.create.icon : theme.textSecondary}
                  size={20}
                />
              </Pressable>
            );
          })}
        </View>

        <Pressable
          role="button"
          aria-label={t('settings.signOut')}
          aria-busy={signingOut}
          disabled={signingOut}
          onPress={() => void handleSignOut()}
          style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
          {signingOut ? (
            <ActivityIndicator size="small" color={theme.textSecondary} />
          ) : (
            <Icon name={ICONS.signOut} color={theme.textSecondary} size={20} />
          )}
          <ThemedText themeColor="textSecondary" style={styles.signOutText}>
            {t('settings.signOut')}
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    gap: 22,
    paddingRight: 16,
    borderRightWidth: 1,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  links: {
    gap: 6,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  linkIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 7,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 800,
  },
  linkLabel: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: 700,
  },
  footer: {
    marginTop: 'auto',
    gap: 10,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  themes: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 999,
  },
  theme: {
    width: 48,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOut: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
  },
  signOutText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 700,
  },
  pressed: {
    opacity: 0.7,
  },
});
