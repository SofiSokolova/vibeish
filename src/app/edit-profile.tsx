import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { RingedAvatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { FieldError, HintButton, PickedValues } from '@/components/form-controls';
import { PillButton } from '@/components/pill-button';
import { Screen } from '@/components/screen';
import { SpokenLanguagePicker } from '@/components/spoken-language-picker';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { spokenLanguageNames } from '@/constants/languages';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isNetworkFailure } from '@/lib/auth-errors';
import { pickPhoto, preparePhoto, type PreparedPhoto } from '@/lib/avatar';
import { profileFields, ProfileLoadStatus, useMyProfile, type MyProfile } from '@/lib/my-profile';

// The same limits as the profiles table.
const MAX_NAME_LENGTH = 50;
const MAX_ABOUT_LENGTH = 500;

type ErrorKey =
  | 'onboarding.profile.errors.name'
  | 'onboarding.profile.errors.languages'
  | 'common.errors.network'
  | 'common.errors.generic';

type PhotoErrorKey = 'editProfile.photoFailed' | 'common.errors.network' | 'common.errors.generic';

/** A photo change shown in the preview and saved only when the person agrees. */
type PendingPhoto = ({ kind: 'new' } & PreparedPhoto) | { kind: 'remove' };

const AVATAR_SIZE = 96;

/**
 * Edits what the profile says about the person: the photo, name, about text and languages.
 * The hobbies change on the profile itself and the city in settings.
 */
export default function EditProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { profile, status, reload } = useMyProfile();

  if (profile) return <ProfileForm initial={profile} />;

  return (
    <Screen back title={t('editProfile.title')}>
      {status === ProfileLoadStatus.Error ? (
        <>
          <ThemedText themeColor="textSecondary">{t('loadError.body')}</ThemedText>
          <Button title={t('loadError.retry')} variant="secondary" onPress={reload} />
        </>
      ) : (
        <ActivityIndicator color={theme.textSecondary} style={styles.loading} />
      )}
    </Screen>
  );
}

/** Back to the profile, or to the profile screen when the editor was opened by its address. */
function leaveEditor() {
  if (router.canGoBack()) router.back();
  else router.replace('/profile');
}

function ProfileForm({ initial }: { initial: MyProfile }) {
  const { t } = useTranslation();
  const { profile, save } = useMyProfile();
  const [name, setName] = useState(initial.displayName);
  const [about, setAbout] = useState(initial.bio);
  const [languages, setLanguages] = useState(initial.languages);
  const [languagesOpen, setLanguagesOpen] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [saving, setSaving] = useState(false);
  const photo = usePhotoEditor(name || initial.displayName);

  async function submit() {
    if (!name.trim()) {
      setError('onboarding.profile.errors.name');
      return;
    }
    if (languages.length === 0) {
      setError('onboarding.profile.errors.languages');
      return;
    }

    setSaving(true);
    setError(null);
    // A photo that is chosen but not saved yet is saved together with the rest.
    if (!(await photo.save())) {
      setSaving(false);
      return;
    }
    // The live profile, so that hobbies or a city changed meanwhile are kept.
    const saveError = await save({
      ...profileFields(profile ?? initial),
      displayName: name.trim(),
      bio: about.trim(),
      languages,
    });
    if (saveError) {
      setSaving(false);
      setError(isNetworkFailure(saveError) ? 'common.errors.network' : 'common.errors.generic');
      return;
    }
    leaveEditor();
  }

  const errorText = error ? t(error) : null;
  const nameError = error === 'onboarding.profile.errors.name' ? errorText : null;
  const languagesError = error === 'onboarding.profile.errors.languages' ? errorText : null;
  // Errors that belong to no single field are shown above the save button.
  const formError = nameError || languagesError ? null : errorText;

  return (
    <>
      <Screen
        back
        title={t('editProfile.title')}
        footer={
          <>
            <FieldError error={formError} />
            <Button
              variant="accent"
              title={t('editProfile.save')}
              loading={saving}
              onPress={() => void submit()}
            />
          </>
        }>
        {photo.block}

        <TextField
          label={t('onboarding.profile.name')}
          placeholder={t('onboarding.profile.namePlaceholder')}
          error={nameError}
          value={name}
          onChangeText={(value) => {
            setName(value);
            setError(null);
          }}
          maxLength={MAX_NAME_LENGTH}
          autoCapitalize="words"
          autoComplete="given-name"
          textContentType="givenName"
        />
        <TextField
          label={t('editProfile.about')}
          placeholder={t('editProfile.aboutPlaceholder')}
          counter={`${about.length}/${MAX_ABOUT_LENGTH}`}
          value={about}
          onChangeText={setAbout}
          maxLength={MAX_ABOUT_LENGTH}
          multiline
        />

        <View style={styles.group}>
          <ThemedText type="smallBold">{t('onboarding.profile.languages')}</ThemedText>
          <PickedValues
            labels={spokenLanguageNames(languages)}
            editLabel={t('editProfile.changeLanguages')}
            chooseLabel={t('editProfile.choose')}
            onEdit={() => setLanguagesOpen(true)}
          />
          <FieldError error={languagesError} />
        </View>
      </Screen>

      <Dialog
        visible={languagesOpen}
        title={t('onboarding.profile.languages')}
        closeLabel={t('common.done')}
        onClose={() => setLanguagesOpen(false)}>
        <SpokenLanguagePicker
          value={languages}
          onChange={(value) => {
            setLanguages(value);
            setError(null);
          }}
        />
      </Dialog>
    </>
  );
}

