import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { FieldError, HintButton } from '@/components/form-controls';
import { Icon } from '@/components/icon';
import { requestsPreview, PushAskSheet } from '@/components/push-ask-sheet';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import type { CategorySlug } from '@/constants/categories';
import { HOBBY_IMAGES } from '@/constants/hobby-images';
import { ICONS } from '@/constants/icons';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { isNetworkFailure } from '@/lib/auth-errors';
import { loadUnreadCounts } from '@/lib/chat';
import { formatDay, formatWhen } from '@/lib/feed';
import {
  cancelMeetup,
  loadMyMeetups,
  loadMyRequests,
  MeetupState,
  MeetupsTab,
  RequestState,
  withdrawRequest,
  type ByTime,
  type MyMeetup,
  type MyRequest,
} from '@/lib/meetups';
import { usePushAsk } from '@/lib/push';

const TABS = Object.values(MeetupsTab);

/** The colors of a status pill (see `Effects.meetups.status`). */
const Tone = {
  Pink: 'pink',
  Cyan: 'cyan',
  Green: 'green',
  Yellow: 'yellow',
  Neutral: 'neutral',
  Muted: 'muted',
} as const;
type Tone = (typeof Tone)[keyof typeof Tone];

/** How a card looks in each state: a meetup that is over for the person fades. */
type Look = { tone: Tone; highlighted?: boolean; faded?: boolean };

const MEETUP_LOOKS: Record<MeetupState, Look> = {
  [MeetupState.Review]: { tone: Tone.Neutral },
  [MeetupState.Rejected]: { tone: Tone.Muted, faded: true },
  [MeetupState.Live]: { tone: Tone.Cyan },
  [MeetupState.Requests]: { tone: Tone.Pink, highlighted: true },
  [MeetupState.Full]: { tone: Tone.Green },
  [MeetupState.Cancelled]: { tone: Tone.Muted, faded: true },
  [MeetupState.Past]: { tone: Tone.Muted, faded: true },
};

const REQUEST_LOOKS: Record<RequestState, Look> = {
  [RequestState.Waiting]: { tone: Tone.Yellow },
  [RequestState.Invited]: { tone: Tone.Green },
  [RequestState.Declined]: { tone: Tone.Muted, faded: true },
  [RequestState.NoSpots]: { tone: Tone.Muted, faded: true },
  [RequestState.Cancelled]: { tone: Tone.Muted, faded: true },
  [RequestState.Past]: { tone: Tone.Muted, faded: true },
};

/** One load's answer, so a late answer for another person or attempt is ignored. */
type Loaded = {
  userId: string;
  attempt: number;
  now: Date;
  mine: ByTime<MyMeetup>;
  requests: ByTime<MyRequest>;
  /** Unread messages in each chat the person is in, by meetup. */
  unread: Map<string, number>;
};

type ActionErrorKey = 'common.errors.network' | 'common.errors.generic';

/**
 * The person's meetups as two tabs: the ones they created and the ones they asked to join. The
 * `tab` parameter opens «My requests», as notifications about answers do, and `published` names
 * a meetup just published, after which the screen asks about pushes.
 */
