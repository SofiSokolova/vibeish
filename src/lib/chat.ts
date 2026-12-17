import { CATEGORIES, type CategorySlug } from '@/constants/categories';
import { CITIES, type CitySlug } from '@/constants/cities';
import type { Database } from '@/lib/database.types';
import { ListingStatus } from '@/lib/meetups';
import { supabase } from '@/lib/supabase';

type MessageRow = Database['public']['Tables']['messages']['Row'];
type MemberRow = Database['public']['Tables']['chat_members']['Row'];

/** The most recent messages a chat loads when it opens. */
const MESSAGE_LIMIT = 200;

const MESSAGE_COLUMNS = 'id, sender_id, body, created_at, hidden_at, hidden_reason';

/** Who someone is in a chat (`chat_members.role`). */
export const ChatRole = {
  Author: 'author',
  Member: 'member',
} as const;
export type ChatRole = (typeof ChatRole)[keyof typeof ChatRole];

/** Where a message of the person's own stands, shown by the ticks in its bubble. */
export const MessageStatus = {
  Sending: 'sending',
  Delivered: 'delivered',
  Read: 'read',
} as const;
export type MessageStatus = (typeof MessageStatus)[keyof typeof MessageStatus];

/** A message in a meetup's chat. */
export type ChatMessage = {
  id: string;
  /** Null when the sender deleted the account: the message stays for the others. */
  senderId: string | null;
  body: string;
  /** As the database wrote it; compare with `timeOf()`. */
  createdAt: string;
  /** Moderation hid it: only its sender still sees it, with the reason. */
  hidden: boolean;
  hiddenReason: string | null;
};

/** Someone in a meetup's chat. */
export type ChatMember = {
  userId: string;
  name: string;
  avatarPath: string | null;
  /** The meetup's organizer. */
  author: boolean;
  /** Up to which message time they have read the chat, or null before they opened it. */
  lastReadAt: string | null;
};

/** A meetup's chat as its screen shows it. */
export type ChatData = {
  chatId: string;
  /** When the chat opened, which is when the organizer invited the first person. */
  createdAt: string;
  listing: {
    id: string;
    category: CategorySlug | null;
    title: string;
    startsAt: Date;
    timeTbd: boolean;
    placeName: string;
    city: CitySlug | null;
    cancelled: boolean;
    /**
     * From then on the chat can only be read: three days after the end of the meetup's day,
     * or of the day it was cancelled.
     */
    chatClosesAt: Date;
    /** When the meetup is deleted together with its chat, a month after the chat closes. */
    expiresAt: Date;
  };
  /** The organizer first, then everyone else in the order they joined. */
  members: ChatMember[];
  /** Oldest first. */
  messages: ChatMessage[];
  /** Names of people who left the chat but whose messages stay in it. */
  formerNames: Map<string, string>;
  /** The people the signed-in person blocked, whose messages the chat collapses. */
  blockedIds: ReadonlySet<string>;
};

/** What loadChat() gives when the meetup has no chat the person is in, such as before anyone was invited. */
export const NO_CHAT = 'noChat';
/** The meetup itself is gone or hidden, such as after a push about a deleted meetup. */
export const NO_MEETUP = 'noMeetup';

/** A time from the database in milliseconds; JavaScript dates keep only three digits of the fraction. */
export function timeOf(value: string): number {
  return Date.parse(value.replace(/(\.\d{3})\d+/, '$1'));
}

function toMessage(row: Pick<MessageRow, 'id' | 'sender_id' | 'body' | 'created_at' | 'hidden_at' | 'hidden_reason'>) {
  return {
    id: row.id,
    senderId: row.sender_id,
    body: row.body,
    createdAt: row.created_at,
    hidden: row.hidden_at !== null,
    hiddenReason: row.hidden_reason,
  };
}

/** The people in a chat with their names, photos and how far they have read. Null when they could not be loaded. */
export async function loadMembers(chatId: string): Promise<ChatMember[] | null> {
  try {
    const { data, error } = await supabase
      .from('chat_members')
      .select('user_id, role, joined_at, last_read_at, profile:profiles!chat_members_user_id_fkey(display_name, avatar_path)')
      .eq('chat_id', chatId)
      .order('joined_at');
    if (error) return null;
    return data
      .map((row) => ({
        userId: row.user_id,
        name: row.profile?.display_name ?? '',
        avatarPath: row.profile?.avatar_path ?? null,
        author: row.role === ChatRole.Author,
        lastReadAt: row.last_read_at,
      }))
      .sort((a, b) => Number(b.author) - Number(a.author));
  } catch {
    return null;
  }
}

/** The people the signed-in person blocked. Null when they could not be loaded. */
export async function loadBlockedIds(): Promise<ReadonlySet<string> | null> {
  try {
    // The access rules give only the person's own blocks.
    const { data, error } = await supabase.from('blocks').select('blocked_id');
    if (error) return null;
    return new Set(data.map((row) => row.blocked_id));
  } catch {
    return null;
  }
}

