import Constants from 'expo-constants';
import { Children, isValidElement, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BlockedDialog } from '@/components/block-dialog';
import { Button } from '@/components/button';
import { CityChips, OTHER_CITY, OtherCityField, type CityChoice } from '@/components/city-picker';
import { CommunityRules } from '@/components/community-rules';
import { Dialog } from '@/components/dialog';
import { FieldError, SwitchRow } from '@/components/form-controls';
import { Icon } from '@/components/icon';
import { LanguageDialog } from '@/components/language-picker';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { ThemedText } from '@/components/themed-text';
import type { CitySlug } from '@/constants/cities';
import { ICONS } from '@/constants/icons';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { isAppLanguage, LANGUAGE_NAMES } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { isNetworkFailure } from '@/lib/auth-errors';
import { profileFields, useMyProfile, type MyProfile } from '@/lib/my-profile';
import {
  loadMutedNotifications,
  NOTIFICATION_SETTINGS,
  saveMutedNotifications,
  type NotificationSetting,
  type SaveErrorKey,
} from '@/lib/notifications';
import { setThemePreference, THEME_PREFERENCES, ThemePreference, useThemePreference } from '@/lib/theme-preference';

/** The dialogs that settings open over the screen. */
const OpenDialog = {
  Language: 'language',
  City: 'city',
  Notifications: 'notifications',
  Blocked: 'blocked',
  Rules: 'rules',
  DeleteAccount: 'deleteAccount',
} as const;
type OpenDialog = (typeof OpenDialog)[keyof typeof OpenDialog];

/**
 * Settings, as in the design: the account's email, the app's language, the city and which
 * notifications come, the theme, the people the person blocked, the community rules, and deleting the account after a
 * confirmation. Signing out stays pinned at the bottom with the version.
 */
export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const { session, signOut, deleteAccount } = useAuth();
  const { profile } = useMyProfile();
  const [open, setOpen] = useState<OpenDialog | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  // The kinds of notifications switched off; null until loaded.
  const [muted, setMuted] = useState<NotificationSetting[] | null>(null);
  const userId = session?.user.id ?? null;
  const email = session?.user.email;
  const language = isAppLanguage(i18n.resolvedLanguage) ? i18n.resolvedLanguage : 'en';
  let city: string | null = null;
  if (profile) city = profile.homeCity ? t(`city.${profile.homeCity}`) : profile.requestedCity;
  const version = Constants.expoConfig?.version;
  const close = () => setOpen(null);

  useEffect(() => {
    if (!userId) return undefined;
    let current = true;
    void loadMutedNotifications(userId).then((value) => {
      if (current && value) setMuted(value);
    });
    return () => {
      current = false;
    };
  }, [userId]);

  async function handleSignOut() {
    setSigningOut(true);
    setSignOutFailed(false);
    // On success the root layout closes the app's screens and opens sign-in.
    if (!(await signOut())) {
      setSigningOut(false);
      setSignOutFailed(true);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setDeleteFailed(false);
    // On success the root layout closes the app's screens and opens sign-in.
    if (!(await deleteAccount())) {
      setDeleting(false);
      setDeleteFailed(true);
    }
  }

  return (
    <>
      <Screen
        back
        title={t('settings.title')}
        footer={
          <>
            <FieldError error={signOutFailed ? t('common.errors.network') : null} />
            <Button
              variant="secondary"
              title={t('settings.signOut')}
              loading={signingOut}
              onPress={() => void handleSignOut()}
            />
            {version ? (
              <ThemedText themeColor="textSecondary" style={styles.version}>
                {t('settings.version', { version })}
              </ThemedText>
            ) : null}
          </>
        }>
        <SettingsGroup title={t('settings.general')}>
          {email ? <SettingsRow label={t('settings.email')} value={email} /> : null}
          <SettingsRow label={t('settings.language')} value={LANGUAGE_NAMES[language]} onPress={() => setOpen(OpenDialog.Language)} />
          {profile ? <SettingsRow label={t('settings.city')} value={city ?? ''} onPress={() => setOpen(OpenDialog.City)} /> : null}
          {muted ? (
            <SettingsRow
              label={t('settings.notifications')}
              value={muted.length < NOTIFICATION_SETTINGS.length ? t('settings.notificationsOn') : t('settings.notificationsOff')}
              onPress={() => setOpen(OpenDialog.Notifications)}
            />
          ) : null}
        </SettingsGroup>

        <SettingsGroup title={t('settings.appearance')}>
          <ThemeChoice />
        </SettingsGroup>

        <SettingsGroup title={t('settings.safety')}>
          <SettingsRow label={t('settings.blocked')} onPress={() => setOpen(OpenDialog.Blocked)} />
          <SettingsRow label={t('settings.rules')} onPress={() => setOpen(OpenDialog.Rules)} />
        </SettingsGroup>

        <SettingsGroup title={t('settings.account')}>
          <SettingsRow label={t('settings.deleteAccount')} danger onPress={() => setOpen(OpenDialog.DeleteAccount)} />
        </SettingsGroup>
      </Screen>

      <LanguageDialog visible={open === OpenDialog.Language} onClose={close} />
      {/* Mounted only while open, so it starts from the saved city every time. */}
      {open === OpenDialog.City && profile ? <CityDialog profile={profile} onClose={close} /> : null}
      {open === OpenDialog.Notifications && muted && userId ? (
        <NotificationsDialog userId={userId} muted={muted} onChange={setMuted} onClose={close} />
      ) : null}
      {open === OpenDialog.Blocked ? <BlockedDialog onClose={close} /> : null}
      <Dialog visible={open === OpenDialog.Rules} title={t('settings.rules')} closeLabel={t('common.done')} onClose={close}>
        <CommunityRules />
      </Dialog>
      <Dialog
        visible={open === OpenDialog.DeleteAccount}
        title={t('settings.deleteTitle')}
        closeLabel={t('common.cancel')}
        onClose={() => {
          setDeleteFailed(false);
          close();
        }}
        action={{ label: t('settings.deleteConfirm'), onPress: () => void handleDelete(), loading: deleting, danger: true }}>
        <ThemedText themeColor="textSecondary">{t('settings.deleteBody')}</ThemedText>
        <FieldError error={deleteFailed ? t('common.errors.generic') : null} />
      </Dialog>
    </>
  );
}