export default function MeetupsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const params = useLocalSearchParams<{ tab?: string; published?: string }>();
  const tabParam = params.tab === MeetupsTab.Requests ? MeetupsTab.Requests : null;
  const [tab, setTab] = useState<MeetupsTab>(tabParam ?? MeetupsTab.Mine);
  // A notification can open this screen again on «My requests» while it is already open.
  const [shownTabParam, setShownTabParam] = useState(tabParam);
  if (tabParam !== shownTabParam) {
    setShownTabParam(tabParam);
    if (tabParam) setTab(tabParam);
  }
  const pushAsk = usePushAsk();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [withdrawing, setWithdrawing] = useState<MyRequest | null>(null);
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState<ActionErrorKey | null>(null);
  const [cancelling, setCancelling] = useState<MyMeetup | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<ActionErrorKey | null>(null);

  // Loads again whenever the screen comes back into view, such as after publishing a meetup.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let current = true;
      const now = new Date();
      // A meetup stays in the list until the end of its day, then moves to the past ones.
      const since = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      void Promise.all([loadMyMeetups(userId, since), loadMyRequests(userId, since), loadUnreadCounts()]).then(
        ([mine, requests, unread]) => {
          if (!current) return;
          if (mine && requests && unread) {
            setLoaded({ userId, attempt, now, mine, requests, unread });
            setFailed(false);
          } else {
            setFailed(true);
          }
        },
      );
      return () => {
        current = false;
      };
    }, [userId, attempt]),
  );

  const data = loaded?.userId === userId ? loaded : null;
  const counts = data ? { mine: data.mine.upcoming.length, requests: data.requests.upcoming.length } : null;

  // After publishing a meetup: the requests it may get, once its card is here.
  const { published } = params;
  const publishedTitle = published ? (data?.mine.upcoming.find((meetup) => meetup.id === published)?.title ?? null) : null;
  const { offer } = pushAsk;
  useEffect(() => {
    if (!publishedTitle) return;
    void offer(requestsPreview(t, publishedTitle));
    router.setParams({ published: undefined });
  }, [publishedTitle, offer, t]);

  function openWithdraw(request: MyRequest) {
    setWithdrawError(null);
    setWithdrawing(request);
  }

  async function confirmWithdraw() {
    if (!withdrawing) return;
    setWithdrawBusy(true);
    setWithdrawError(null);
    const error = await withdrawRequest(withdrawing.id);
    setWithdrawBusy(false);
    if (error) {
      setWithdrawError(isNetworkFailure(error) ? 'common.errors.network' : 'common.errors.generic');
      return;
    }
    const id = withdrawing.id;
    setLoaded((previous) =>
      previous
        ? {
            ...previous,
            requests: {
              ...previous.requests,
              upcoming: previous.requests.upcoming.filter((request) => request.id !== id),
            },
          }
        : previous,
    );
    setWithdrawing(null);
  }

  function openCancel(meetup: MyMeetup) {
    setCancelError(null);
    setCancelling(meetup);
  }

  async function confirmCancel() {
    if (!cancelling) return;
    setCancelBusy(true);
    setCancelError(null);
    const error = await cancelMeetup(cancelling.id);
    setCancelBusy(false);
    if (error) {
      setCancelError(isNetworkFailure(error) ? 'common.errors.network' : 'common.errors.generic');
      return;
    }
    setCancelling(null);
    // A cancelled meetup changes its status and one nobody asked to join is gone, so the list loads again.
    setAttempt((value) => value + 1);
  }

  let content: ReactNode;
  if (!data) {
    content = failed ? (
      <View style={styles.message}>
        <ThemedText themeColor="textSecondary" style={styles.center}>
          {t('meetups.loadError')}
        </ThemedText>
        <Button
          title={t('loadError.retry')}
          variant="secondary"
          onPress={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        />
      </View>
    ) : (
      <ActivityIndicator color={theme.textSecondary} style={styles.loading} />
    );
  } else if (tab === MeetupsTab.Mine) {
    const meetupCard = (meetup: MyMeetup) => (
      <MyMeetupCard
        key={meetup.id}
        meetup={meetup}
        now={data.now}
        unread={data.unread.get(meetup.id)}
        onCancel={() => openCancel(meetup)}
      />
    );
    content = (
      <>
        {data.mine.upcoming.length > 0 ? (
          <View role="list" style={styles.list}>
            {data.mine.upcoming.map(meetupCard)}
          </View>
        ) : (
          <View style={styles.message}>
            <ThemedText themeColor="textSecondary" style={styles.center}>
              {t('meetups.mineEmpty')}
            </ThemedText>
            <Button title={t('feed.createOwn')} onPress={() => router.push('/create')} />
          </View>
        )}
        {data.mine.past.length > 0 ? (
          <PastMeetups key={MeetupsTab.Mine} count={data.mine.past.length}>
            {data.mine.past.map(meetupCard)}
          </PastMeetups>
        ) : null}
      </>
    );
  } else {
    const requestCard = (request: MyRequest) => (
      <MyRequestCard
        key={request.id}
        request={request}
        now={data.now}
        unread={data.unread.get(request.meetup.id)}
        onWithdraw={() => openWithdraw(request)}
      />
    );
    content = (
      <>
        {data.requests.upcoming.length > 0 ? (
          <View role="list" style={styles.list}>
            {data.requests.upcoming.map(requestCard)}
          </View>
        ) : (
          <View style={styles.message}>
            <ThemedText themeColor="textSecondary" style={styles.center}>
              {t('meetups.requestsEmpty')}
            </ThemedText>
          </View>
        )}
        {data.requests.past.length > 0 ? (
          <PastMeetups key={MeetupsTab.Requests} count={data.requests.past.length}>
            {data.requests.past.map(requestCard)}
          </PastMeetups>
        ) : null}
      </>
    );
  }

  return (
    <Screen back title={t('meetups.title')}>
      <MeetupTabs tab={tab} counts={counts} onChange={setTab} />
      {content}

      <Dialog
        visible={withdrawing !== null}
        title={t('meetups.withdrawTitle')}
        closeLabel={t('common.cancel')}
        onClose={() => setWithdrawing(null)}
        action={{ label: t('meetups.withdrawConfirm'), onPress: () => void confirmWithdraw(), loading: withdrawBusy }}>
        <ThemedText themeColor="textSecondary">{t('meetups.withdrawBody')}</ThemedText>
        <FieldError error={withdrawError ? t(withdrawError) : null} />
      </Dialog>

      <Dialog
        visible={cancelling !== null}
        title={t('meetups.cancelTitle')}
        closeLabel={t('meetups.cancelKeep')}
        onClose={() => setCancelling(null)}
        action={{
          label: t('meetups.cancelConfirm'),
          onPress: () => void confirmCancel(),
          loading: cancelBusy,
          danger: true,
        }}>
        <ThemedText themeColor="textSecondary">
          {/* A meetup nobody is waiting on or coming to is deleted instead (`cancel_listing()`). */}
          {cancelling && cancelling.newRequests + cancelling.invited === 0
            ? t('meetups.cancelBodyEmpty')
            : t('meetups.cancelBody')}
        </ThemedText>
        <FieldError error={cancelError ? t(cancelError) : null} />
      </Dialog>
      {pushAsk.preview ? <PushAskSheet preview={pushAsk.preview} onClose={pushAsk.close} /> : null}
    </Screen>
  );
}

