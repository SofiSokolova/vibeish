import { Image } from 'expo-image';
import { router, useIsFocused, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
  type AnimatedRef,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/avatar';
import { BackButton } from '@/components/back-button';
import { JoinWarning } from '@/components/block-dialog';
import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { LocationBlock } from '@/components/location-block';
import { invitationPreview, PushAskSheet } from '@/components/push-ask-sheet';
import { ReportDialog } from '@/components/report-dialog';
import { RequestNoteSheet } from '@/components/request-note-sheet';
import { RoundButton } from '@/components/round-button';
import { Screen } from '@/components/screen';
import { SectionHeader } from '@/components/section-header';
import { SkillLevelDots } from '@/components/skill-level-dots';
import { ThemedText } from '@/components/themed-text';
import { HOBBY_IMAGES } from '@/constants/hobby-images';
import { ICONS } from '@/constants/icons';
import { spokenLanguageNames } from '@/constants/languages';
import { skillLevelInfo } from '@/constants/skill-levels';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { CostType, formatEuros, rememberSwipe, saveSwipe, SwipeDirection } from '@/lib/feed';
import { ApplicationStatus, loadMeetup, MISSING_MEETUP, type MeetupDetails } from '@/lib/meetups';
import { isBlockedInGroup, useBlockChanges } from '@/lib/people';
import { usePushAsk } from '@/lib/push';

// Typed by hand: on Windows, Expo Router's typed routes list (app)/index as `/index` instead of `/`.
const FEED = '/' as Href;

/** One load's answer, so a late answer for another person, meetup or attempt is ignored. */
type Loaded = {
  userId: string;
  id: string;
  attempt: number;
  meetup: MeetupDetails | typeof MISSING_MEETUP;
};

/**
 * A meetup on its own screen, opened from the feed's «Details»: the hobby, who it is for and
 * the organizer on top, then what it is about, when, how many people, the cost, the languages
 * and where. At the bottom NAH skips it and VIBE asks to join with a note. The header reports a
 * problem with the meetup, and the organizer opens their profile.
 */
export default function MeetupScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId || !id) return;
    let current = true;
    void loadMeetup(userId, id).then((meetup) => {
      if (!current) return;
      if (meetup) {
        setLoaded({ userId, id, attempt, meetup });
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => {
      current = false;
    };
  }, [userId, id, attempt]);

  const data = loaded && loaded.userId === userId && loaded.id === id ? loaded.meetup : null;
  if (data && data !== MISSING_MEETUP && userId) return <MeetupDetailsView meetup={data} userId={userId} />;

  let content: ReactNode;
  if (data === MISSING_MEETUP) {
    content = <Message text={t('requests.missing')} />;
  } else if (failed) {
    content = (
      <Message text={t('meetups.loadError')}>
        <Button
          title={t('loadError.retry')}
          variant="secondary"
          onPress={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        />
      </Message>
    );
  } else {
    content = <ActivityIndicator color={theme.textSecondary} style={styles.loading} />;
  }

  return (
    <Screen back title={t('meetup.title')}>
      {content}
    </Screen>
  );
}

/**
 * Where the person stands with a meetup they did not create: a request that went out here, or
 * an earlier one. `past` says the meetup's day is over.
 */
function requestStatus(
  meetup: MeetupDetails,
  sentNow: { withNote: boolean } | null,
  past: boolean,
  t: ReturnType<typeof useTranslation>['t'],
): { text: string; good: boolean } | null {
  if (sentNow) {
    return {
      text: sentNow.withNote ? t('feed.sentNote', { name: meetup.author?.name ?? '' }) : t('feed.sent'),
      good: true,
    };
  }
  if (meetup.cancelled) return { text: t('meetups.status.cancelled'), good: false };
  if (past) return { text: t('meetups.status.past'), good: false };
  switch (meetup.request) {
    case ApplicationStatus.Pending:
      return { text: t('feed.sent'), good: true };
    case ApplicationStatus.Accepted:
      return { text: t('meetups.status.invited'), good: true };
    case ApplicationStatus.Declined:
      return { text: t('meetups.status.declined'), good: false };
    case ApplicationStatus.Withdrawn:
      return { text: t('meetup.withdrawn'), good: false };
    default:
      return meetup.spotsLeft > 0 ? null : { text: t('meetups.status.noSpots'), good: false };
  }
}

function MeetupDetailsView({ meetup, userId }: { meetup: MeetupDetails; userId: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const insets = useSafeAreaInsets();
  const locale = i18n.language;
  const [noteOpen, setNoteOpen] = useState(false);
  const [warningOpen, setWarningOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [heroHeight, setHeroHeight] = useState(0);
  const [sentNow, setSentNow] = useState<{ withNote: boolean } | null>(null);
  const checking = useRef(false);
  const scroll = useAnimatedRef<Animated.ScrollView>();
  const focused = useIsFocused();
  const blockedNow = useBlockChanges(userId);
  const pushAsk = usePushAsk();
  const sides = { paddingLeft: insets.left + 20, paddingRight: insets.right + 20 };
  const { author } = meetup;
  const organizerBlocked = author ? (blockedNow(author.id) ?? author.blocked) : false;
  // Blocked here or from the organizer's profile: the person can no longer join, so an upcoming
  // meetup's screen leaves for the feed once it is in front again. A past meetup's stays.
  const blockedJustNow = author !== null && blockedNow(author.id) === true;
  const upcoming = meetup.startsAt > new Date();

  useEffect(() => {
    if (blockedJustNow && upcoming && focused) router.dismissTo(FEED);
  }, [blockedJustNow, upcoming, focused]);

  const level = meetup.forLevel === null ? null : skillLevelInfo(meetup.forLevel);
  // The hobby is written in the level's colour, which always comes with the dots.
  const levelColor = level ? theme[level.color] : theme.textSecondary;
  const hobbyColor = level ? theme[level.color] : fx.card.icon;
  const cityName = t(`city.${meetup.city}`);
  const going = meetup.groupMax - meetup.spotsLeft;
  const languages = spokenLanguageNames(meetup.languages).join(', ');

  let price = t('feed.free');
  if (meetup.costType !== CostType.Free && meetup.costEur !== null) {
    const amount = formatEuros(meetup.costEur, locale);
    price =
      meetup.costType === CostType.Split
        ? t('meetup.splitPrice', { price: amount })
        : t('meetup.paidPrice', { price: amount });
  }

  async function sendRequest(note: string) {
    const error = await saveSwipe(meetup.id, SwipeDirection.Right, note);
    if (error) return error;
    rememberSwipe(userId, meetup.id);
    setNoteOpen(false);
    setSentNow({ withNote: note.trim().length > 0 });
    void pushAsk.offer(invitationPreview(t, meetup.title));
    return null;
  }

  /** VIBE: first a warning when someone the person blocked is in the group, then the note. */
  async function respond() {
    if (checking.current) return;
    checking.current = true;
    const blockedInGroup = await isBlockedInGroup(meetup.id);
    checking.current = false;
    if (blockedInGroup) setWarningOpen(true);
    else setNoteOpen(true);
  }

  function skip() {
    rememberSwipe(userId, meetup.id);
    // A skip that is not saved only brings the meetup back to the feed next time.
    void saveSwipe(meetup.id, SwipeDirection.Left);
    if (router.canGoBack()) router.back();
    else router.replace(FEED);
  }

  const now = new Date();
  const past = meetup.startsAt < new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const status = requestStatus(meetup, sentNow, past, t);

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <Animated.ScrollView ref={scroll} style={styles.scroll}>
        <View
          onLayout={({ nativeEvent }) => setHeroHeight(nativeEvent.layout.height)}
          style={[
            styles.hero,
            sides,
            { paddingTop: insets.top + Spacing.three, backgroundImage: fx.card.header, borderBottomColor: fx.meetups.highlight },
          ]}>
          <View style={[styles.column, styles.heroContent]}>
            <View style={styles.heroTop}>
              <BackButton />
              {meetup.own ? null : (
                <RoundButton icon={ICONS.warning} label={t('report.title.meetup')} onPress={() => setReporting(true)} />
              )}
            </View>
            <View style={styles.heroRow}>
              <HobbyPicture meetup={meetup} />
              <View style={styles.hobby}>
                <ThemedText style={[styles.category, { color: hobbyColor }]}>{t(`category.${meetup.category}`)}</ThemedText>
                <View style={styles.level}>
                  <SkillLevelDots level={level?.value ?? null} color={levelColor} size={9} glow={fx.dotGlow} />
                  <ThemedText style={[styles.levelName, { color: levelColor }]}>
                    {t(`listingLevel.${level?.slug ?? 'any'}`)}
                  </ThemedText>
                </View>
              </View>
              <Organizer meetup={meetup} />
            </View>
            <ThemedText role="heading" style={styles.title}>
              {meetup.title}
            </ThemedText>
          </View>
        </View>

        {/* An own meetup has no buttons at the bottom to keep its end above the phone's navigation bar. */}
        <View style={[styles.main, sides, { paddingBottom: meetup.own ? insets.bottom + Spacing.four : Spacing.five }]}>
          <View style={[styles.column, styles.mainContent]}>
            {meetup.description ? (
              <View style={styles.section}>
                <SectionHeader title={t('meetup.about')} />
                <ThemedText style={styles.description}>{meetup.description}</ThemedText>
              </View>
            ) : null}

            <View role="list" style={styles.facts}>
              <Fact
                icon={ICONS.time}
                main={formatMeetupDate(meetup.startsAt, !meetup.timeTbd, locale)}
                detail={meetup.timeTbd ? t('meetup.timeInChat') : null}
              />
              <Fact
                icon={ICONS.people}
                main={`${going}/${meetup.groupMax}`}
                detail={meetup.spotsLeft > 0 ? t('meetup.spotsLeft', { left: meetup.spotsLeft }) : t('meetups.status.noSpots')}
              />
              <Fact
                icon={ICONS.price}
                main={price}
                detail={meetup.costType === CostType.Free ? null : t(`create.costTypes.${meetup.costType}`)}
              />
              {languages ? <Fact icon={ICONS.language} main={languages} detail={t('create.languages')} /> : null}
            </View>

            <LocationBlock name={meetup.placeName} details={cityName} label={`${meetup.placeName}, ${cityName}`} />
          </View>
        </View>
      </Animated.ScrollView>
      {heroHeight > 0 ? <StatusBarBackdrop scroll={scroll} heroHeight={heroHeight} /> : null}

      {meetup.own ? null : (
        <View
          style={[
            styles.footer,
            sides,
            { paddingBottom: insets.bottom + Spacing.three, borderTopColor: fx.bar.border, backgroundColor: theme.background },
          ]}>
          <View style={[styles.column, styles.footerRow]}>
            {status ? (
              <ThemedText
                role="status"
                style={[styles.status, { color: status.good ? fx.sent.text : theme.textSecondary }]}>
                {status.text}
              </ThemedText>
            ) : (
              <>
                <Pressable
                  role="button"
                  aria-label={t('feed.nahLabel')}
                  onPress={skip}
                  style={({ pressed }) => [
                    styles.nah,
                    { backgroundColor: fx.nah.background, borderColor: fx.nah.border, boxShadow: fx.nah.shadow },
                    pressed && styles.pressed,
                  ]}>
                  <Icon name={ICONS.nah} color={fx.nah.icon} size={24} />
                </Pressable>
                <Pressable
                  role="button"
                  aria-label={t('meetup.respond')}
                  onPress={() => void respond()}
                  style={({ pressed }) => [
                    styles.vibe,
                    { backgroundImage: fx.vibe.background, borderColor: fx.vibe.border, boxShadow: fx.vibe.shadow },
                    pressed && styles.pressed,
                  ]}>
                  <Icon name={ICONS.vibe} color={fx.vibe.icon} size={22} />
                  <ThemedText style={[styles.vibeText, { color: fx.vibe.icon }]}>{t('meetup.respond')}</ThemedText>
                </Pressable>
              </>
            )}
          </View>
        </View>
      )}

      {noteOpen ? (
        <RequestNoteSheet
          organizer={meetup.author?.name ?? ''}
          onSend={sendRequest}
          onClose={() => setNoteOpen(false)}
        />
      ) : null}
      <JoinWarning
        visible={warningOpen}
        onContinue={() => {
          setWarningOpen(false);
          setNoteOpen(true);
        }}
        onClose={() => setWarningOpen(false)}
      />
      <ReportDialog
        target={reporting ? { kind: 'meetup', listingId: meetup.id } : null}
        blockOffer={
          author && !organizerBlocked ? { userId: author.id, name: author.name, avatarPath: author.avatarPath } : null
        }
        onClose={() => setReporting(false)}
      />
      {pushAsk.preview ? <PushAskSheet preview={pushAsk.preview} onClose={pushAsk.close} /> : null}
    </View>
  );
}

type StatusBarBackdropProps = {
  scroll: AnimatedRef<Animated.ScrollView>;
  heroHeight: number;
};

/**
 * Covers what scrolls behind the phone's clock with what is there without it: the screen's background and,
 * while the header is in view, the header's color once more at the same place. So the text and the buttons
 * go away below the status bar, and no edge shows.
 */
function StatusBarBackdrop({ scroll, heroHeight }: StatusBarBackdropProps) {
  const theme = useTheme();
  const fx = useEffects();
  const insets = useSafeAreaInsets();
  const scrolled = useScrollOffset(scroll);
  const heroStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -scrolled.get() }] }));

  return (
    <View style={[styles.statusBar, { height: insets.top, backgroundColor: theme.background }]}>
      <Animated.View style={[{ height: heroHeight, backgroundImage: fx.card.header }, heroStyle]} />
    </View>
  );
}

