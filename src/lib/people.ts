import { useSyncExternalStore } from 'react';

import { CITIES, type CitySlug } from '@/constants/cities';
import { fromInterestRows, type HobbyChoices } from '@/lib/hobbies';
import { supabase } from '@/lib/supabase';

/** Someone else's profile as its screen shows it. */
export type PersonProfile = {
  id: string;
  name: string;
  bio: string;
  /** The languages they speak, as codes. */
  languages: string[];
  /** Null when they live in a city that is not supported yet. */
  homeCity: CitySlug | null;
  avatarPath: string | null;
  hobbies: HobbyChoices;
  /** The signed-in person blocked them. */
  blocked: boolean;
};

/** What loadPerson() gives when the account no longer exists. */
export const MISSING_PERSON = 'missingPerson';

/** Something that went wrong while talking to the database. */
export type PeopleError = { message: string; code?: string };

function toError(error: unknown): PeopleError {
  return { message: error instanceof Error ? error.message : String(error) };
}

/**
 * Someone's profile with their hobbies, and whether the signed-in person blocked them. Profiles
 * stay visible across a block, so MISSING_PERSON means the account no longer exists; null means
 * it could not be loaded.
 */
export async function loadPerson(userId: string, id: string): Promise<PersonProfile | typeof MISSING_PERSON | null> {
  try {
    const [profile, interests, block] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, display_name, bio, languages, home_city, avatar_path')
        .eq('id', id)
        .maybeSingle(),
      supabase.from('user_interests').select('category, skill_level').eq('user_id', id),
      supabase.from('blocks').select('blocked_id').eq('blocker_id', userId).eq('blocked_id', id).maybeSingle(),
    ]);
    if (profile.error || interests.error || block.error) return null;
    const person = profile.data;
    if (!person) return MISSING_PERSON;
    return {
      id: person.id,
      name: person.display_name,
      bio: person.bio,
      languages: person.languages,
      homeCity: CITIES.find((city) => city.slug === person.home_city)?.slug ?? null,
      avatarPath: person.avatar_path,
      hobbies: fromInterestRows(interests.data),
      blocked: block.data !== null,
    };
  } catch {
    return null;
  }
}

// Blocks and unblocks since the app started, for each person, so screens left open behind a
// profile, like a chat, follow them without loading again.
let blockChanges: ReadonlyMap<string, boolean> = new Map();
let blockVersion = 0;
const blockListeners = new Set<() => void>();

const blockKey = (userId: string, id: string) => `${userId}|${id}`;

function rememberBlock(userId: string, id: string, blocked: boolean) {
  blockChanges = new Map(blockChanges).set(blockKey(userId, id), blocked);
  blockVersion += 1;
  blockListeners.forEach((listener) => listener());
}

function subscribeToBlocks(listener: () => void) {
  blockListeners.add(listener);
  return () => {
    blockListeners.delete(listener);
  };
}

const readBlocks = () => blockChanges;
const readBlockVersion = () => blockVersion;

/**
 * Tells whether the person blocked (true) or unblocked (false) someone since the app started,
 * or undefined when nothing changed, so what was loaded still holds.
 */
export function useBlockChanges(userId: string): (id: string) => boolean | undefined {
  const current = useSyncExternalStore(subscribeToBlocks, readBlocks, readBlocks);
  return (id) => current.get(blockKey(userId, id));
}

/** Counts the blocks and unblocks since the app started, for a screen that loads again after one. */
export function useBlockVersion(): number {
  return useSyncExternalStore(subscribeToBlocks, readBlockVersion, readBlockVersion);
}

/**
 * Blocks someone. The database then cancels the requests between the two for upcoming meetups.
 * Returns what went wrong, or null when it worked.
 */
export async function blockPerson(userId: string, id: string): Promise<PeopleError | null> {
  try {
    const { error } = await supabase.from('blocks').insert({ blocked_id: id });
    // 23505: the person is blocked already, say from another device.
    if (error && error.code !== '23505') return error;
    rememberBlock(userId, id, true);
    return null;
  } catch (error) {
    return toError(error);
  }
}

/** Unblocks someone; nothing the block cancelled comes back. Returns what went wrong, or null when it worked. */
export async function unblockPerson(userId: string, id: string): Promise<PeopleError | null> {
  try {
    const { error } = await supabase.from('blocks').delete().eq('blocked_id', id);
    if (error) return error;
    rememberBlock(userId, id, false);
    return null;
  } catch (error) {
    return toError(error);
  }
}

/** Someone the signed-in person blocked, as the Blocked list shows them. */
export type BlockedPerson = {
  userId: string;
  name: string;
  avatarPath: string | null;
};

/** The people the signed-in person blocked, the latest first. Null when they could not be loaded. */
export async function loadBlockedPeople(userId: string): Promise<BlockedPerson[] | null> {
  try {
    const { data, error } = await supabase
      .from('blocks')
      .select('blocked_id, created_at, profile:profiles!blocks_blocked_id_fkey(display_name, avatar_path)')
      .eq('blocker_id', userId)
      .order('created_at', { ascending: false });
    if (error) return null;
    return data.flatMap((row) =>
      row.profile
        ? [{ userId: row.blocked_id, name: row.profile.display_name, avatarPath: row.profile.avatar_path }]
        : [],
    );
  } catch {
    return null;
  }
}

/**
 * Whether someone the signed-in person blocked is invited to a meetup, for the warning before
 * asking to join. It never says who. A failure counts as no, so the request can still be sent.
 */
export async function isBlockedInGroup(listingId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('blocked_in_group', { p_listing_id: listingId });
    return !error && data === true;
  } catch {
    return false;
  }
}

/**
 * Whether the two have requests waiting or accepted for each other's upcoming meetups, which a
 * block would cancel. A failure counts as no.
 */
export async function hasRequestsWith(id: string): Promise<boolean> {
  try {
    const { data, error } = await supabase.rpc('requests_with', { p_other: id });
    return !error && data === true;
  } catch {
    return false;
  }
}
