import { useEffect, type RefObject } from 'react';
import { codegenNativeCommands, Keyboard, Platform, type TextInputInstance } from 'react-native';

/** How often the field asks for the keyboard, and for how long at most. */
const ASK_EVERY_MS = 100;
const ASK_FOR_MS = 2000;

type FieldCommands = { focus: (field: TextInputInstance) => void };

/**
 * Opens the keyboard for a field with `autoFocus` in a sheet or a dialog. Android opens it only in the
 * window that has the focus, and a modal is a window of its own, which gets the focus a moment after
 * its field takes the cursor. Nothing tells when, so the field asks until the keyboard comes. Other
 * platforms open it by themselves.
 */
export function useKeyboardOnOpen(field: RefObject<TextInputInstance | null>) {
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    // focus() skips a field that already has the cursor, while the command behind it asks for the keyboard again.
    const { focus } = codegenNativeCommands<FieldCommands>({ supportedCommands: ['focus'] });
    const asking = setInterval(() => {
      if (field.current) focus(field.current);
    }, ASK_EVERY_MS);
    const stop = () => clearInterval(asking);
    const timeout = setTimeout(stop, ASK_FOR_MS);
    const shown = Keyboard.addListener('keyboardDidShow', stop);
    return () => {
      stop();
      clearTimeout(timeout);
      shown.remove();
    };
  }, [field]);
}
