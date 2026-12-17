import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { allowPushes, type PushPreview } from '@/lib/push';

type Translate = ReturnType<typeof useTranslation>['t'];

/** The example after a request: the invitation it may bring, with the emoji send-push adds. */
export function invitationPreview(t: Translate, meetupTitle: string): PushPreview {
  return { title: `${t('notifications.invited')} 🥳`, text: t('notifications.invitedBody', { title: meetupTitle }) };
}

/** The example after publishing a meetup: the requests it may get. */
export function requestsPreview(t: Translate, meetupTitle: string): PushPreview {
  return { title: `${t('notifications.requestsNumber', { number: 3 })} 🙌`, text: meetupTitle };
}

type PushAskSheetProps = {
  /** The example push on top: an invitation after a request, requests after a published meetup. */
  preview: PushPreview;
  onClose: () => void;
};

/**
 * A sheet from the bottom that asks to allow pushes before Android's own dialog does, with an
 * example of what would come. «Not now», a tap outside and the back button close it; it opens
 * once per device (see `usePushAsk`).
 */
export function PushAskSheet({ preview, onClose }: PushAskSheetProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  function close() {
    if (!busy) onClose();
  }

  async function turnOn() {
    setBusy(true);
    await allowPushes();
    onClose();
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.backdrop, { backgroundColor: fx.note.backdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} focusable={false} />
        <View
          role="dialog"
          aria-modal
          aria-label={t('notifications.ask.title')}
          style={[
            styles.sheet,
            {
              backgroundColor: fx.note.sheet,
              borderTopColor: theme.border,
              boxShadow: fx.notifications.sheetShadow,
              paddingBottom: insets.bottom + 28,
            },
          ]}>
          <View aria-hidden style={[styles.handle, { backgroundColor: theme.border }]} />
          <View aria-hidden style={[styles.preview, { borderColor: fx.meetups.border, backgroundColor: fx.meetups.note }]}>
            <View style={[styles.appIcon, { backgroundColor: theme.accent }]}>
              {/* The app's mark, as on the phone's own notification. */}
              <ThemedText style={[styles.appMark, { color: theme.onAccent }]}>V</ThemedText>
            </View>
            <View style={styles.previewText}>
              <ThemedText style={styles.previewMeta} themeColor="textSecondary">
                {`Vibeish · ${t('notifications.ask.now')}`}
              </ThemedText>
              <ThemedText style={styles.previewTitle}>{preview.title}</ThemedText>
              <ThemedText numberOfLines={1} style={[styles.previewBody, { color: fx.card.meta }]}>
                {preview.text}
              </ThemedText>
            </View>
          </View>
          <ThemedText role="heading" style={styles.title}>
            {t('notifications.ask.title')}
          </ThemedText>
          <Pressable
            role="button"
            aria-label={t('notifications.ask.turnOn')}
            aria-busy={busy}
            disabled={busy}
            onPress={() => void turnOn()}
            style={({ pressed }) => [styles.turnOn, { backgroundColor: theme.accent }, pressed && styles.pressed]}>
            {busy ? (
              <ActivityIndicator color={theme.onAccent} />
            ) : (
              <ThemedText style={[styles.turnOnText, { color: theme.onAccent }]}>{t('notifications.ask.turnOn')}</ThemedText>
            )}
          </Pressable>
          <Pressable
            role="button"
            aria-label={t('notifications.ask.notNow')}
            disabled={busy}
            onPress={close}
            style={({ pressed }) => [styles.notNow, pressed && styles.pressed]}>
            <ThemedText style={[styles.notNowText, { color: fx.card.meta }]}>{t('notifications.ask.notNow')}</ThemedText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    gap: 14,
    paddingTop: 20,
    paddingHorizontal: 20,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  appIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  appMark: {
    fontSize: 18,
    lineHeight: 22,
    fontWeight: 800,
  },
  previewText: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.half,
  },
  previewMeta: {
    fontSize: 12,
    lineHeight: 16,
  },
  previewTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  previewBody: {
    fontSize: 13,
    lineHeight: 18,
  },
  title: {
    marginTop: Spacing.one,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: 800,
  },
  turnOn: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Spacing.three,
  },
  turnOnText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: 800,
  },
  notNow: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notNowText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: 700,
  },
  pressed: {
    opacity: 0.7,
  },
});
