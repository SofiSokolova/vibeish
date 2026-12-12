import { useSyncExternalStore } from 'react';

import { CATEGORIES, type CategorySlug } from '@/constants/categories';
import { CITIES, type CitySlug } from '@/constants/cities';
import { toSkillLevel, type SkillLevel } from '@/constants/skill-levels';
import { isNetworkFailure } from '@/lib/auth-errors';
import { supabase } from '@/lib/supabase';

/** What taking part costs: nothing, chipping in, or a price. The values are `listings.cost_type`. */
export const CostType = {
  Free: 'free',
  Split: 'split',
  Paid: 'paid',
} as const;
export type CostType = (typeof CostType)[keyof typeof CostType];

/** A listing as a feed card shows it. */
export type FeedItem = {
  id: string;
  category: CategorySlug;
  /** Who the meetup is for, or null when any level is welcome. */
  forLevel: SkillLevel | null;
  title: string;
  description: string;
  startsAt: Date;
  /** The day is set and the time is agreed in the chat. */
  timeTbd: boolean;
  city: CitySlug;
  placeName: string;
  /** The largest group, counting the author. */
  groupMax: number;
  spotsLeft: number;
  costType: CostType;
  /** The price in euros, or about what each person chips in when the cost is split. */
  costEur: number | null;
  author: {
    id: string;
    name: string;
    avatarPath: string | null;
    /** The author's own level in this hobby, or null when they give none. */
    level: SkillLevel | null;
  };
};

/**
 * Which way a card left the feed: right asks to join (vibe), left skips it (nah). The values
 * are `swipes.direction`.
 */
export const SwipeDirection = {
  Left: 'left',
  Right: 'right',
} as const;
export type SwipeDirection = (typeof SwipeDirection)[keyof typeof SwipeDirection];

/** The feed's quick date choices. */
export const DateFilter = {
  Today: 'today',
  Weekend: 'weekend',
} as const;
export type DateFilter = (typeof DateFilter)[keyof typeof DateFilter];

function atMidnight(date: Date, addDays = 0): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + addDays);
}

/** Whether a listing starts on the chosen days, in the device's time zone. */
export function matchesDate(startsAt: Date, filter: DateFilter | null, now: Date): boolean {
  if (filter === null) return true;
  if (filter === DateFilter.Today) return startsAt >= atMidnight(now) && startsAt < atMidnight(now, 1);
  // This weekend: the coming Saturday and Sunday, or the current ones at the weekend.
  const weekday = now.getDay();
  const saturday = atMidnight(now, weekday === 0 ? -1 : 6 - weekday);
  return startsAt >= saturday && startsAt < atMidnight(saturday, 2);
}

/**
 * When a listing starts: the weekday and time within the coming week, the date and time after
 * that and for a meetup that is over.
 */
export function formatWhen(startsAt: Date, now: Date, locale: string): string {
  const withinWeek = startsAt >= atMidnight(now) && startsAt < atMidnight(now, 7);
  const text = new Intl.DateTimeFormat(
    locale,
    withinWeek
      ? { weekday: 'short', hour: 'numeric', minute: '2-digit' }
      : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' },
  ).format(startsAt);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** The day of a meetup whose time is agreed in the chat: the weekday, day and month. */
export function formatDay(startsAt: Date, locale: string): string {
  const text = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'long' }).format(startsAt);
  return text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
}

/** A price in euros, with cents only when there are any. */
export function formatEuros(amount: number, locale: string): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  const options = {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  } as const;
  try {
    // "€" rather than "EUR" in every language.
    return new Intl.NumberFormat(locale, { ...options, currencyDisplay: 'narrowSymbol' }).format(amount);
  } catch {
    return new Intl.NumberFormat(locale, options).format(amount);
  }
}

/** How far around the chosen city's center the feed looks for meetups. */
const FEED_RADIUS_KM = 25;
/** The most meetups the feed loads at once. */
const FEED_LIMIT = 50;

function toCostType(value: string): CostType | null {
  return Object.values(CostType).find((type) => type === value) ?? null;
}

/**
 * The meetups around a city that the person can still ask to join, soonest first: approved,
 * upcoming, with a free spot, not their own and not swiped before. Each comes with its
 * author's name, photo and level in the hobby. Null when they could not be loaded.
 */
