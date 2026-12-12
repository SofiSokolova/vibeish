import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { RingedAvatar } from '@/components/avatar';
import { BlockDialog, UnblockDialog, type DialogPerson } from '@/components/block-dialog';
import { Button } from '@/components/button';
import { HobbyList } from '@/components/hobby-picker';
import { ReportDialog } from '@/components/report-dialog';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import { spokenLanguageNames } from '@/constants/languages';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { loadPerson, MISSING_PERSON, useBlockChanges, type PersonProfile } from '@/lib/people';

const AVATAR_SIZE = 96;

/** One load's answer, so a late answer for another person or attempt is ignored. */
type Loaded = {
  userId: string;
  id: string;
  attempt: number;
  person: PersonProfile | typeof MISSING_PERSON;
};

/**
 * Someone else's profile, opened from their name or photo: who they are and their hobbies, with
 * Report and Block pinned at the bottom. A block does not show here for the blocked person, so
 * the profile looks the same from both sides; only the blocker sees Unblock instead of Block.
 */
export default function PersonScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const own = userId !== null && id === userId;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // The person's own name opens their own profile instead.
  useEffect(() => {
    if (own) router.replace('/profile');
  }, [own]);

  useEffect(() => {
    if (!userId || !id || own) return;
    let current = true;
    void loadPerson(userId, id).then((person) => {
      if (!current) return;
      if (person) {
        setLoaded({ userId, id, attempt, person });
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => {
      current = false;
    };
  }, [userId, id, attempt, own]);

  const data = loaded && loaded.userId === userId && loaded.id === id ? loaded.person : null;
  if (data && data !== MISSING_PERSON && userId) return <PersonView person={data} userId={userId} />;

  let content: ReactNode;
  if (data === MISSING_PERSON) {
    content = <ThemedText themeColor="textSecondary">{t('person.unavailable')}</ThemedText>;
  } else if (failed) {
    content = (
      <View style={styles.section}>
        <ThemedText themeColor="textSecondary">{t('person.loadError')}</ThemedText>
        <Button
          title={t('loadError.retry')}
          variant="secondary"
          onPress={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        />
      </View>
    );
  } else {
    content = <ActivityIndicator color={theme.textSecondary} style={styles.loading} />;
  }

  return (
    <Screen back centerTitle title={t('profile.title')}>
      {content}
    </Screen>
  );
}

/** Which dialog is open over the profile. */
const Open = {
  Report: 'report',
  Block: 'block',
  Unblock: 'unblock',
} as const;
type Open = (typeof Open)[keyof typeof Open];

function PersonView({ person, userId }: { person: PersonProfile; userId: string }) {
  const { t } = useTranslation();
  const blockedNow = useBlockChanges(userId);
  const [open, setOpen] = useState<Open | null>(null);
  // A block or an unblock made since the profile loaded counts, here or anywhere else.
  const blocked = blockedNow(person.id) ?? person.blocked;
  const dialogPerson: DialogPerson = { userId: person.id, name: person.name, avatarPath: person.avatarPath };
  const city = person.homeCity ? t(`city.${person.homeCity}`) : null;
  const where = [city, spokenLanguageNames(person.languages).join(', ')].filter(Boolean).join(' · ');
  const hasHobbies = Object.keys(person.hobbies).length > 0;
  const close = () => setOpen(null);

  const footer = (
    <View style={styles.actions}>
      <View style={styles.action}>
        <Button
          variant="secondary"
          icon={ICONS.report}
          title={t('person.report')}
          onPress={() => setOpen(Open.Report)}
        />
      </View>
      <View style={styles.action}>
        {blocked ? (
          <Button variant="secondary" title={t('person.unblock')} onPress={() => setOpen(Open.Unblock)} />
        ) : (
          <Button variant="danger" icon={ICONS.blocked} title={t('person.block')} onPress={() => setOpen(Open.Block)} />
        )}
      </View>
    </View>
  );

  return (
    <Screen back centerTitle title={t('profile.title')} footer={footer}>
      <View style={styles.top}>
        <RingedAvatar path={person.avatarPath} name={person.name} size={AVATAR_SIZE} />
        <ThemedText role="heading" style={styles.name}>
          {person.name}
        </ThemedText>
        {where ? (
          <ThemedText themeColor="textSecondary" style={styles.where}>
            {where}
          </ThemedText>
        ) : null}
      </View>

      {person.bio ? (
        <View style={styles.section}>
          <SectionHeader title={t('person.about')} />
          <ThemedText style={styles.about}>{person.bio}</ThemedText>
        </View>
      ) : null}

      {hasHobbies ? (
        <View style={styles.section}>
          <SectionHeader title={t('profile.hobbies')} />
          <HobbyList value={person.hobbies} />
        </View>
      ) : null}

      <ReportDialog
        target={open === Open.Report ? { kind: 'person', userId: person.id } : null}
        blockOffer={blocked ? null : dialogPerson}
        onClose={close}
      />
      <BlockDialog person={open === Open.Block ? dialogPerson : null} onClose={close} onBlocked={close} />
      <UnblockDialog person={open === Open.Unblock ? dialogPerson : null} onClose={close} onUnblocked={close} />
    </Screen>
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
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  action: {
    flex: 1,
  },
  loading: {
    alignSelf: 'center',
  },
});