/**
 * The photo in its ring with the buttons under it, and a function that saves a waiting change.
 * A new photo or its removal first shows as a preview and is saved with its own button, or
 * together with the rest of the form. `name` gives the letter that stands in for a missing photo.
 */
function usePhotoEditor(name: string) {
  const { t } = useTranslation();
  const { profile, setPhoto } = useMyProfile();
  // The saved photo comes from the live profile; a change waits in pendingPhoto until it is saved.
  const avatarPath = profile?.avatarPath ?? null;
  const [pendingPhoto, setPendingPhoto] = useState<PendingPhoto | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<PhotoErrorKey | null>(null);

  async function choosePhoto() {
    setPhotoError(null);
    try {
      // Nothing shows as busy while the picker is open: on the web, closing it may never answer.
      const uri = await pickPhoto();
      if (!uri) return;
      setPhotoBusy(true);
      setPendingPhoto({ kind: 'new', ...(await preparePhoto(uri)) });
    } catch {
      setPhotoError('editProfile.photoFailed');
    }
    setPhotoBusy(false);
  }

  /** Saves the photo change on its own. Resolves to false when that failed. */
  async function savePhoto(): Promise<boolean> {
    if (!pendingPhoto) return true;
    setPhotoError(null);
    setPhotoBusy(true);
    const error = await setPhoto(pendingPhoto.kind === 'new' ? pendingPhoto.data : null);
    setPhotoBusy(false);
    if (error) {
      let key: PhotoErrorKey = 'common.errors.generic';
      if (isNetworkFailure(error)) key = 'common.errors.network';
      else if (pendingPhoto.kind === 'new') key = 'editProfile.photoFailed';
      setPhotoError(key);
      return false;
    }
    setPendingPhoto(null);
    return true;
  }

  function cancelPhoto() {
    setPendingPhoto(null);
    setPhotoError(null);
  }

  const question = pendingPhoto
    ? t(pendingPhoto.kind === 'new' ? 'editProfile.photoPreview' : 'editProfile.removePhotoQuestion')
    : null;

  const block = (
    <View style={styles.photo}>
      <RingedAvatar
        path={pendingPhoto ? null : avatarPath}
        previewUri={pendingPhoto?.kind === 'new' ? pendingPhoto.uri : null}
        name={name}
        size={AVATAR_SIZE}
      />
      {question ? <ThemedText themeColor="textSecondary" style={styles.photoText}>{question}</ThemedText> : null}
      <View style={styles.photoActions}>
        {pendingPhoto ? (
          <>
            <PillButton
              title={pendingPhoto.kind === 'new' ? t('editProfile.savePhoto') : t('editProfile.removePhotoConfirm')}
              tone={pendingPhoto.kind === 'remove' ? 'danger' : 'default'}
              loading={photoBusy}
              onPress={() => void savePhoto()}
            />
            <PillButton title={t('common.cancel')} disabled={photoBusy} onPress={cancelPhoto} />
          </>
        ) : (
          <>
            <PillButton
              title={avatarPath ? t('editProfile.changePhoto') : t('editProfile.addPhoto')}
              loading={photoBusy}
              onPress={() => void choosePhoto()}
            />
            {avatarPath ? (
              <PillButton
                title={t('editProfile.removePhoto')}
                tone="danger"
                disabled={photoBusy}
                onPress={() => {
                  setPhotoError(null);
                  setPendingPhoto({ kind: 'remove' });
                }}
              />
            ) : null}
            <HintButton label={t('editProfile.photoHintLabel')} hint={t('editProfile.photoHint')} />
          </>
        )}
      </View>
      <FieldError error={photoError ? t(photoError) : null} />
    </View>
  );

  return { block, save: savePhoto };
}

const styles = StyleSheet.create({
  photo: {
    alignItems: 'center',
    gap: Spacing.three,
    marginBottom: Spacing.two,
  },
  photoText: {
    textAlign: 'center',
  },
  photoActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.two,
  },
  group: {
    gap: Spacing.two,
  },
  loading: {
    alignSelf: 'center',
  },
});
