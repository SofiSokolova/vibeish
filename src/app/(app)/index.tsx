import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { JoinWarning } from '@/components/block-dialog';
import { Button } from '@/components/button';
import { FeedBackdrop } from '@/components/feed-backdrop';
import { FeedBottomBar } from '@/components/feed-bottom-bar';
import { FeedFilters } from '@/components/feed-filters';
import { Icon, type IconName } from '@/components/icon';
import { Logo } from '@/components/logo';
import { invitationPreview, PushAskSheet } from '@/components/push-ask-sheet';
import { RequestNoteSheet } from '@/components/request-note-sheet';
import { RoundButton } from '@/components/round-button';
import { SideMenu } from '@/components/side-menu';
import { SentStatus, SwipeDeck, type SentRequest, type SwipeDeckHandle } from '@/components/swipe-deck';
import { ThemedText } from '@/components/themed-text';
import { CITIES, type CitySlug } from '@/constants/cities';
import { ICONS } from '@/constants/icons';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import {
  loadFeed,
  matchesDate,
  rememberSwipe,
  saveSwipe,
  SwipeDirection,
  useSwiped,
  type DateFilter,
  type FeedItem,
} from '@/lib/feed';
import { useMyProfile } from '@/lib/my-profile';
import { useUnreadNotifications } from '@/lib/notifications';
import { isBlockedInGroup, useBlockChanges } from '@/lib/people';
import { usePushAsk } from '@/lib/push';

/** The feed's two views, switched by the tabs under the header. */
const FeedView = {
  Feed: 'feed',
  Map: 'map',
} as const;
type FeedView = (typeof FeedView)[keyof typeof FeedView];

/** One load's answer, so a late answer for another city or attempt is ignored. */
type Loaded = { city: CitySlug; attempt: number; items: FeedItem[] };