/**
 * The chat of a meetup with its people, its latest messages and whom the person blocked. NO_CHAT when there is none the
 * person is in, NO_MEETUP when the meetup is not there, null when it could not be loaded.
 */
export async function loadChat(listingId: string): Promise<ChatData | typeof NO_CHAT | typeof NO_MEETUP | null> {
  try {
    const [listing, chat] = await Promise.all([
      supabase
        .from('listings')
        .select('id, category, title, starts_at, time_tbd, place_name, city, status, chat_closes_at, expires_at')
        .eq('id', listingId)
        .maybeSingle(),
      supabase.from('chats').select('id, created_at').eq('listing_id', listingId).maybeSingle(),
    ]);
    if (listing.error || chat.error) return null;
    if (!listing.data) return NO_MEETUP;
    if (!chat.data) return NO_CHAT;
    const meetup = listing.data;

    const [members, recent, blockedIds] = await Promise.all([
      loadMembers(chat.data.id),
      supabase
        .from('messages')
        .select(MESSAGE_COLUMNS)
        .eq('chat_id', chat.data.id)
        .order('created_at', { ascending: false })
        .limit(MESSAGE_LIMIT),
      loadBlockedIds(),
    ]);
    if (!members || recent.error || !blockedIds) return null;
    const messages = recent.data.map(toMessage).reverse();

    // People who left the chat keep their names on what they wrote.
    const memberIds = new Set(members.map((member) => member.userId));
    const formerIds = [...new Set(messages.map((message) => message.senderId))].filter(
      (id): id is string => id !== null && !memberIds.has(id),
    );
    const formerNames = new Map<string, string>();
    if (formerIds.length > 0) {
      const former = await supabase.from('profiles').select('id, display_name').in('id', formerIds);
      for (const profile of former.data ?? []) formerNames.set(profile.id, profile.display_name);
    }

    return {
      chatId: chat.data.id,
      createdAt: chat.data.created_at,
      listing: {
        id: meetup.id,
        category: CATEGORIES.find((item) => item.slug === meetup.category)?.slug ?? null,
        title: meetup.title,
        startsAt: new Date(meetup.starts_at),
        timeTbd: meetup.time_tbd,
        placeName: meetup.place_name,
        city: CITIES.find((item) => item.slug === meetup.city)?.slug ?? null,
        cancelled: meetup.status === ListingStatus.Cancelled,
        chatClosesAt: new Date(meetup.chat_closes_at),
        expiresAt: new Date(meetup.expires_at),
      },
      members,
      messages,
      formerNames,
      blockedIds,
    };
  } catch {
    return null;
  }
}

/** Sends a message. Resolves to the message as saved, or to what went wrong. */
export async function sendMessage(
  chatId: string,
  body: string,
): Promise<{ message: ChatMessage } | { error: { message: string; code?: string } }> {
  try {
    const { data, error } = await supabase
      .from('messages')
      .insert({ chat_id: chatId, body })
      .select(MESSAGE_COLUMNS)
      .single();
    if (error) return { error };
    return { message: toMessage(data) };
  } catch (error) {
    return { error: { message: error instanceof Error ? error.message : String(error) } };
  }
}

/** Marks the chat as read up to the given message time. A failure only leaves the count of unread messages higher. */
export async function markRead(chatId: string, userId: string, upTo: string) {
  try {
    await supabase.from('chat_members').update({ last_read_at: upTo }).eq('chat_id', chatId).eq('user_id', userId);
  } catch {
    // Read marks are best effort.
  }
}

/**
 * Follows a chat live: new messages, and changes to its people, such as someone reading it,
 * joining or leaving. Returns the function that stops it.
 */
export function followChat(
  chatId: string,
  { onMessage, onMembersChange }: { onMessage: (message: ChatMessage) => void; onMembersChange: () => void },
): () => void {
  const channel = supabase
    .channel(`chat:${chatId}`)
    .on<MessageRow>(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_id=eq.${chatId}` },
      (payload) => onMessage(toMessage(payload.new)),
    )
    .on<MemberRow>(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'chat_members', filter: `chat_id=eq.${chatId}` },
      () => onMembersChange(),
    )
    .subscribe();
  return () => {
    void supabase.removeChannel(channel);
  };
}

/**
 * For each meetup whose chat the person is in, how many messages from others wait unread.
 * Null when it could not be loaded.
 */
export async function loadUnreadCounts(): Promise<Map<string, number> | null> {
  try {
    const { data, error } = await supabase.rpc('chat_unread_counts');
    if (error) return null;
    return new Map(data.map((row) => [row.listing_id, row.unread]));
  } catch {
    return null;
  }
}
