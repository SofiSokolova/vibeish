import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { RingedAvatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { ChooseButton, EditButton, FieldError } from '@/components/form-controls';
import { HobbyPicker } from '@/components/hobby-picker';
import { Icon } from '@/components/icon';
import { PillButton } from '@/components/pill-button';
import { RoundButton } from '@/components/round-button';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import { spokenLanguageNames } from '@/constants/languages';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isNetworkFailure } from '@/lib/auth-errors';
import { sameHobbies, type HobbyChoices } from '@/lib/hobbies';
import { profileFields, ProfileLoadStatus, useMyProfile, type MyProfile } from '@/lib/my-profile';

const AVATAR_SIZE = 96;

/**
 * The signed-in person's profile as others see it, as in the design. The hobbies change right
 * here; the rest changes in the editor, and the gear opens settings.
 */
export default function ProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { profile, status, reload } = useMyProfile();

  let content: ReactNode;
  if (profile) {
    content = <ProfileDetails profile={profile} />;
  } else if (status === ProfileLoadStatus.Error) {
    content = (
      <View style={styles.section}>
        <ThemedText type="smallBold">{t('loadError.title')}</ThemedText>
        <ThemedText themeColor="textSecondary">{t('loadError.body')}</ThemedText>
        <Button title={t('loadError.retry')} variant="secondary" onPress={reload} />
      </View>
    );
  } else {
    content = <ActivityIndicator color={theme.textSecondary} style={styles.loading} />;
  }

  return (
    <Screen
      back
      centerTitle
      title={t('profile.title')}
      action={<RoundButton icon={ICONS.settings} label={t('settings.title')} onPress={() => router.push('/settings')} />}>
      {content}
    </Screen>
  );
}

function ProfileDetails({ profile }: { profile: MyProfile }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const city = profile.homeCity ? t(`city.${profile.homeCity}`) : profile.requestedCity;
  const where = [city, spokenLanguageNames(profile.languages).join(', ')].filter(Boolean).join(' · ');

  return (
    <>
      <View style={styles.top}>
        <RingedAvatar path={profile.avatarPath} name={profile.displayName} size={AVATAR_SIZE} />
        <ThemedText role="heading" style={styles.name}>
          {profile.displayName}
        </ThemedText>
        {where ? (
          <View style={styles.where}>
            <Icon name={ICONS.place} color={theme.picked} size={16} />
            <ThemedText themeColor="textSecondary" style={styles.whereText}>
              {where}
            </ThemedText>
          </View>
        ) : null}
        <PillButton title={t('profile.edit')} onPress={() => router.push('/edit-profile')} />
      </View>

      <View style={styles.section}>
        <SectionHeader title={t('profile.about')} />
        <ThemedText themeColor={profile.bio ? 'text' : 'textSecondary'} style={styles.about}>
          {profile.bio || t('profile.aboutEmpty')}
        </ThemedText>
      </View>

      <ProfileHobbies profile={profile} />
    </>
  );
}

type SaveErrorKey = 'common.errors.network' | 'common.errors.generic';

/**
 * The hobbies, saved as soon as they change: the pencil opens every hobby in a dialog, and a
 * press on a hobby opens its level card, as in the profile editor before.
 */
function ProfileHobbies({ profile }: { profile: MyProfile }) {
  const { t } = useTranslation();
  const { save } = useMyProfile();
  // A change shows at once and stays until it is saved; a failed save brings the saved hobbies back.
  const [pending, setPending] = useState<HobbyChoices | null>(null);
  // What is ticked in the dialog while it is open.
  const [draft, setDraft] = useState<HobbyChoices | null>(null);
  const [error, setError] = useState<SaveErrorKey | null>(null);
  const lastSave = useRef(0);
  const hobbies = pending ?? profile.hobbies;
  const hasHobbies = Object.keys(hobbies).length > 0;

  async function saveHobbies(next: HobbyChoices) {
    const attempt = ++lastSave.current;
    setPending(next);
    setError(null);
    const saveError = await save({ ...profileFields(profile), hobbies: next });
    // When changes come quickly one after another, the last one decides what shows.
    if (attempt !== lastSave.current) return;
    setPending(null);
    if (saveError) setError(isNetworkFailure(saveError) ? 'common.errors.network' : 'common.errors.generic');
  }

  function closeDialog() {
    if (draft && !sameHobbies(draft, hobbies)) void saveHobbies(draft);
    setDraft(null);
  }

  return (
    <View style={styles.section}>
      <SectionHeader
        title={t('profile.hobbies')}
        action={hasHobbies ? <EditButton label={t('profile.editHobbies')} onPress={() => setDraft(hobbies)} /> : null}
      />
      {hasHobbies ? (
        <HobbyPicker mode="levels" legend={false} value={hobbies} onChange={(next) => void saveHobbies(next)} />
      ) : (
        <ChooseButton label={t('profile.chooseHobbies')} onPress={() => setDraft(hobbies)} />
      )}
      <FieldError error={error ? t(error) : null} />

      <Dialog visible={draft !== null} title={t('profile.hobbies')} closeLabel={t('common.done')} onClose={closeDialog}>
        <HobbyPicker mode="toggle" value={draft ?? {}} onChange={setDraft} />
      </Dialog>
    </View>
  );
}

const styles = StyleSheet.create({
  top: {
    alignItems: 'center',
    gap: 10,
    marginBottom: Spacing.two,
  },
  name: {
    marginTop: Spacing.one,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: 800,
    textAlign: 'center',
  },
  where: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: Spacing.one,
  },
  whereText: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  section: {
    gap: 10,
  },
  about: {
    fontSize: 15,
    lineHeight: 23,
  },
  loading: {
    alignSelf: 'center',
  },
});