/** The main screen: meetups near you, as cards to swipe or, later, on a map. */
export default function FeedScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const { profile } = useMyProfile();
  const isSwiped = useSwiped(userId);
  const blockedNow = useBlockChanges(userId);
  const unread = useUnreadNotifications(userId || null);
  const pushAsk = usePushAsk();
  const deck = useRef<SwipeDeckHandle>(null);
  const checking = useRef(false);
  const [view, setView] = useState<FeedView>(FeedView.Feed);
  const [menuOpen, setMenuOpen] = useState(false);
  const [now] = useState(() => new Date());
  const [chosenCity, setChosenCity] = useState<CitySlug | null>(null);
  const [date, setDate] = useState<DateFilter | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // The meetup whose note is being written, while the sheet is open.
  const [noteFor, setNoteFor] = useState<FeedItem | null>(null);
  // The meetup whose group has someone the person blocked, while the warning is open.
  const [warningFor, setWarningFor] = useState<FeedItem | null>(null);
  const [sent, setSent] = useState<SentRequest | null>(null);

  // The person's own city; when theirs is not supported yet, the first in the list, where the app starts.
  const city = chosenCity ?? profile?.homeCity ?? CITIES[0].slug;

  useEffect(() => {
    let current = true;
    void loadFeed(city).then((items) => {
      if (!current) return;
      if (items) {
        setLoaded({ city, attempt, items });
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => {
      current = false;
    };
  }, [city, attempt]);

  const items = loaded?.city === city ? loaded.items : null;
  // Someone blocked since the feed loaded takes their meetups along.
  const left = (items ?? []).filter((item) => !isSwiped(item.id) && blockedNow(item.author.id) !== true);
  const shown = left.filter((item) => matchesDate(item.startsAt, date, now));

  function handleSwiped(item: FeedItem, direction: SwipeDirection) {
    rememberSwipe(userId, item.id);
    if (direction === SwipeDirection.Left) {
      setSent(null);
      // A skip that is not saved only brings the card back next time.
      void saveSwipe(item.id, SwipeDirection.Left);
    }
  }

  /** A right swipe or VIBE: first a warning when someone the person blocked is in the group, then the note. */
  async function vibe(item: FeedItem) {
    if (checking.current) return;
    checking.current = true;
    const blockedInGroup = await isBlockedInGroup(item.id);
    checking.current = false;
    if (blockedInGroup) setWarningFor(item);
    else setNoteFor(item);
  }

  async function sendRequest(item: FeedItem, note: string) {
    const error = await saveSwipe(item.id, SwipeDirection.Right, note);
    if (error) return error;
    setNoteFor(null);
    setSent({ organizer: item.author.name, withNote: note.trim().length > 0 });
    deck.current?.send();
    void pushAsk.offer(invitationPreview(t, item.title));
    return null;
  }

  let content: ReactNode;
  if (view === FeedView.Map) {
    content = (
      <View style={styles.message}>
        <ThemedText themeColor="textSecondary" style={styles.center}>
          {t('feed.mapSoon')}
        </ThemedText>
      </View>
    );
  } else if (!items && failed) {
    content = (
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
    );
  } else if (!items) {
    content = (
      <View style={styles.message}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  } else if (shown.length > 0) {
    content = (
      <View style={styles.deck}>
        <SwipeDeck
          ref={deck}
          items={shown}
          now={now}
          sent={sent}
          onVibe={(item) => void vibe(item)}
          onSwiped={handleSwiped}
          onDetails={(item) => router.push({ pathname: '/meetups/[id]', params: { id: item.id } })}
        />
      </View>
    );
  } else {
    content = (
      <View style={styles.message}>
        <SentStatus sent={sent} />
        <ThemedText themeColor="textSecondary" style={styles.center}>
          {left.length > 0 ? t('feed.emptyFiltered') : t('feed.empty')}
        </ThemedText>
        <Button title={t('feed.createOwn')} onPress={() => router.push('/create')} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: theme.background, paddingTop: insets.top }]}>
      <FeedBackdrop />
      <View style={styles.column}>
        <View style={styles.header}>
          <View style={styles.headerStart}>
            <RoundButton icon={ICONS.menu} label={t('menu.title')} onPress={() => setMenuOpen(true)} />
            <Logo />
          </View>
          <View style={styles.headerActions}>
            <HeaderButton icon={ICONS.search} label={t('feed.search')} />
            <HeaderButton
              icon={ICONS.notifications}
              label={unread > 0 ? t('notifications.bell', { number: unread }) : t('feed.notifications')}
              count={unread}
              onPress={() => router.push('/notifications')}
            />
          </View>
        </View>

        <View role="tablist" style={styles.tabs}>
          <ViewTab label={t('tabs.feed')} selected={view === FeedView.Feed} onPress={() => setView(FeedView.Feed)} />
          <ViewTab label={t('tabs.map')} selected={view === FeedView.Map} onPress={() => setView(FeedView.Map)} />
        </View>

        <FeedFilters
          city={city}
          onCityChange={(slug) => {
            setChosenCity(slug);
            setSent(null);
          }}
          date={date}
          onDateChange={(value) => {
            setDate(value);
            setSent(null);
          }}
        />

        {content}

        <FeedBottomBar />
      </View>

      <SideMenu visible={menuOpen} onClose={() => setMenuOpen(false)} />
      {noteFor ? (
        <RequestNoteSheet
          organizer={noteFor.author.name}
          onSend={(note) => sendRequest(noteFor, note)}
          onClose={() => setNoteFor(null)}
        />
      ) : null}
      <JoinWarning
        visible={warningFor !== null}
        onContinue={() => {
          setNoteFor(warningFor);
          setWarningFor(null);
        }}
        onClose={() => setWarningFor(null)}
      />
      {pushAsk.preview ? <PushAskSheet preview={pushAsk.preview} onClose={pushAsk.close} /> : null}
    </View>
  );
}

/**
 * A round button in the header, with a counter such as the bell's new notifications. Search
 * gets its screen in a later stage.
 */
function HeaderButton({
  icon,
  label,
  count = 0,
  onPress,
}: {
  icon: IconName;
  label: string;
  count?: number;
  onPress?: () => void;
}) {
  const theme = useTheme();
  const fx = useEffects();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.headerButton,
        { backgroundColor: fx.glass, borderColor: fx.glassBorder, boxShadow: fx.glassShadow },
        pressed && styles.pressed,
      ]}>
      <Icon name={icon} color={theme.text} size={22} />
      {count > 0 ? (
        <View aria-hidden style={[styles.badge, { backgroundColor: theme.accent }]}>
          <ThemedText style={[styles.badgeText, { color: theme.onAccent }]}>{count > 9 ? '9+' : count}</ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

function ViewTab({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      role="tab"
      aria-selected={selected}
      onPress={onPress}
      style={[styles.tab, { borderBottomColor: selected ? theme.brandPink : 'transparent' }]}>
      <ThemedText
        themeColor={selected ? 'text' : 'textSecondary'}
        style={[styles.tabLabel, selected && styles.tabSelected]}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    overflow: 'hidden',
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.three,
    paddingHorizontal: 20,
  },
  headerStart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerActions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 11,
    lineHeight: 18,
    fontWeight: 800,
  },
  tabs: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 28,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.one,
  },
  tab: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.one,
    borderBottomWidth: 2,
  },
  tabLabel: {
    fontWeight: 700,
  },
  tabSelected: {
    fontWeight: 800,
  },
  deck: {
    flex: 1,
    paddingTop: 14,
    paddingHorizontal: 22,
  },
  message: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.five,
  },
  center: {
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
