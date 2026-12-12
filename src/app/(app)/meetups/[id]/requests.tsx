import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { FieldError } from '@/components/form-controls';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { SkillLevelDots } from '@/components/skill-level-dots';
import { ThemedText } from '@/components/themed-text';
import { hasSkillLevels, type CategorySlug } from '@/constants/categories';
import { ICONS } from '@/constants/icons';
import { spokenLanguageNames } from '@/constants/languages';
import { skillLevelInfo } from '@/constants/skill-levels';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { isNetworkFailure } from '@/lib/auth-errors';
import { loadUnreadCounts } from '@/lib/chat';
import {
  answerRequest,
  loadMeetupRequests,
  MISSING_MEETUP,
  type Applicant,
  type MeetupRequests,
  type MeetupsError,
  type Person,
} from '@/lib/meetups';
import { useMyProfile } from '@/lib/my-profile';
import { useBlockVersion } from '@/lib/people';

/** How many faces the group's line shows. */
const MAX_FACES = 4;

/** The answer given to a request on this screen. */
const Answer = {
  Invited: 'invited',
  Declined: 'declined',
} as const;
type Answer = (typeof Answer)[keyof typeof Answer];

type AnswerErrorKey =
  | 'requests.errors.full'
  | 'requests.errors.closed'
  | 'requests.errors.gone'
  | 'common.errors.network'
  | 'common.errors.generic';

/** One load's answer, so a late answer for another person, meetup or attempt is ignored. */
type Loaded = {
  userId: string;
  id: string;
  attempt: number;
  meetup: MeetupRequests | typeof MISSING_MEETUP;
  /** Unread messages in the meetup's chat, or undefined while it has none. */
  unread: number | undefined;
};

/**
 * The requests to join one of the person's meetups: who is in the group so far, and each
 * request with the person's level, languages and note, to invite or decline. A request opens
 * the person's profile.
 */