/** The two tabs as segments, each with how many meetups it holds; the chosen one is in the gradient. */
function MeetupTabs({
  tab,
  counts,
  onChange,
}: {
  tab: MeetupsTab;
  counts: Record<MeetupsTab, number> | null;
  onChange: (tab: MeetupsTab) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();

  return (
    <View role="tablist" style={[styles.tabs, { backgroundColor: `${theme.text}0D` }]}>
      {TABS.map((value) => {
        const selected = value === tab;
        const count = counts?.[value] ?? 0;
        const name = t(`meetups.${value}`);
        // No-break spaces keep the count with the last word when a long name wraps.
        const label = count > 0 ? `${name}\u00A0·\u00A0${count}` : name;
        return (
          <Pressable
            key={value}
            role="tab"
            aria-label={label}
            aria-selected={selected}
            onPress={() => onChange(value)}
            style={({ pressed }) => [
              styles.tab,
              selected && { backgroundImage: fx.create.background, boxShadow: fx.meetups.tabGlow },
              pressed && styles.pressed,
            ]}>
            <ThemedText numberOfLines={2} style={[styles.tabText, { color: selected ? fx.create.icon : fx.card.meta }]}>
              {label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** When a meetup starts, as the feed's cards write it. */
function useWhen(startsAt: Date, timeTbd: boolean, now: Date): string {
  const { t, i18n } = useTranslation();
  return timeTbd
    ? t('feed.dayTimeTbd', { day: formatDay(startsAt, i18n.language) })
    : formatWhen(startsAt, now, i18n.language);
}

/**
 * A meetup the person created, with where it stands. `unread` counts the chat's unread
 * messages and is undefined while the meetup has no chat.
 */
function MyMeetupCard({
  meetup,
  now,
  unread,
  onCancel,
}: {
  meetup: MyMeetup;
  now: Date;
  unread: number | undefined;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const when = useWhen(meetup.startsAt, meetup.timeTbd, now);
  const open = meetup.state === MeetupState.Live || meetup.state === MeetupState.Requests;
  const meta = [when, meetup.placeName];
  if (open) {
    // A no-break space keeps the number on the line of the words before it.
    meta.push(t('meetups.spotsLeft', { left: meetup.groupMax - meetup.going }).replace(/ (?=\S+$)/, '\u00A0'));
  }

  let status: string;
  if (meetup.state === MeetupState.Requests) {
    status = t('meetups.status.newRequests', { number: meetup.newRequests });
  } else if (meetup.state === MeetupState.Full) {
    status = t('meetups.status.full', { taken: meetup.going, total: meetup.groupMax });
  } else {
    status = t(`meetups.status.${meetup.state}`);
  }
  // The requests open once there is someone to answer or someone already invited.
  const approved = open || meetup.state === MeetupState.Full;
  const hasRequests = approved && (meetup.newRequests > 0 || meetup.invited > 0);
  // A meetup can be called off until it starts.
  const cancellable =
    meetup.state !== MeetupState.Cancelled && meetup.state !== MeetupState.Past && meetup.startsAt > now;

  return (
    <MeetupCard
      category={meetup.category}
      title={meetup.title}
      meta={meta.join(' · ')}
      status={status}
      look={MEETUP_LOOKS[meetup.state]}
      hint={
        meetup.state === MeetupState.Review ? (
          <HintButton label={t('meetups.reviewHintLabel')} hint={t('meetups.reviewHint')} />
        ) : null
      }
      note={meetup.state === MeetupState.Rejected ? meetup.rejectionReason : null}>
      {hasRequests ? (
        <CardAction
          label={t('requests.title')}
          accessibleLabel={
            meetup.newRequests > 0 ? t('meetups.requestsWithNew', { number: meetup.newRequests }) : undefined
          }
          badge={meetup.newRequests}
          look="main"
          onPress={() => router.push({ pathname: '/meetups/[id]/requests', params: { id: meetup.id } })}
        />
      ) : null}
      {unread === undefined ? null : (
        <CardAction
          label={t('meetups.chat')}
          accessibleLabel={unread > 0 ? t('meetups.chatWithNew', { number: unread }) : undefined}
          badge={unread}
          look="plain"
          onPress={() => router.push({ pathname: '/meetups/[id]/chat', params: { id: meetup.id } })}
        />
      )}
      {cancellable ? (
        <CardAction label={t('meetups.cancel')} accessibleLabel={t('meetups.cancelConfirm')} onPress={onCancel} />
      ) : null}
    </MeetupCard>
  );
}

/**
 * The person's request to join someone else's meetup, with where it stands and, once invited,
 * its chat. `unread` is undefined while the person is not in the chat.
 */
function MyRequestCard({
  request,
  now,
  unread,
  onWithdraw,
}: {
  request: MyRequest;
  now: Date;
  unread: number | undefined;
  onWithdraw: () => void;
}) {
  const { t } = useTranslation();
  const { meetup } = request;
  const when = useWhen(meetup.startsAt, meetup.timeTbd, now);
  const meta = [when, meetup.placeName];
  if (meetup.organizer) meta.push(t('meetups.hostedBy', { name: meetup.organizer }));
  const waiting = request.state === RequestState.Waiting;

  return (
    <MeetupCard
      category={meetup.category}
      title={meetup.title}
      meta={meta.join(' · ')}
      status={t(`meetups.status.${request.state}`)}
      look={REQUEST_LOOKS[request.state]}
      note={waiting && request.note ? t('meetups.yourNote', { note: request.note }) : null}>
      {waiting ? <CardAction label={t('meetups.withdraw')} onPress={onWithdraw} /> : null}
      {/* The chat stays after the meetup is over or cancelled, until it is deleted. */}
      {unread === undefined ? null : (
        <CardAction
          label={t('meetups.openChat')}
          accessibleLabel={unread > 0 ? t('meetups.chatWithNew', { number: unread }) : undefined}
          badge={unread}
          look="main"
          onPress={() => router.push({ pathname: '/meetups/[id]/chat', params: { id: meetup.id } })}
        />
      )}
    </MeetupCard>
  );
}

/** The meetups whose day is over, folded under a button at the end of the list. */
function PastMeetups({ count, children }: { count: number; children: ReactNode }) {
  const { t } = useTranslation();
  const fx = useEffects();
  const [open, setOpen] = useState(false);
  // No-break spaces keep the count with the word, as on the tabs.
  const label = `${t('meetups.past')} · ${count}`;

  return (
    <View style={styles.list}>
      <Pressable
        role="button"
        aria-label={label}
        aria-expanded={open}
        onPress={() => setOpen((value) => !value)}
        style={({ pressed }) => [styles.pastToggle, pressed && styles.pressed]}>
        <ThemedText style={[styles.pastText, { color: fx.card.meta }]}>{label}</ThemedText>
        <Icon name={open ? ICONS.showLess : ICONS.chooseMore} color={fx.card.meta} size={20} />
      </Pressable>
      {open ? (
        <View role="list" style={styles.list}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

type CardActionProps = {
  label: string;
  /** What screen readers say instead of the label, such as how many requests are new. */
  accessibleLabel?: string;
  /** A count in a pink badge after the label; nothing shows for 0. */
  badge?: number;
  /** `main` is outlined in pink, `plain` in the card's quiet outline, `quiet` is text alone. */
  look?: 'main' | 'plain' | 'quiet';
  onPress: () => void;
};

/** A button at the bottom of a card. */
function CardAction({ label, accessibleLabel, badge = 0, look = 'quiet', onPress }: CardActionProps) {
  const theme = useTheme();
  const fx = useEffects();
  const pink = fx.meetups.status.pink;
  const { plain } = fx.meetups;
  const outlines = {
    main: { borderWidth: 1, borderColor: pink.text, backgroundColor: pink.background },
    plain: { borderWidth: 1, borderColor: plain.border, backgroundColor: plain.background },
    quiet: null,
  };
  const colors = { main: pink.text, plain: theme.text, quiet: fx.card.meta };

  return (
    <Pressable
      role="button"
      aria-label={accessibleLabel ?? label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        outlines[look],
        pressed && styles.pressed,
      ]}>
      <ThemedText style={[styles.actionText, { color: colors[look] }]}>{label}</ThemedText>
      {badge > 0 ? (
        // The page's own background reads well on the pink in both themes.
        <View style={[styles.badge, { backgroundColor: theme.brandPink }]}>
          <ThemedText style={[styles.badgeText, { color: theme.background }]}>{badge}</ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

type MeetupCardProps = {
  category: CategorySlug | null;
  title: string;
  meta: string;
  status: string;
  look: Look;
  /** A «?» after the status that explains it. */
  hint?: ReactNode;
  /** A short text under the card's top, such as the note sent with a request. */
  note?: string | null;
  /** The card's buttons. */
  children?: ReactNode;
};

/** A card in the list: the hobby's picture, the title, when and where, and a status pill. */
function MeetupCard({ category, title, meta, status, look, hint, note, children }: MeetupCardProps) {
  const fx = useEffects();
  const colors = fx.meetups.status[look.tone];

  return (
    <View
      role="listitem"
      style={[
        styles.card,
        {
          backgroundColor: fx.meetups.card,
          borderColor: look.highlighted ? fx.meetups.highlight : fx.meetups.border,
          opacity: look.faded ? fx.meetups.faded : 1,
        },
      ]}>
      <View style={styles.cardTop}>
        <HobbyPicture category={category} />
        <View style={styles.cardText}>
          <ThemedText style={styles.title}>{title}</ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.meta}>
            {meta}
          </ThemedText>
          <View style={styles.statusRow}>
            <View style={[styles.status, { backgroundColor: colors.background }]}>
              <ThemedText style={[styles.statusText, { color: colors.text }]}>{status}</ThemedText>
            </View>
            {hint ? <View style={styles.hint}>{hint}</View> : null}
          </View>
        </View>
      </View>
      {note ? (
        <ThemedText style={[styles.note, { backgroundColor: fx.meetups.note, color: fx.card.meta }]}>{note}</ThemedText>
      ) : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

/** The hobby's 3D picture, or an icon on a tint for a hobby without one. */
function HobbyPicture({ category }: { category: CategorySlug | null }) {
  const fx = useEffects();
  const picture = category ? HOBBY_IMAGES[category] : undefined;
  return (
    <View aria-hidden style={styles.picture}>
      {picture ? (
        <Image source={picture} style={styles.picture} contentFit="contain" />
      ) : (
        <View style={[styles.picture, styles.pictureFallback, { backgroundColor: `${fx.card.icon}14` }]}>
          <Icon name={ICONS.hobby} color={fx.card.icon} size={24} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 16,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 12,
  },
  // Long names in some languages wrap to a second line on narrow phones instead of being cut.
  tabText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: 800,
    textAlign: 'center',
  },
  list: {
    gap: 12,
  },
  card: {
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  cardTop: {
    flexDirection: 'row',
    gap: 12,
  },
  picture: {
    width: 48,
    height: 48,
  },
  pictureFallback: {
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: 700,
  },
  meta: {
    fontSize: 13,
    lineHeight: 18,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  status: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 800,
  },
  // The «?» keeps its full touch area without making the row taller.
  hint: {
    marginVertical: -10,
  },
  note: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    fontSize: 13,
    lineHeight: 19,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  action: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  actionText: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: 700,
  },
  badge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: 800,
  },
  pastToggle: {
    flexDirection: 'row',
    gap: 4,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pastText: {
    fontSize: 14,
    lineHeight: 18,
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
