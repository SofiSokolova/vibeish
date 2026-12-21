import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/back-button';
import { ThemedText } from '@/components/themed-text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useBottomInset } from '@/hooks/use-bottom-inset';
import { useEffects, useTheme } from '@/hooks/use-theme';

type ScreenProps = {
  title: string;
  /** A line under the title, such as the meetup the screen is about. */
  subtitle?: string;
  description?: string;
  children?: ReactNode;
  /**
   * A round back button before the title, for screens that open over the feed. `close` shows
   * a cross instead, for screens that open as a sheet, like the create form.
   */
  back?: boolean | 'close';
  /** A round button at the end of the header, such as the profile's settings. */
  action?: ReactNode;
  /**
   * A smaller title in the middle of the header, for screens that start with a big heading of
   * their own, like the profile with the person's name.
   */
  centerTitle?: boolean;
  /** The screen's main action, which stays pinned at the bottom while the content scrolls. */
  footer?: ReactNode;
};

/**
 * A screen as in the design: a header that stays at the top with a round back button and the
 * title, the content that scrolls under it, and an optional footer pinned at the bottom. An
 * open keyboard makes the content shorter, so the field being filled in stays in view.
 */
export function Screen({
  title,
  subtitle,
  description,
  children,
  back = false,
  action,
  centerTitle = false,
  footer,
}: ScreenProps) {
  const theme = useTheme();
  const fx = useEffects();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const sides = { paddingLeft: insets.left + Spacing.four, paddingRight: insets.right + Spacing.four };
  // Keeps a centred title in the middle when only one side has a button.
  const spacer = <View style={styles.spacer} />;
  let start: ReactNode = null;
  if (back) start = <BackButton close={back === 'close'} />;
  else if (centerTitle && action) start = spacer;

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.screen, { backgroundColor: theme.background, backgroundImage: fx.screenGlow ?? undefined }]}>
      <View style={[styles.header, sides, { paddingTop: insets.top + Spacing.three }]}>
        <View style={styles.headerRow}>
          {start}
          {subtitle ? (
            <View style={styles.titles}>
              <ThemedText role="heading" style={styles.stackedTitle}>
                {title}
              </ThemedText>
              <ThemedText themeColor="textSecondary" numberOfLines={1} style={styles.subtitle}>
                {subtitle}
              </ThemedText>
            </View>
          ) : (
            <ThemedText role="heading" style={centerTitle ? styles.centerTitle : styles.title}>
              {title}
            </ThemedText>
          )}
          {action ?? (centerTitle && back ? spacer : null)}
        </View>
      </View>

      <ScrollView
        // Lets a tap on a button go through while the keyboard is open.
        keyboardShouldPersistTaps="handled"
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          sides,
          // With a footer, the footer keeps clear of the bottom edge instead of the content.
          { paddingBottom: (footer ? 0 : bottomInset) + Spacing.four },
        ]}>
        <View style={styles.column}>
          {description ? <ThemedText themeColor="textSecondary">{description}</ThemedText> : null}
          {children}
        </View>
      </ScrollView>

      {footer ? (
        <View
          style={[
            styles.footer,
            sides,
            { paddingBottom: bottomInset + Spacing.three, borderTopColor: theme.border },
          ]}>
          <View style={[styles.column, styles.footerContent]}>{footer}</View>
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    paddingBottom: Spacing.two,
  },
  headerRow: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: 800,
  },
  titles: {
    flex: 1,
    minWidth: 0,
  },
  stackedTitle: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: 800,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  centerTitle: {
    flex: 1,
    textAlign: 'center',
    fontSize: 18,
    lineHeight: 24,
    fontWeight: 800,
  },
  spacer: {
    width: 44,
  },
  scroll: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingTop: Spacing.three,
  },
  column: {
    // Full width on phones, capped and centred on wide screens. Without an explicit width,
    // wrapping rows (like the hobby chips) stretch the column past the edge of a phone screen.
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  footer: {
    alignItems: 'center',
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerContent: {
    gap: Spacing.two,
  },
});
