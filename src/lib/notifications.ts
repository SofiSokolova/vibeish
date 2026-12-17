import type { Href } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { useTranslation } from 'react-i18next';
import { AppState } from 'react-native';

import { isNetworkFailure } from '@/lib/auth-errors';
import { MeetupsTab } from '@/lib/meetups';
import { supabase } from '@/lib/supabase';

/** What a notification tells about; the values are `notifications.kind` in the database. */
export const NotificationKind = {
  Requests: 'requests',
  Invited: 'invited',
  Declined: 'declined',
  Left: 'left',
  Cancelled: 'cancelled',
  Reminder: 'reminder',
} as const;
export type NotificationKind = (typeof NotificationKind)[keyof typeof NotificationKind];

const KINDS: readonly string[] = Object.values(NotificationKind);

export function isNotificationKind(value: string): value is NotificationKind {
  return KINDS.includes(value);
}

/**
 * The switches in settings, in their order. The values are what `profile_private.muted_notifications`
 * keeps for the ones switched off: «Requests to my meetups» covers new requests and people who
 * aren't coming, «Answers to my requests» invitations and «Not this time».
 */
export const NotificationSetting = {
  Requests: 'requests',
  Answers: 'answers',
  Messages: 'messages',
  Reminders: 'reminders',
  Cancellations: 'cancellations',
} as const;
export type NotificationSetting = (typeof NotificationSetting)[keyof typeof NotificationSetting];

export const NOTIFICATION_SETTINGS = Object.values(NotificationSetting);

/** The list keeps a month of notifications; the server deletes older ones every night. */
const KEPT_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** One notification in the list, with what its texts need about the meetup. */
export type AppNotification = {
  id: string;
  kind: NotificationKind;
  listingId: string;
  /** How many requests a «new requests» notification counts. */
  requestCount: number;
  createdAt: Date;
  /** Not seen yet when the list was opened, so it is highlighted for that visit. */
  unread: boolean;
  listingTitle: string;
  placeName: string;
  startsAt: Date;
  /** The time is agreed in the chat. */
  timeTbd: boolean;
  /** The time zone of the meetup's city, in which its times are shown. */
  timezone: string;
  /** When the meetup's chat stops taking messages. */
  chatClosesAt: Date | null;
  /** Who isn't coming; null once they deleted their account. */
  actorName: string | null;
  /** Whether the person is in the meetup's chat, where a cancellation then leads. */
  inChat: boolean;
};

/** The person's notifications of the last 30 days, newest first. Null when they could not be loaded. */
export async function loadNotifications(): Promise<AppNotification[] | null> {
  const { data, error } = await supabase.rpc('my_notifications');
  if (error) return null;
  return data.flatMap((row) => {
    if (!isNotificationKind(row.kind)) return [];
    return [
      {
        id: row.id,
        kind: row.kind,
        listingId: row.listing_id,
        requestCount: row.request_count,
        createdAt: new Date(row.created_at),
        unread: row.read_at === null,
        listingTitle: row.listing_title,
        placeName: row.place_name,
        startsAt: new Date(row.starts_at),
        timeTbd: row.time_tbd,
        timezone: row.timezone,
        chatClosesAt: row.chat_closes_at ? new Date(row.chat_closes_at) : null,
        actorName: row.actor_name ?? null,
        inChat: row.in_chat,
      },
    ];
  });
}

// Marking read here counts the bell down at once, without waiting for Realtime.
const readListeners = new Set<() => void>();
let readsMarked = 0;

function subscribeReads(listener: () => void) {
  readListeners.add(listener);
  return () => {
    readListeners.delete(listener);
  };
}

const readsVersion = () => readsMarked;

/** Marks all the person's notifications as seen, which clears the bell's counter. */
export async function markNotificationsRead(): Promise<void> {
  const { error } = await supabase.rpc('mark_notifications_read');
  if (error) {
    console.warn('Could not mark the notifications as seen:', error.message);
    return;
  }
  readsMarked += 1;
  readListeners.forEach((listener) => listener());
}

async function countUnread(): Promise<number | null> {
  const since = new Date(Date.now() - KEPT_DAYS * DAY_MS).toISOString();
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null)
    .gte('created_at', since);
  return error ? null : (count ?? 0);
}

/**
 * How many notifications the signed-in person has not seen yet. It follows new ones live
 * through Realtime and counts again when the app comes back to the front, in case the
 * connection missed something meanwhile.
 */