/** The weekday, date and, unless it is agreed in the chat, the time, such as «Суббота, 5 декабря в 18:00». */
function formatMeetupDate(date: Date, withTime: boolean, locale: string): string {
  const text = new Intl.DateTimeFormat(
    locale,
    withTime
      ? { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }
      : { weekday: 'long', day: 'numeric', month: 'long' },
  ).format(date);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** The hobby's 3D picture, or an icon for a hobby without one. */
function HobbyPicture({ meetup }: { meetup: MeetupDetails }) {
  const fx = useEffects();
  const picture = HOBBY_IMAGES[meetup.category];
  return (
    <View aria-hidden style={[styles.picture, { filter: fx.card.iconShadow }]}>
      {picture ? (
        <Image source={picture} style={styles.picture} contentFit="contain" />
      ) : (
        <View style={[styles.picture, styles.pictureFallback, { backgroundColor: fx.glass, borderColor: fx.glassBorder }]}>
          <Icon name={ICONS.hobby} color={fx.card.icon} size={40} />
        </View>
      )}
    </View>
  );
}

/** The organizer with their own level in the hobby, in the corner of the header. */
function Organizer({ meetup }: { meetup: MeetupDetails }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const { author } = meetup;

  // An organizer who deleted the account has no name or photo left, only a muted label.
  if (!author) {
    const name = t('chat.deletedAccount');
    return (
      <View accessible aria-label={t('meetup.organizer', { name })} style={styles.organizer}>
        <Avatar path={null} name="" size={44} tint={fx.author} />
        <ThemedText numberOfLines={1} style={[styles.organizerName, { color: theme.textSecondary }]}>
          {name}
        </ThemedText>
      </View>
    );
  }

  const level = author.level === null ? null : skillLevelInfo(author.level);
  const label = [t('meetup.organizer', { name: author.name }), level ? t(`skillLevel.${level.slug}.title`) : null]
    .filter(Boolean)
    .join(', ');

  // Opens the organizer's profile, or the person's own for their own meetup.
  return (
    <Pressable
      role="link"
      aria-label={label}
      onPress={() => router.push({ pathname: '/people/[id]', params: { id: author.id } })}
      style={({ pressed }) => [styles.organizer, pressed && styles.pressed]}>
      <Avatar path={author.avatarPath} name={author.name} size={44} tint={fx.author} />
      <ThemedText numberOfLines={1} style={styles.organizerName}>
        {author.name}
      </ThemedText>
      {level ? <SkillLevelDots level={level.value} color={theme[level.color]} /> : null}
    </Pressable>
  );
}

function Fact({ icon, main, detail }: { icon: IconName; main: string; detail: string | null }) {
  const fx = useEffects();
  return (
    <View role="listitem" style={styles.fact}>
      <View aria-hidden style={[styles.factIcon, { backgroundColor: `${fx.card.icon}14` }]}>
        <Icon name={icon} color={fx.card.icon} size={24} />
      </View>
      <View style={styles.factText}>
        <ThemedText style={styles.factMain}>{main}</ThemedText>
        {detail ? (
          <ThemedText themeColor="textSecondary" style={styles.factDetail}>
            {detail}
          </ThemedText>
        ) : null}
      </View>
    </View>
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
  screen: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  column: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  statusBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  hero: {
    paddingBottom: Spacing.four,
    borderBottomWidth: 1,
  },
  heroContent: {
    gap: 14,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  picture: {
    width: 88,
    height: 88,
  },
  pictureFallback: {
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hobby: {
    flex: 1,
    minWidth: 0,
    gap: Spacing.two,
  },
  category: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 800,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  level: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  levelName: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 700,
  },
  organizer: {
    alignItems: 'center',
    gap: Spacing.one,
    width: 72,
  },
  organizerName: {
    maxWidth: 72,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 700,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: 800,
  },
  main: {
    paddingTop: 20,
  },
  mainContent: {
    gap: 18,
  },
  section: {
    gap: Spacing.two,
  },
  description: {
    fontSize: 15,
    lineHeight: 23,
  },
  facts: {
    gap: 14,
  },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  factIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  factText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  factMain: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: 700,
  },
  factDetail: {
    fontSize: 13,
    lineHeight: 18,
  },
  footer: {
    paddingTop: 14,
    borderTopWidth: 1,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
  },
  nah: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vibe: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: 56,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  vibeText: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: 800,
    letterSpacing: 0.6,
  },
  status: {
    flex: 1,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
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
});
