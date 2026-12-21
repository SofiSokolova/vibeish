import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardOpen } from '@/hooks/use-keyboard-open';

/**
 * The space a bar pinned at the bottom leaves for the system's navigation bar. An open
 * keyboard covers that bar, so then there is nothing to leave space for.
 */
export function useBottomInset(): number {
  const { bottom } = useSafeAreaInsets();
  const keyboardOpen = useKeyboardOpen();
  return keyboardOpen ? 0 : bottom;
}
