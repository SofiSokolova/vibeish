import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import {
  loadNotifications,
  markNotificationsRead,
  NotificationKind,
  notificationTarget,
  notificationTexts,
  type AppNotification,
} from '@/lib/notifications';

const KIND_ICONS: Record<NotificationKind, IconName> = {
  [NotificationKind.Requests]: ICONS.newRequests,
  [NotificationKind.Invited]: ICONS.invited,
  [NotificationKind.Declined]: ICONS.declined,
  [NotificationKind.Left]: ICONS.left,
  [NotificationKind.Cancelled]: ICONS.meetupCancelled,
  [NotificationKind.Reminder]: ICONS.reminder,
};

const MINUTE_MS = 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * MINUTE_MS;

/** One load's answer, so a late answer for an earlier attempt is ignored. */
type Loaded = { attempt: number; now: Date; items: AppNotification[] };

function sameDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

/** When a notification came: minutes or hours ago today, then yesterday, the weekday, the date. */
function timeLabel(at: Date, now: Date, t: ReturnType<typeof useTranslation>['t'], locale: string): string {
  const minutes = Math.floor((now.getTime() - at.getTime()) / MINUTE_MS);
  if (minutes < 1) return t('notifications.justNow');
  if (minutes < 60) return t('notifications.minutesAgo', { number: minutes });
  if (sameDay(at, now)) return t('notifications.hoursAgo', { number: Math.floor(minutes / 60) });
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (sameDay(at, yesterday)) return t('notifications.yesterday');
  if (now.getTime() - at.getTime() < WEEK_MS) return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(at);
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(at);
}

/**
 * The notifications of the last 30 days behind the feed's bell, under «Today» and «Earlier».
 * Opening the list marks them all as seen; the new ones stay highlighted for this visit.
 */
export default function NotificationsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void loadNotifications().then((items) => {
      if (!current) return;
      if (!items) {
        setFailed(true);
        return;
      }
      setLoaded({ attempt, now: new Date(), items });
      setFailed(false);
      if (items.some((item) => item.unread)) void markNotificationsRead();
    });
    return () => {
      current = false;
    };
  }, [attempt]);

  const data = loaded?.attempt === attempt ? loaded : null;

  let content: ReactNode;
  if (data && data.items.length === 0) {
    content = <EmptyList />;
  } else if (data) {
    const today = data.items.filter((item) => sameDay(item.createdAt, data.now));
    const earlier = data.items.filter((item) => !sameDay(item.createdAt, data.now));
    content = (
      <>
        {today.length > 0 ? <NotificationGroup title={t('notifications.today')} items={today} now={data.now} /> : null}
        {earlier.length > 0 ? (
          <NotificationGroup title={t('notifications.earlier')} items={earlier} now={data.now} />
        ) : null}
      </>
    );
  } else if (failed) {
    content = (
      <View style={styles.message}>
        <ThemedText themeColor="textSecondary" style={styles.center}>
          {t('notifications.loadError')}
        </ThemedText>
        <Button
          title={t('notifications.retry')}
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
    <Screen back title={t('notifications.title')}>
      {content}
    </Screen>
  );
}

function NotificationGroup({ title, items, now }: { title: string; items: AppNotification[]; now: Date }) {
  return (
    <View style={styles.group}>
      <ThemedText role="heading" themeColor="textSecondary" style={styles.groupTitle}>
        {title}
      </ThemedText>
      <View role="list" style={styles.items}>
        {items.map((item) => (
          <NotificationRow key={item.id} item={item} now={now} />
        ))}
      </View>
    </View>
  );
}

function NotificationRow({ item, now }: { item: AppNotification; now: Date }) {
  const { t, i18n } = useTranslation();
  const fx = useEffects();
  const kind = fx.notifications.kinds[item.kind];
  const look = item.unread ? fx.notifications.unread : fx.notifications.item;
  const { title, body } = notificationTexts(item, t, i18n.language);
  const time = timeLabel(item.createdAt, now, t, i18n.language);
  const label = [title, body, time, item.unread ? t('notifications.unread') : null].filter(Boolean).join(', ');

  return (
    <Pressable
      role="link"
      aria-label={label}
      onPress={() => router.push(notificationTarget(item.kind, item.listingId, item.inChat))}
      style={({ pressed }) => [
        styles.item,
        { borderColor: look.border, backgroundColor: look.background },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.kindIcon, { backgroundColor: kind.tint }]}>
        <Icon name={KIND_ICONS[item.kind]} color={kind.color} size={20} />
      </View>
      <View style={styles.texts}>
        <ThemedText style={styles.title}>{title}</ThemedText>
        <ThemedText style={[styles.body, { color: fx.card.meta }]}>{body}</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.time}>
          {time}
        </ThemedText>
      </View>
      {item.unread ? <View style={[styles.dot, { backgroundColor: fx.notifications.unread.dot }]} /> : null}
    </Pressable>
  );
}

function EmptyList() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { borderColor: theme.brandPink, backgroundColor: `${theme.brandPink}14` }]}>
        <Icon name={ICONS.notifications} color={theme.brandPink} size={44} />
      </View>
      <ThemedText style={styles.emptyTitle}>{t('notifications.empty')}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: Spacing.two,
  },
  groupTitle: {
    marginTop: Spacing.one,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 800,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  items: {
    gap: Spacing.two,
  },
  item: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  kindIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  title: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: 700,
  },
  body: {
    fontSize: 13,
    lineHeight: 18,
  },
  time: {
    fontSize: 12,
    lineHeight: 16,
  },
  dot: {
    alignSelf: 'center',
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingTop: 120,
    paddingHorizontal: 20,
  },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: 800,
    textAlign: 'center',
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