/** A titled card of rows with thin lines between them. */
function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  const rows = Children.toArray(children);

  return (
    <View style={styles.group}>
      <SectionHeader title={title} />
      <View style={[styles.card, { borderColor: theme.border, backgroundColor: theme.backgroundElement }]}>
        {rows.map((row, index) => (
          <View
            // Children.toArray() gives every row a key of its own.
            key={isValidElement(row) ? row.key : null}
            style={index > 0 ? [styles.divided, { borderTopColor: theme.border }] : null}>
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

type SettingsRowProps = {
  label: string;
  value?: string;
  onPress?: () => void;
  /** For a row that leads to destroying something, like deleting the account. */
  danger?: boolean;
};

/** A setting's name and current value; with `onPress` it opens the choice, shown by the arrow. */
function SettingsRow({ label, value, onPress, danger = false }: SettingsRowProps) {
  const theme = useTheme();
  const content = (
    <>
      <ThemedText style={[styles.rowLabel, danger && { color: theme.danger }]}>{label}</ThemedText>
      <ThemedText numberOfLines={1} themeColor="textSecondary" style={styles.rowValue}>
        {value}
      </ThemedText>
      {onPress ? <Icon name={ICONS.more} color={theme.textSecondary} size={18} /> : null}
    </>
  );

  if (!onPress) return <View style={styles.row}>{content}</View>;

  return (
    <Pressable
      role="button"
      aria-label={value ? `${label}: ${value}` : label}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

/**
 * A switch for each kind of notifications, saved as soon as it is switched. One that cannot be
 * saved goes back, with what went wrong.
 */
function NotificationsDialog({
  userId,
  muted,
  onChange,
  onClose,
}: {
  userId: string;
  muted: NotificationSetting[];
  onChange: (muted: NotificationSetting[]) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveErrorKey | null>(null);

  async function toggle(setting: NotificationSetting, on: boolean) {
    // One change at a time, so a failed one can go back to what was saved.
    if (saving) return;
    const next = NOTIFICATION_SETTINGS.filter((item) => (item === setting ? !on : muted.includes(item)));
    setSaving(true);
    setError(null);
    onChange(next);
    const failure = await saveMutedNotifications(userId, next);
    setSaving(false);
    if (failure) {
      onChange(muted);
      setError(failure);
    }
  }

  return (
    <Dialog visible title={t('settings.notifications')} closeLabel={t('common.done')} onClose={onClose}>
      <View>
        {NOTIFICATION_SETTINGS.map((setting, index) => (
          <SwitchRow
            key={setting}
            label={t(`notifications.settings.${setting}`)}
            value={!muted.includes(setting)}
            divider={index > 0}
            onChange={(on) => void toggle(setting, on)}
          />
        ))}
      </View>
      <FieldError error={error ? t(error) : null} />
    </Dialog>
  );
}

/** Light, dark or the device's own theme, as three segments; the chosen one is in the neon gradient. */
function ThemeChoice() {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const preference = useThemePreference();

  return (
    <View style={styles.themeRow}>
      <ThemedText style={styles.rowLabel}>{t('settings.theme')}</ThemedText>
      <View role="radiogroup" aria-label={t('settings.theme')} style={[styles.segments, { backgroundColor: `${theme.text}0D` }]}>
        {THEME_PREFERENCES.map((option) => {
          const chosen = option === preference;
          const color = chosen ? fx.create.icon : theme.textSecondary;
          return (
            <Pressable
              key={option}
              role="radio"
              aria-checked={chosen}
              aria-label={t(`settings.themes.${option}`)}
              onPress={() => setThemePreference(option)}
              style={({ pressed }) => [
                styles.segment,
                chosen && { backgroundImage: fx.create.background },
                pressed && styles.pressed,
              ]}>
              {option === ThemePreference.System ? null : (
                <Icon name={option === ThemePreference.Light ? ICONS.themeLight : ICONS.themeDark} color={color} size={16} />
              )}
              <ThemedText numberOfLines={1} style={[styles.segmentText, { color }]}>
                {t(`settings.themes.${option}`)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

type CityErrorKey = 'onboarding.city.errors.otherCity' | 'common.errors.network' | 'common.errors.generic';

/**
 * The home city, saved right away: a listed city as soon as it is picked, an unlisted one
 * once its name is typed and saved.
 */
function CityDialog({ profile, onClose }: { profile: MyProfile; onClose: () => void }) {
  const { t } = useTranslation();
  const { save } = useMyProfile();
  const [choice, setChoice] = useState<CityChoice | null>(
    profile.homeCity ?? (profile.requestedCity ? OTHER_CITY : null)
  );
  const [otherCity, setOtherCity] = useState(profile.requestedCity ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<CityErrorKey | null>(null);

  async function saveCity(homeCity: CitySlug | null, requestedCity: string | null) {
    setSaving(true);
    setError(null);
    const saveError = await save({ ...profileFields(profile), homeCity, requestedCity });
    setSaving(false);
    if (saveError) setError(isNetworkFailure(saveError) ? 'common.errors.network' : 'common.errors.generic');
    else onClose();
  }

  function saveOtherCity() {
    const name = otherCity.trim();
    if (!name) setError('onboarding.city.errors.otherCity');
    else if (name === profile.requestedCity && !profile.homeCity) onClose();
    else void saveCity(null, name);
  }

  return (
    <Dialog
      visible
      title={t('settings.city')}
      closeLabel={t('common.cancel')}
      onClose={onClose}
      action={choice === OTHER_CITY ? { label: t('settings.saveCity'), onPress: saveOtherCity, loading: saving } : undefined}>
      <CityChips
        label={t('settings.city')}
        city={choice}
        onChange={(value) => {
          if (saving) return;
          setChoice(value);
          setError(null);
          if (value === OTHER_CITY) return;
          if (value === profile.homeCity) onClose();
          else void saveCity(value, null);
        }}
      />
      {choice === OTHER_CITY ? (
        <OtherCityField
          value={otherCity}
          onChangeText={(value) => {
            setOtherCity(value);
            setError(null);
          }}
          error={error === 'onboarding.city.errors.otherCity' ? t(error) : null}
          onSubmitEditing={saveOtherCity}
          autoFocus={!profile.requestedCity}
          outlined
        />
      ) : null}
      <FieldError error={error && error !== 'onboarding.city.errors.otherCity' ? t(error) : null} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 8,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 54,
    paddingHorizontal: 16,
  },
  rowLabel: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 600,
  },
  rowValue: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'right',
  },
  themeRow: {
    gap: 10,
    paddingTop: 12,
    paddingBottom: 14,
    paddingHorizontal: 16,
  },
  segments: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 14,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 4,
    borderRadius: 10,
  },
  segmentText: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 700,
  },
  version: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
