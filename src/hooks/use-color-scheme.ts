import { useColorScheme as useDeviceColorScheme } from 'react-native';

import { ThemePreference, useThemePreference } from '@/lib/theme-preference';

/**
 * The color scheme the app shows: the theme chosen in settings, or the device's own. Read it
 * here, never from react-native, whose answer on the web ignores the choice.
 */
export function useColorScheme() {
  const device = useDeviceColorScheme();
  const preference = useThemePreference();
  return preference === ThemePreference.System ? device : preference;
}
