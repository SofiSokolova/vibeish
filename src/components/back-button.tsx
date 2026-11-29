import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { RoundButton } from '@/components/round-button';
import { ICONS } from '@/constants/icons';

// Typed by hand: on Windows, Expo Router's typed routes list (app)/index as `/index` instead of `/`.
const FEED = '/' as Href;

/**
 * Goes back to the previous screen, or to the feed when the screen was opened by its address.
 * `close` shows a cross instead of the arrow, for screens that open as a sheet.
 */
export function BackButton({ close = false }: { close?: boolean }) {
  const { t } = useTranslation();

  return (
    <RoundButton
      icon={close ? ICONS.close : ICONS.back}
      label={close ? t('nav.close') : t('nav.back')}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(FEED))}
    />
  );
}
