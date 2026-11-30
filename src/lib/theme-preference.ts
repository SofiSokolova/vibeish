// Provides localStorage on Android and iOS (the browser has its own); the choice is kept there.
import 'expo-sqlite/localStorage/install';

import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';

/** Light (the day design), dark (the night design) or whatever the device uses. */
export const ThemePreference = {
  Light: 'light',
  Dark: 'dark',
  System: 'system',
} as const;
export type ThemePreference = (typeof ThemePreference)[keyof typeof ThemePreference];

/** The choices in the order settings show them. */
export const THEME_PREFERENCES = Object.values(ThemePreference);

const STORAGE_KEY = 'themePreference';
const listeners = new Set<() => void>();
let current: ThemePreference = loadPreference();
applyToNativeViews(current);

function loadPreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === ThemePreference.Light || saved === ThemePreference.Dark ? saved : ThemePreference.System;
  } catch {
    return ThemePreference.System;
  }
}

/** Native views the app does not draw itself, like the keyboard, follow the choice too. The web has no such switch. */
function applyToNativeViews(preference: ThemePreference) {
  if (Platform.OS !== 'web') Appearance.setColorScheme(preference === ThemePreference.System ? 'unspecified' : preference);
}

/** Switches the app's colors at once and remembers the choice on this device. */
export function setThemePreference(preference: ThemePreference) {
  current = preference;
  applyToNativeViews(preference);
  try {
    if (preference === ThemePreference.System) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, preference);
  } catch {
    // Without storage the choice still applies until the app restarts.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => current;

/** The theme chosen in settings. */
export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribe, read, read);
}
