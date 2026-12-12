import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, type ButtonVariant } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const MAX_WIDTH = 480;
/** Dims the screen behind the dialog, in both themes. */
const BACKDROP = 'rgba(0, 0, 0, 0.5)';
/** The rounded top of a sheet at the bottom edge. */
const SHEET_RADIUS = 28;

/** Where a dialog opens: in the middle of the screen, or as a sheet at the bottom edge. */
type DialogPlacement = 'center' | 'bottom';

type DialogProps = {
  visible: boolean;
  title: string;
  /** Text of the button at the bottom, which closes the dialog. */
  closeLabel: string;
  onClose: () => void;
  /**
   * A main action above the close button, such as confirming; `danger` when it destroys
   * something, like deleting the account, and `disabled` while it waits for something, like a
   * choice in the dialog.
   */
  action?: { label: string; onPress: () => void; loading?: boolean; danger?: boolean; disabled?: boolean };
  /** `bottom` for confirmations the design draws as a sheet, like blocking someone. */
  placement?: DialogPlacement;
  /** A round icon above the title, such as the check after a report is sent. */
  icon?: { name: IconName; color: string };
  children?: ReactNode;
};

function actionVariant(danger: boolean, placement: DialogPlacement): ButtonVariant {
  if (!danger) return 'accent';
  // A sheet confirms the step itself, so its red button is filled, as in the design.
  return placement === 'bottom' ? 'dangerFilled' : 'danger';
}

/**
 * A window over the dimmed screen: a title, content that scrolls when it is long, and a
 * button that closes it. A tap outside, the Android back button or Escape on the web
 * closes it too. Used for whole lists to choose from, such as every language, and for
 * confirmations.
 */
export function Dialog({
  visible,
  title,
  closeLabel,
  onClose,
  action,
  placement = 'center',
  icon,
  children,
}: DialogProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const sheet = placement === 'bottom';
  // Nothing closes the dialog while its action is running.
  const busy = action?.loading ?? false;
  const close = () => {
    if (!busy) onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
      navigationBarTranslucent>
      {/* Keeps a text field in the dialog, like a report's details, above the keyboard. */}
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.backdrop,
          sheet
            ? { paddingTop: insets.top + Spacing.four, justifyContent: 'flex-end' }
            : {
                paddingTop: insets.top + Spacing.four,
                paddingBottom: insets.bottom + Spacing.four,
                paddingLeft: insets.left + Spacing.three,
                paddingRight: insets.right + Spacing.three,
              },
        ]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessible={false} focusable={false} />
        <View
          role="dialog"
          aria-modal
          aria-label={title}
          onAccessibilityEscape={close}
          style={[
            styles.card,
            { backgroundColor: theme.popover, borderColor: theme.backgroundSelected },
            sheet && [
              styles.sheet,
              {
                paddingBottom: insets.bottom + Spacing.four,
                paddingLeft: insets.left + Spacing.three,
                paddingRight: insets.right + Spacing.three,
              },
            ],
          ]}>
          {sheet ? <View style={[styles.handle, { backgroundColor: theme.border }]} /> : null}
          {icon ? (
            <View style={[styles.icon, { borderColor: icon.color, backgroundColor: `${icon.color}1A` }]}>
              <Icon name={icon.name} color={icon.color} size={26} />
            </View>
          ) : null}
          <ThemedText style={styles.title}>{title}</ThemedText>
          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          <View style={styles.actions}>
            {action ? (
              <Button
                variant={actionVariant(action.danger ?? false, placement)}
                title={action.label}
                loading={action.loading}
                disabled={action.disabled}
                onPress={action.onPress}
              />
            ) : null}
            <Button
              variant={action ? 'secondary' : 'primary'}
              title={closeLabel}
              disabled={busy}
              onPress={close}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BACKDROP,
  },
  card: {
    width: '100%',
    maxWidth: MAX_WIDTH,
    maxHeight: '100%',
    padding: Spacing.three,
    gap: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
    boxShadow: '0px 8px 24px rgba(0, 0, 0, 0.16)',
  },
  // Spans the bottom edge, with only its top rounded.
  sheet: {
    borderBottomWidth: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
    borderTopLeftRadius: SHEET_RADIUS,
    borderTopRightRadius: SHEET_RADIUS,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    marginBottom: -Spacing.one,
    borderRadius: 3,
  },
  icon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: 600,
  },
  // Takes only the room it needs and scrolls when the list is longer than the screen.
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    gap: Spacing.three,
  },
  actions: {
    gap: Spacing.two,
  },
});
