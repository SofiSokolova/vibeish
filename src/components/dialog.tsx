import type { ReactNode, Ref } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, type ButtonVariant } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useBottomInset } from '@/hooks/use-bottom-inset';
import { useKeyboardOpen } from '@/hooks/use-keyboard-open';
import { useTheme } from '@/hooks/use-theme';

const MAX_WIDTH = 480;
/** Dims the screen behind the dialog, in both themes. */
const BACKDROP = 'rgba(0, 0, 0, 0.5)';
/** The rounded top of a sheet at the bottom edge. */
const SHEET_RADIUS = 28;
/**
 * How far the scrolling part reaches past its content on both sides. With the same width it would
 * cut a field's outline on the right, where a point isn't a whole number of pixels.
 */
const BODY_OVERLAP = 2;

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
  /** The scrolling content, for a dialog that scrolls it itself, like the place search. */
  bodyRef?: Ref<ScrollViewInstance>;
  /** The content or the room for it got taller or shorter. */
  onBodyResize?: () => void;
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
export function Dialog({ visible, onClose, ...content }: DialogProps) {
  // Nothing closes the dialog while its action is running.
  const busy = content.action?.loading ?? false;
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
      <DialogContent {...content} busy={busy} onClose={close} />
    </Modal>
  );
}

type DialogContentProps = Omit<DialogProps, 'visible'> & {
  /** The dialog's action is running, so its close button waits. */
  busy: boolean;
};

/**
 * What the window shows. Mounted together with it, so a keyboard that was open on the screen
 * under the dialog doesn't count here: it closes as the dialog opens.
 */
function DialogContent({
  title,
  closeLabel,
  busy,
  onClose,
  action,
  placement = 'center',
  icon,
  bodyRef,
  onBodyResize,
  children,
}: DialogContentProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  // With the keyboard open a small phone has little room left, so the dialog takes nearly all of
  // it, and its parts move closer together.
  const tight = useKeyboardOpen();
  const margin = tight ? Spacing.two : Spacing.four;
  const sheet = placement === 'bottom';

  return (
    // Keeps a text field in the dialog, like a report's details, above the keyboard.
    <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
      <View
        style={[
          styles.area,
          { paddingTop: insets.top + margin },
          sheet
            ? styles.sheetArea
            : {
                paddingBottom: bottomInset + margin,
                paddingLeft: insets.left + Spacing.three,
                paddingRight: insets.right + Spacing.three,
              },
        ]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} focusable={false} />
        <View
          role="dialog"
          aria-modal
          aria-label={title}
          onAccessibilityEscape={onClose}
          style={[
            styles.card,
            { backgroundColor: theme.popover, borderColor: theme.backgroundSelected },
            tight && styles.tight,
            sheet && [
              styles.sheet,
              {
                paddingBottom: bottomInset + Spacing.four,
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
            ref={bodyRef}
            onLayout={onBodyResize}
            onContentSizeChange={onBodyResize}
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
              onPress={onClose}
            />
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: BACKDROP,
  },
  area: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetArea: {
    justifyContent: 'flex-end',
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
  tight: {
    paddingVertical: Spacing.two,
    gap: Spacing.two,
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
    marginHorizontal: -BODY_OVERLAP,
  },
  bodyContent: {
    gap: Spacing.three,
    paddingHorizontal: BODY_OVERLAP,
  },
  actions: {
    gap: Spacing.two,
  },
});