export default function MeetupRequestsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Requests answered here keep their card, showing the answer, until the screen opens again.
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [busy, setBusy] = useState<{ requestId: string; invite: boolean } | null>(null);
  const [errors, setErrors] = useState<Record<string, AnswerErrorKey>>({});
  // Blocking someone from their profile cancels their request or their place in the group, so
  // the screen loads again after a block or an unblock.
  const blockVersion = useBlockVersion();

  useEffect(() => {
    if (!userId || !id) return;
    let current = true;
    void Promise.all([loadMeetupRequests(userId, id), loadUnreadCounts()]).then(([meetup, unread]) => {
      if (!current) return;
      if (meetup && unread) {
        setLoaded({ userId, id, attempt, meetup, unread: unread.get(id) });
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => {
      current = false;
    };
  }, [userId, id, attempt, blockVersion]);

  const data = loaded && loaded.userId === userId && loaded.id === id ? loaded.meetup : null;

  async function answer(applicant: Applicant, invite: boolean) {
    const { requestId } = applicant;
    setBusy({ requestId, invite });
    setErrors((previous) => {
      const next = { ...previous };
      delete next[requestId];
      return next;
    });
    const error = await answerRequest(requestId, invite);
    setBusy(null);
    if (error) {
      setErrors((previous) => ({ ...previous, [requestId]: answerErrorKey(error) }));
      return;
    }
    setAnswers((previous) => ({ ...previous, [requestId]: invite ? Answer.Invited : Answer.Declined }));
    if (invite) {
      const person: Person = { userId: applicant.userId, name: applicant.name, avatarPath: applicant.avatarPath };
      setLoaded((previous) =>
        previous && previous.meetup !== MISSING_MEETUP
          ? {
              ...previous,
              meetup: {
                ...previous.meetup,
                going: previous.meetup.going + 1,
                invited: [...previous.meetup.invited, person],
              },
            }
          : previous,
      );
    }
  }

  let content: ReactNode;
  if (data === MISSING_MEETUP) {
    content = <Message text={t('requests.missing')} />;
  } else if (!data) {
    content = failed ? (
      <Message text={t('requests.loadError')}>
        <Button
          title={t('loadError.retry')}
          variant="secondary"
          onPress={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        />
      </Message>
    ) : (
      <ActivityIndicator color={theme.textSecondary} style={styles.loading} />
    );
  } else {
    const full = data.going >= data.groupMax;
    content = (
      <>
        <GroupSummary meetup={data} full={full} unread={loaded?.unread} />
        <SectionHeader title={t('requests.new')} />
        {data.waiting.length > 0 ? (
          <View role="list" style={styles.list}>
            {data.waiting.map((applicant) => (
              <ApplicantCard
                key={applicant.requestId}
                applicant={applicant}
                category={data.category}
                answer={answers[applicant.requestId]}
                full={full}
                busy={busy?.requestId === applicant.requestId ? busy : null}
                error={errors[applicant.requestId] ?? null}
                onAnswer={(invite) => void answer(applicant, invite)}
              />
            ))}
          </View>
        ) : (
          <ThemedText themeColor="textSecondary">{t('requests.empty')}</ThemedText>
        )}
      </>
    );
  }

  return (
    <Screen back title={t('requests.title')} subtitle={data && data !== MISSING_MEETUP ? data.title : undefined}>
      {content}
    </Screen>
  );
}

function answerErrorKey(error: MeetupsError): AnswerErrorKey {
  if (isNetworkFailure(error)) return 'common.errors.network';
  if (error.message === 'listing_full') return 'requests.errors.full';
  if (error.message === 'listing_closed') return 'requests.errors.closed';
  if (error.message === 'application_not_pending' || error.message === 'application_not_found') {
    return 'requests.errors.gone';
  }
  return 'common.errors.generic';
}

/** Names joined as the language lists them ("A, B and C"), or with commas where the runtime cannot. */
function listNames(names: string[], locale: string): string {
  try {
    return new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

/** Who is in the group so far, as faces and names, and how many spots are left. */
/**
 * Who is in the group so far, as faces and names, how many spots are left, and the group's
 * chat with its unread messages once someone is invited.
 */
function GroupSummary({ meetup, full, unread }: { meetup: MeetupRequests; full: boolean; unread: number | undefined }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const { profile } = useMyProfile();
  const me: Person = { userId: 'me', name: profile?.displayName ?? '', avatarPath: profile?.avatarPath ?? null };
  const friends = meetup.alreadyGoing - 1;
  const you = friends > 0 ? t('requests.youWithFriends', { number: friends }) : t('requests.you');
  const names = listNames([you, ...meetup.invited.map((person) => person.name)], i18n.language);
  const faces = [me, ...meetup.invited].slice(0, MAX_FACES);
  const spots = t('feed.spots', {
    taken: meetup.going,
    total: meetup.groupMax,
    left: meetup.groupMax - meetup.going,
  }).replace(/ (?=\S+$)/, '\u00A0');

  return (
    <View style={[styles.group, { borderColor: fx.meetups.border, backgroundColor: fx.meetups.note }]}>
      <View aria-hidden style={styles.faces}>
        {faces.map((person, index) => (
          <View
            key={person.userId}
            style={[styles.face, { borderColor: theme.background }, index > 0 && styles.faceOverlap]}>
            <Avatar
              path={person.avatarPath}
              name={person.name}
              size={32}
              tint={{ background: fx.author.background, text: fx.author.text }}
            />
          </View>
        ))}
      </View>
      <View style={styles.groupText}>
        <ThemedText style={styles.groupNames}>{t('requests.group', { names })}</ThemedText>
        <ThemedText
          accessibilityLiveRegion="polite"
          style={[styles.groupSpots, { color: full ? fx.meetups.status.green.text : fx.meetups.status.yellow.text }]}>
          {full ? t('requests.full') : spots}
        </ThemedText>
      </View>
      {/* The chat opens with the first invitation, so one made here counts too. */}
      {unread !== undefined || meetup.invited.length > 0 ? (
        <Pressable
          role="button"
          aria-label={unread ? t('requests.chatWithNew', { number: unread }) : t('requests.chat')}
          onPress={() => router.push({ pathname: '/meetups/[id]/chat', params: { id: meetup.id } })}
          style={({ pressed }) => [
            styles.chatButton,
            { borderColor: `${theme.picked}88`, backgroundColor: `${theme.picked}14` },
            pressed && styles.pressed,
          ]}>
          <Icon name={ICONS.chat} color={theme.picked} size={22} />
          {unread ? (
            // The page's own background reads well on the pink in both themes.
            <View style={[styles.chatBadge, { backgroundColor: theme.brandPink }]}>
              <ThemedText style={[styles.chatBadgeText, { color: theme.background }]}>{unread}</ThemedText>
            </View>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

type ApplicantCardProps = {
  applicant: Applicant;
  category: CategorySlug | null;
  /** The answer given on this screen, if any. */
  answer: Answer | undefined;
  /** The group has no spots left, so nobody else can be invited. */
  full: boolean;
  /** The answer being sent for this request right now. */
  busy: { invite: boolean } | null;
  error: AnswerErrorKey | null;
  onAnswer: (invite: boolean) => void;
};

/** Someone who asked to join: their level in the hobby, languages and note, with the two answers. */
function ApplicantCard({ applicant, category, answer, full, busy, error, onAnswer }: ApplicantCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const green = fx.meetups.status.green;
  // The letter of someone without a photo sits on the color of the feed card's author.
  const faceTint = { background: fx.author.background, text: fx.author.text };
  const level = applicant.level === null ? null : skillLevelInfo(applicant.level);
  const levelColor = level ? theme[level.color] : theme.textSecondary;
  const showLevel = category !== null && hasSkillLevels(category);
  const languages = spokenLanguageNames(applicant.languages).join(', ');

  return (
    <View
      role="listitem"
      style={[
        styles.card,
        {
          backgroundColor: fx.meetups.card,
          borderColor: answer === Answer.Invited ? green.text : fx.meetups.border,
          opacity: answer === Answer.Declined ? fx.meetups.faded : 1,
        },
      ]}>
      <Pressable
        role="link"
        accessibilityHint={t('person.open', { name: applicant.name })}
        onPress={() => router.push({ pathname: '/people/[id]', params: { id: applicant.userId } })}
        style={({ pressed }) => [styles.person, pressed && styles.pressed]}>
        <Avatar path={applicant.avatarPath} name={applicant.name} size={44} tint={faceTint} />
        <View style={styles.personText}>
          <ThemedText style={styles.name}>{applicant.name}</ThemedText>
          <View style={styles.details}>
            {showLevel ? (
              <>
                <SkillLevelDots level={level?.value ?? null} color={levelColor} glow={fx.dotGlow} />
                <ThemedText style={[styles.level, { color: levelColor }]}>
                  {level ? t(`skillLevel.${level.slug}.title`) : t('hobbies.noLevel')}
                </ThemedText>
              </>
            ) : null}
            {languages ? (
              <ThemedText themeColor="textSecondary" style={styles.languages}>
                {showLevel ? `· ${languages}` : languages}
              </ThemedText>
            ) : null}
          </View>
        </View>
        <Icon name={ICONS.more} color={theme.textSecondary} size={20} />
      </Pressable>

      {applicant.note ? (
        <ThemedText style={[styles.note, { backgroundColor: fx.meetups.note }]}>
          {t('feed.quote', { text: applicant.note })}
        </ThemedText>
      ) : null}

      {answer === Answer.Invited ? (
        <View style={styles.answered}>
          <Icon name={ICONS.check} color={green.text} size={16} />
          <ThemedText style={[styles.answeredText, { color: green.text }]}>{t('requests.invited')}</ThemedText>
        </View>
      ) : null}
      {answer === Answer.Declined ? (
        <ThemedText style={[styles.answeredText, { color: fx.meetups.status.muted.text }]}>
          {t('requests.declined')}
        </ThemedText>
      ) : null}
      {answer === undefined ? (
        <>
          <View style={styles.buttons}>
            <AnswerButton
              label={full ? t('requests.noSpots') : t('requests.invite')}
              look={
                full
                  ? { border: theme.border, background: 'transparent', text: theme.textSecondary }
                  : { border: green.text, background: green.background, text: green.text }
              }
              strong
              disabled={full || busy !== null}
              busy={busy?.invite === true}
              onPress={() => onAnswer(true)}
            />
            <AnswerButton
              label={t('requests.decline')}
              look={fx.meetups.plain}
              disabled={busy !== null}
              busy={busy?.invite === false}
              onPress={() => onAnswer(false)}
            />
          </View>
          <FieldError error={error ? t(error) : null} />
        </>
      ) : null}
    </View>
  );
}

type AnswerButtonProps = {
  label: string;
  look: { border: string; background: string; text: string };
  /** The main answer, in a heavier weight. */
  strong?: boolean;
  disabled: boolean;
  busy: boolean;
  onPress: () => void;
};

function AnswerButton({ label, look, strong = false, disabled, busy, onPress }: AnswerButtonProps) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-busy={busy}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.answerButton,
        { borderColor: look.border, backgroundColor: look.background, borderWidth: strong ? 1.5 : 1 },
        pressed && styles.pressed,
        disabled && !busy && styles.disabled,
      ]}>
      {busy ? (
        <ActivityIndicator size="small" color={look.text} />
      ) : (
        <ThemedText style={[styles.answerButtonText, { color: look.text, fontWeight: strong ? 800 : 700 }]}>
          {label}
        </ThemedText>
      )}
    </Pressable>
  );
}

function Message({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <View style={styles.message}>
      <ThemedText themeColor="textSecondary" style={styles.center}>
        {text}
      </ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingLeft: 14,
    paddingRight: 12,
    borderRadius: 18,
    borderWidth: 1,
  },
  faces: {
    flexDirection: 'row',
  },
  face: {
    borderWidth: 2,
    borderRadius: 18,
  },
  faceOverlap: {
    marginLeft: -10,
  },
  groupText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  groupNames: {
    fontSize: 14,
    lineHeight: 19,
    fontWeight: 700,
  },
  chatButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 800,
  },
  groupSpots: {
    fontSize: 13,
    lineHeight: 18,
  },
  list: {
    gap: 10,
  },
  card: {
    gap: 10,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  personText: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  name: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 700,
  },
  details: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 6,
  },
  level: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 700,
  },
  languages: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 600,
  },
  note: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    fontSize: 14,
    lineHeight: 20,
  },
  buttons: {
    flexDirection: 'row',
    gap: 8,
  },
  answerButton: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 14,
  },
  answerButtonText: {
    fontSize: 14,
    lineHeight: 18,
    textAlign: 'center',
  },
  answered: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  answeredText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 800,
  },
  message: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingTop: Spacing.five,
    paddingHorizontal: Spacing.three,
  },
  center: {
    textAlign: 'center',
  },
  loading: {
    marginTop: Spacing.five,
  },
  pressed: {
    opacity: 0.7,
  },
  disabled: {
    opacity: 0.5,
  },
});