export async function loadFeed(city: CitySlug): Promise<FeedItem[] | null> {
  const { center } = CITIES.find((item) => item.slug === city) ?? CITIES[0];
  try {
    const { data, error } = await supabase.rpc('feed_listings', {
      p_lat: center.lat,
      p_lng: center.lng,
      p_radius_km: FEED_RADIUS_KM,
      p_limit: FEED_LIMIT,
    });
    if (error) return null;
    const authorIds = [...new Set(data.map((row) => row.author_id))];
    if (authorIds.length === 0) return [];

    const [authors, interests] = await Promise.all([
      supabase.from('profiles').select('id, display_name, avatar_path').in('id', authorIds),
      supabase.from('user_interests').select('user_id, category, skill_level').in('user_id', authorIds),
    ]);
    if (authors.error || interests.error) return null;
    const profiles = new Map(authors.data.map((profile) => [profile.id, profile]));
    const levels = new Map(interests.data.map((row) => [`${row.user_id}|${row.category}`, toSkillLevel(row.skill_level)]));

    return data.flatMap((row): FeedItem[] => {
      const category = CATEGORIES.find((item) => item.slug === row.category)?.slug;
      const rowCity = CITIES.find((item) => item.slug === row.city)?.slug;
      const costType = toCostType(row.cost_type);
      const author = profiles.get(row.author_id);
      // A hobby, city or cost this version of the app does not know, or an author it cannot see, leaves the meetup out.
      if (!category || !rowCity || !costType || !author) return [];
      return [
        {
          id: row.id,
          category,
          forLevel: toSkillLevel(row.skill_level),
          title: row.title,
          description: row.description,
          startsAt: new Date(row.starts_at),
          timeTbd: row.time_tbd,
          city: rowCity,
          placeName: row.place_name,
          groupMax: row.group_max,
          spotsLeft: row.spots_left,
          costType,
          costEur: row.cost_eur ?? null,
          author: {
            id: row.author_id,
            name: author.display_name,
            avatarPath: author.avatar_path,
            level: levels.get(`${row.author_id}|${row.category}`) ?? null,
          },
        },
      ];
    });
  } catch {
    return null;
  }
}

/** Why a swipe could not be saved. */
export const SwipeError = {
  /** The meetup no longer takes requests: it is full, closed or out of sight. */
  Closed: 'closed',
  Network: 'network',
  Other: 'other',
} as const;
export type SwipeError = (typeof SwipeError)[keyof typeof SwipeError];

/**
 * Saves a swipe; going right also sends the request to join with its note, which may be
 * empty. Returns what went wrong, or null when it worked.
 */
export async function saveSwipe(listingId: string, direction: SwipeDirection, note = ''): Promise<SwipeError | null> {
  try {
    const { error } = await supabase.rpc('swipe_listing', {
      p_listing_id: listingId,
      p_direction: direction,
      p_note: note.trim(),
    });
    if (!error) return null;
    // 23505: the request was sent before, say on another device, so it is there already.
    if (error.code === '23505') return null;
    // 42501: the access rules turn the request away.
    if (error.code === '42501') return SwipeError.Closed;
    return isNetworkFailure(error) ? SwipeError.Network : SwipeError.Other;
  } catch {
    return SwipeError.Network;
  }
}

// The meetups swiped since the app started, for each person, so a card that leaves from its own
// screen leaves the feed too. The database leaves them out of the next feed anyway.
let swiped: ReadonlySet<string> = new Set();
const swipeListeners = new Set<() => void>();

const swipeKey = (userId: string, listingId: string) => `${userId}|${listingId}`;

/** Remembers that a meetup left the person's feed, whether swiped there or on its own screen. */
export function rememberSwipe(userId: string, listingId: string) {
  swiped = new Set(swiped).add(swipeKey(userId, listingId));
  swipeListeners.forEach((listener) => listener());
}

function subscribeToSwipes(listener: () => void) {
  swipeListeners.add(listener);
  return () => {
    swipeListeners.delete(listener);
  };
}

const readSwipes = () => swiped;

/** Tells whether the person swiped a meetup since the app started. */
export function useSwiped(userId: string): (listingId: string) => boolean {
  const current = useSyncExternalStore(subscribeToSwipes, readSwipes, readSwipes);
  return (listingId) => current.has(swipeKey(userId, listingId));
}
