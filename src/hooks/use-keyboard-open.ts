import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

// iOS tells about the keyboard before it moves, Android once it is in place.
const SHOW_EVENT = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
const HIDE_EVENT = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

/**
 * Whether the on-screen keyboard is open on this screen or in this window. One that is still
 * open when the component mounts belongs to what was there before and is about to close, so it
 * doesn't count, the same as for KeyboardAvoidingView. Browsers don't tell about the keyboard,
 * so on the web it never counts as open.
 */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const shown = Keyboard.addListener(SHOW_EVENT, () => setOpen(true));
    const hidden = Keyboard.addListener(HIDE_EVENT, () => setOpen(false));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  return open;
}
