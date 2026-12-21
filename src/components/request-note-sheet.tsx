import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FieldError } from '@/components/form-controls';
import { ThemedText } from '@/components/themed-text';
import { Fonts, Spacing } from '@/constants/theme';
import { useBottomInset } from '@/hooks/use-bottom-inset';
import { useKeyboardOnOpen } from '@/hooks/use-keyboard-on-open';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { SwipeError } from '@/lib/feed';

/** The longest note, as the database allows. */
const NOTE_MAX_LENGTH = 300;

type RequestNoteSheetProps = {
  /** The organizer of the meetup the person asks to join. */
  organizer: string;
  /** Sends the request with the note; resolves to what went wrong, or null once it went out. */
  onSend: (note: string) => Promise<SwipeError | null>;
  onClose: () => void;
};

/**
 * A sheet from the bottom for the note that goes with a request to join; the organizer sees it
 * together with the person's profile. The note may stay empty. Mounted only while open, so it
 * starts empty for every meetup.
 */
export function RequestNoteSheet({ organizer, onSend, onClose }: RequestNoteSheetProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const field = useRef<TextInputInstance>(null);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<SwipeError | null>(null);

  useKeyboardOnOpen(field);

  function close() {
    if (!sending) onClose();
  }

  async function send() {
    setSending(true);
    setError(null);
    const result = await onSend(note);
    // Once the request went out, the screen closes the sheet.
    if (result) {
      setSending(false);
      setError(result);
    }
  }

  const errorKeys = {
    [SwipeError.Closed]: 'note.closed',
    [SwipeError.Network]: 'common.errors.network',
    [SwipeError.Other]: 'common.errors.generic',
  } as const;

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView
        behavior="padding"
        style={[styles.backdrop, { paddingTop: insets.top + Spacing.two, backgroundColor: fx.note.backdrop }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} focusable={false} />
        <View
          role="dialog"
          aria-modal
          aria-label={t('note.title')}
          style={[
            styles.sheet,
            {
              backgroundColor: fx.note.sheet,
              borderTopColor: fx.note.border,
              boxShadow: fx.note.shadow,
              paddingBottom: bottomInset + 28,
            },
          ]}>
          <View aria-hidden style={[styles.handle, { backgroundColor: theme.border }]} />
          {/* Scrolls when the note is longer than the room above the keyboard; the buttons stay in view. */}
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled">
            <ThemedText role="heading" style={styles.title}>
              {t('note.title')}
            </ThemedText>
            <TextInput
              ref={field}
              value={note}
              onChangeText={(value) => {
                setNote(value);
                setError(null);
              }}
              multiline
              autoFocus
              maxLength={NOTE_MAX_LENGTH}
              placeholder={t('note.placeholder')}
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel={t('note.label')}
              editable={!sending}
              style={[
                styles.field,
                { color: theme.text, backgroundColor: fx.note.field, borderColor: fx.note.fieldBorder },
              ]}
            />
            <ThemedText type="small" themeColor="textSecondary">
              {t('note.hint', { name: organizer })}
            </ThemedText>
          </ScrollView>
          <FieldError error={error ? t(errorKeys[error]) : null} />
          <Pressable
            role="button"
            aria-label={t('note.send')}
            aria-busy={sending}
            disabled={sending}
            onPress={() => void send()}
            style={({ pressed }) => [
              styles.send,
              { backgroundImage: fx.note.send, boxShadow: fx.note.sendShadow },
              pressed && styles.pressed,
            ]}>
            {sending ? (
              <ActivityIndicator color={fx.note.sendText} />
            ) : (
              <ThemedText style={[styles.sendText, { color: fx.note.sendText }]}>{t('note.send')}</ThemedText>
            )}
          </Pressable>
          <Pressable
            role="button"
            aria-label={t('common.cancel')}
            disabled={sending}
            onPress={close}
            style={({ pressed }) => [styles.cancel, pressed && styles.pressed]}>
            <ThemedText style={[styles.cancelText, { color: fx.card.meta }]}>{t('common.cancel')}</ThemedText>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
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
    maxHeight: '100%',
    alignSelf: 'center',
    gap: 12,
    paddingTop: Spacing.three,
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
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    gap: 12,
  },
  title: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: 800,
  },
  field: {
    minHeight: 112,
    paddingVertical: 14,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    textAlignVertical: 'top',
  },
  send: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Spacing.three,
  },
  sendText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: 800,
  },
  cancel: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: 700,
  },
  pressed: {
    opacity: 0.7,
  },
});
