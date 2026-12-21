import { useEffect, useState, type ReactNode } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Where an element sits on the screen, as measureInWindow() reports it. */
type AnchorRect = { x: number; y: number; width: number; height: number };

/** Space between the element and the card. */
const GAP = 10;
const CARET_SIZE = 12;
/** The card keeps at least this far from the edges of the screen. */
const EDGE = Spacing.three;
const MAX_WIDTH = 400;
/** Once the keyboard is gone, an element that stays in place for this long, in milliseconds, counts as settled. */
const SETTLED_TIME = 100;
/** The longest the card waits for that before it opens anyway. */
const MAX_WAIT = 1000;

type AnchoredPopoverProps = {
  /** The element the card points at. */
  anchor: ViewInstance;
  onClose: () => void;
  children: ReactNode;
};

/**
 * A card that floats over the screen next to the element it belongs to, like a tooltip with
 * buttons in it. It opens below the element, or above it when there is no room below, and
 * covers the content instead of pushing it aside. What doesn't fit on the screen, as with very
 * large text, scrolls. A tap outside the card, the Android back button or Escape on the web
 * closes it. Mounted only while open.
 */
export function AnchoredPopover({ anchor, onClose, children }: AnchoredPopoverProps) {
  const theme = useTheme();
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const rect = useAnchorRect(anchor);
  // The card stays invisible until its first layout tells how tall it is.
  const [cardHeight, setCardHeight] = useState(0);

  const width = Math.min(screen.width - insets.left - insets.right - 2 * EDGE, MAX_WIDTH);
  const minTop = insets.top + EDGE;
  const maxBottom = screen.height - insets.bottom - EDGE;

  let left = insets.left + EDGE;
  let top = minTop;
  let below = true;
  let caretLeft: number | null = null;
  if (rect) {
    const anchorCenter = rect.x + rect.width / 2;
    left = clamp(anchorCenter - width / 2, insets.left + EDGE, screen.width - insets.right - EDGE - width);
    const roomBelow = maxBottom - (rect.y + rect.height + GAP);
    const roomAbove = rect.y - GAP - minTop;
    below = cardHeight <= roomBelow || roomBelow >= roomAbove;
    const wantedTop = below ? rect.y + rect.height + GAP : rect.y - GAP - cardHeight;
    // On a very small screen the card may not fit on either side: it stays on screen and
    // drops the caret, which would no longer point at the element.
    top = clamp(wantedTop, minTop, Math.max(minTop, maxBottom - cardHeight));
    if (top === wantedTop) {
      caretLeft = clamp(anchorCenter - left - CARET_SIZE / 2, Spacing.three, width - Spacing.three - CARET_SIZE);
    }
  }

  return (
    <Modal
      visible={rect !== null}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      // Lets the card use the same screen coordinates as measureInWindow() on Android.
      statusBarTranslucent
      navigationBarTranslucent>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessible={false} focusable={false} />
      <View
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
        onLayout={(event) => setCardHeight(event.nativeEvent.layout.height)}
        style={[
          styles.card,
          { left, top, width, maxHeight: maxBottom - minTop },
          { backgroundColor: theme.popover, borderColor: theme.backgroundSelected },
          cardHeight === 0 && styles.measuring,
        ]}>
        {caretLeft !== null ? (
          <View
            style={[
              styles.caret,
              below ? styles.caretOnTop : styles.caretBelow,
              { left: caretLeft, backgroundColor: theme.popover, borderColor: theme.backgroundSelected },
            ]}
          />
        ) : null}
        <ScrollView
          style={styles.body}
          contentContainerStyle={styles.bodyContent}
          // Before Android 11 the first tap would otherwise only take the focus away from a text field.
          keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

/**
 * Where the card's element sits on the screen, or null until that is known. An open keyboard
 * closes first: the card is a window of its own, which takes the keyboard away, and the content
 * moves when it goes. Nothing tells when an element moves, for that or any other reason, such as
 * a new message in the chat, so its position is read on every frame while the card is open.
 */
function useAnchorRect(anchor: ViewInstance): AnchorRect | null {
  const [rect, setRect] = useState<AnchorRect | null>(null);

  useEffect(() => {
    const start = performance.now();
    let waiting = Keyboard.isVisible();
    let movedAt = start;
    let last: AnchorRect | null = null;
    let frame = 0;
    let stopped = false;
    if (waiting) Keyboard.dismiss();

    function follow() {
      anchor.measureInWindow((x, y, width, height) => {
        // An element that is gone has no size.
        if (stopped || width === 0) return;
        const now = performance.now();
        const moved = last?.x !== x || last.y !== y || last.width !== width || last.height !== height;
        last = { x, y, width, height };
        if (moved || Keyboard.isVisible()) movedAt = now;
        const settled = now - movedAt >= SETTLED_TIME || now - start >= MAX_WAIT;
        if (waiting ? settled : moved) {
          waiting = false;
          setRect(last);
        }
        frame = requestAnimationFrame(follow);
      });
    }

    follow();
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
    };
  }, [anchor]);

  return rect;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

const styles = StyleSheet.create({
  card: {
    position: 'absolute',
    borderRadius: Spacing.three,
    borderWidth: 1,
    boxShadow: '0px 8px 24px rgba(0, 0, 0, 0.16)',
  },
  measuring: {
    opacity: 0,
  },
  // Takes only the room it needs and scrolls when that is more than the screen has.
  body: {
    flexGrow: 0,
    flexShrink: 1,
  },
  bodyContent: {
    padding: Spacing.three,
  },
  // A square turned by 45° whose outer half sticks out of the card and covers its border.
  caret: {
    position: 'absolute',
    width: CARET_SIZE,
    height: CARET_SIZE,
    transform: [{ rotate: '45deg' }],
  },
  caretOnTop: {
    top: -CARET_SIZE / 2 - 1,
    borderLeftWidth: 1,
    borderTopWidth: 1,
  },
  caretBelow: {
    bottom: -CARET_SIZE / 2 - 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
  },
});