export function useUnreadNotifications(userId: string | null): number {
  const marked = useSyncExternalStore(subscribeReads, readsVersion, readsVersion);
  const [changes, setChanges] = useState(0);
  const [counted, setCounted] = useState<{ userId: string; count: number } | null>(null);

  useEffect(() => {
    if (!userId) return undefined;
    const recount = () => setChanges((value) => value + 1);
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        recount,
      )
      .subscribe();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') recount();
    });
    return () => {
      appState.remove();
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  useEffect(() => {
    if (!userId) return undefined;
    let current = true;
    void countUnread().then((count) => {
      if (current && count !== null) setCounted({ userId, count });
    });
    return () => {
      current = false;
    };
  }, [userId, changes, marked]);

  return counted?.userId === userId ? counted.count : 0;
}

type Translate = ReturnType<typeof useTranslation>['t'];

/** A date in the meetup city's time zone, or in the device's where that zone is unknown. */
function formatIn(date: Date, timeZone: string, locale: string, options: Intl.DateTimeFormatOptions): string {
  try {
    return new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, options).format(date);
  }
}

/**
 * A notification's title and the line about its meetup, as the list shows them. Pushes say the
 * same, written by the server, with the kind's emoji after the title.
 */
export function notificationTexts(
  item: AppNotification,
  t: Translate,
  locale: string,
): { title: string; body: string } {
  const title = item.listingTitle;
  switch (item.kind) {
    case NotificationKind.Requests:
      return {
        title:
          item.requestCount > 1
            ? t('notifications.requestsNumber', { number: item.requestCount })
            : t('notifications.requests'),
        body: title,
      };
    case NotificationKind.Invited:
      return { title: t('notifications.invited'), body: t('notifications.invitedBody', { title }) };
    case NotificationKind.Declined:
      return { title: t('notifications.declined'), body: t('notifications.declinedBody', { title }) };
    case NotificationKind.Left:
      return {
        title: item.actorName ? t('notifications.left', { name: item.actorName }) : t('notifications.leftSomeone'),
        body: t('notifications.leftBody', { title }),
      };
    case NotificationKind.Cancelled: {
      if (!item.inChat || !item.chatClosesAt) return { title: t('notifications.cancelled'), body: title };
      // The chat takes messages until the end of its last day, at the midnight after it.
      const lastDay = new Date(item.chatClosesAt.getTime() - 1);
      const date = formatIn(lastDay, item.timezone, locale, { day: 'numeric', month: 'long' });
      return { title: t('notifications.cancelled'), body: t('notifications.cancelledBody', { title, date }) };
    }
    case NotificationKind.Reminder: {
      if (item.timeTbd) {
        return { title: t('notifications.reminderTomorrow'), body: t('notifications.reminderTomorrowBody', { title }) };
      }
      const time = formatIn(item.startsAt, item.timezone, locale, { hour: 'numeric', minute: '2-digit' });
      return {
        title: t('notifications.reminder', { time }),
        body: t('notifications.reminderBody', { title, place: item.placeName }),
      };
    }
    default:
      return { title, body: '' };
  }
}

/** A meetup's chat, where an invitation, a reminder or a chat message leads. */
export function chatHref(listingId: string): Href {
  return { pathname: '/meetups/[id]/chat', params: { id: listingId } };
}

/** The screen a notification opens: the place where the person can act on it. */
export function notificationTarget(kind: NotificationKind, listingId: string, inChat: boolean): Href {
  const requests: Href = { pathname: '/meetups/[id]/requests', params: { id: listingId } };
  const myRequests: Href = { pathname: '/meetups', params: { tab: MeetupsTab.Requests } };
  switch (kind) {
    case NotificationKind.Requests:
    case NotificationKind.Left:
      return requests;
    case NotificationKind.Invited:
    case NotificationKind.Reminder:
      return chatHref(listingId);
    case NotificationKind.Cancelled:
      return inChat ? chatHref(listingId) : myRequests;
    default:
      return myRequests;
  }
}

/** Which kinds the person switched off in settings, in the switches' order; null when they could not be loaded. */
export async function loadMutedNotifications(userId: string): Promise<NotificationSetting[] | null> {
  const { data, error } = await supabase
    .from('profile_private')
    .select('muted_notifications')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return null;
  const muted = new Set<string>(data?.muted_notifications ?? []);
  return NOTIFICATION_SETTINGS.filter((setting) => muted.has(setting));
}

export type SaveErrorKey = 'common.errors.network' | 'common.errors.generic';

/** Saves which kinds are switched off; resolves to what went wrong, or null once saved. */
export async function saveMutedNotifications(
  userId: string,
  muted: NotificationSetting[],
): Promise<SaveErrorKey | null> {
  const { error } = await supabase
    .from('profile_private')
    .update({ muted_notifications: muted })
    .eq('user_id', userId);
  if (!error) return null;
  return isNetworkFailure(error) ? 'common.errors.network' : 'common.errors.generic';
}
