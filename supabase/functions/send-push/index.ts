/**
 * Sends the pushes waiting in the database through Expo's push service, which hands them to
 * Firebase for Android phones. With { "receipts": true } it checks Expo's receipts for pushes
 * sent at least 15 minutes ago instead, and forgets the phones that are gone.
 *
 * The database calls it through pg_net (private.kick_push_sender()) with the project's secret
 * key in the apikey header: at once when pushes are queued, and from Supabase Cron while some
 * wait or receipts are due. verify_jwt is off for it in supabase/config.toml, so the key is
 * checked here. Texts come from the app's own locale files, in the recipient's app language,
 * with English where a text is not translated yet, and times as in the meetup's city.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createInstance, type TFunction } from 'i18next';

import en from '../../../src/i18n/locales/en.json' with { type: 'json' };
import et from '../../../src/i18n/locales/et.json' with { type: 'json' };
import fi from '../../../src/i18n/locales/fi.json' with { type: 'json' };
import lv from '../../../src/i18n/locales/lv.json' with { type: 'json' };
import ru from '../../../src/i18n/locales/ru.json' with { type: 'json' };
import uk from '../../../src/i18n/locales/uk.json' with { type: 'json' };

const EXPO_SEND_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';
/** Expo takes up to 100 messages and up to 1000 receipt ids per request. */
const MESSAGES_PER_REQUEST = 100;
const RECEIPTS_PER_REQUEST = 1000;
/** Pushes taken from the queue at a time, and how many times one call takes more. */
const CLAIM_LIMIT = 500;
const MAX_CLAIMS = 10;

/** What a push tells about: a notification's kind, or a chat message. */
const PushKind = {
  Requests: 'requests',
  Invited: 'invited',
  Declined: 'declined',
  Left: 'left',
  Cancelled: 'cancelled',
  Reminder: 'reminder',
  Message: 'message',
} as const;
type PushKind = (typeof PushKind)[keyof typeof PushKind];

/** The Android channels the app creates (src/lib/push.ts). "Not this time" comes without a sound. */
const Channel = { Meetups: 'meetups', Messages: 'messages', Quiet: 'quiet' } as const;
type Channel = (typeof Channel)[keyof typeof Channel];

/** Each push's title ends with its kind's emoji. */
const EMOJI: Record<PushKind, string> = {
  requests: '🙌',
  invited: '🥳',
  declined: '🍀',
  left: '👋',
  cancelled: '😢',
  reminder: '⏰',
  message: '💬',
};

const LANGUAGES = { en, et, ru, uk, fi, lv } as const;
type Language = keyof typeof LANGUAGES;

/** A push as public.claim_pushes() hands it over. */
type Push = {
  queue_id: number;
  tokens: string[];
  language: string;
  kind: PushKind;
  listing_id: string;
  listing_title: string;
  place_name: string;
  starts_at: string;
  time_tbd: boolean;
  timezone: string;
  chat_closes_at: string;
  request_count: number | null;
  actor_name: string | null;
  in_chat: boolean;
  chat_id: string | null;
  sender_name: string | null;
  message_body: string | null;
  unread_count: number | null;
};

type ExpoMessage = {
  to: string;
  title: string;
  body: string;
  data: { kind: PushKind; listingId: string; inChat: boolean };
  channelId: Channel;
  priority: 'normal' | 'high';
  tag?: string;
  ttl?: number;
};

type ExpoTicket =
  | { status: 'ok'; id: string }
  | { status: 'error'; message: string; details?: { error?: string } };

type ExpoReceipt = { status: 'ok' } | { status: 'error'; message: string; details?: { error?: string } };

const i18n = createInstance();
await i18n.init({
  resources: Object.fromEntries(
    Object.entries(LANGUAGES).map(([language, translation]) => [language, { translation }]),
  ),
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  initAsync: false,
});

function isLanguage(code: string): code is Language {
  return Object.keys(LANGUAGES).includes(code);
}

/** The project's default secret key, the one the database sends. */
function secretKey(): string | null {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    try {
      const key = (JSON.parse(keys) as Record<string, string>).default;
      if (key) return key;
    } catch {
      // Not JSON: the single key below, as the local stack may set it.
    }
  }
  return Deno.env.get('SUPABASE_SECRET_KEY') ?? null;
}

/** Compares two keys in a time that does not depend on where they differ. */
function sameKey(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  return a.length === b.length && a.reduce((difference, byte, index) => difference | (byte ^ b[index]), 0) === 0;
}

function expoHeaders(): HeadersInit {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Accept-Encoding': 'gzip, deflate',
    'Content-Type': 'application/json',
  };
  // Only with Expo's enhanced push security turned on for the project.
  const token = Deno.env.get('EXPO_ACCESS_TOKEN');
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** A time such as 18:30, as in the meetup's city. */
function formatTime(value: string, timeZone: string, language: string): string {
  return new Intl.DateTimeFormat(language, { hour: 'numeric', minute: '2-digit', timeZone }).format(new Date(value));
}

/** The last day a chat takes messages, such as 19 December: it closes at the midnight after it. */
function formatLastDay(closesAt: string, timeZone: string, language: string): string {
  const lastMoment = new Date(new Date(closesAt).getTime() - 1);
  return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', timeZone }).format(lastMoment);
}

/** A push's title, without its emoji, and its text. */
function textOf(push: Push, t: TFunction, language: string): { title: string; body: string } {
  const title = push.listing_title;
  switch (push.kind) {
    case PushKind.Requests:
      return {
        title:
          (push.request_count ?? 1) > 1
            ? t('notifications.requestsNumber', { number: push.request_count })
            : t('notifications.requests'),
        body: title,
      };
    case PushKind.Invited:
      return { title: t('notifications.invited'), body: t('notifications.invitedBody', { title }) };
    case PushKind.Declined:
      return { title: t('notifications.declined'), body: t('notifications.declinedBody', { title }) };
    case PushKind.Left:
      return {
        title: push.actor_name
          ? t('notifications.left', { name: push.actor_name })
          : t('notifications.leftSomeone'),
        body: t('notifications.leftBody', { title }),
      };
    case PushKind.Cancelled:
      // People waiting for an answer have no chat to go back to.
      return {
        title: t('notifications.cancelled'),
        body: push.in_chat
          ? t('notifications.cancelledBody', { title, date: formatLastDay(push.chat_closes_at, push.timezone, language) })
          : title,
      };
    case PushKind.Reminder:
      if (push.time_tbd) {
        return { title: t('notifications.reminderTomorrow'), body: t('notifications.reminderTomorrowBody', { title }) };
      }
      return {
        title: t('notifications.reminder', { time: formatTime(push.starts_at, push.timezone, language) }),
        body: t('notifications.reminderBody', { title, place: push.place_name }),
      };
    case PushKind.Message: {
      const lines = [
        t('notifications.message', {
          name: push.sender_name ?? t('chat.deletedAccount'),
          message: push.message_body ?? '',
        }),
      ];
      // The newest message's push replaces the one before, so it counts the others.
      const more = (push.unread_count ?? 1) - 1;
      if (more === 1) lines.push(t('notifications.oneMoreMessage'));
      if (more > 1) lines.push(t('notifications.moreMessages', { number: more }));
      return { title, body: lines.join('\n') };
    }
    default:
      throw new Error(`Unknown push kind: ${push.kind satisfies never}`);
  }
}

function channelOf(kind: PushKind): Channel {
  if (kind === PushKind.Message) return Channel.Messages;
  if (kind === PushKind.Declined) return Channel.Quiet;
  return Channel.Meetups;
}

/** A chat's pushes, and a meetup's request pushes, replace each other on the phone. */
function tagOf(push: Push): string | undefined {
  if (push.kind === PushKind.Message) return `chat:${push.listing_id}`;
  if (push.kind === PushKind.Requests) return `requests:${push.listing_id}`;
  return undefined;
}

/** One message per phone the person has. */
function messagesOf(push: Push): ExpoMessage[] {
  const language = isLanguage(push.language) ? push.language : 'en';
  const text = textOf(push, i18n.getFixedT(language), language);
  const tag = tagOf(push);
  // A reminder that comes after the meetup has started is no use.
  const ttl =
    push.kind === PushKind.Reminder
      ? Math.max(60, Math.round((new Date(push.starts_at).getTime() - Date.now()) / 1000))
      : undefined;
  return push.tokens.map((token) => ({
    to: token,
    title: `${text.title} ${EMOJI[push.kind]}`,
    body: text.body,
    data: { kind: push.kind, listingId: push.listing_id, inChat: push.in_chat },
    channelId: channelOf(push.kind),
    priority: push.kind === PushKind.Declined ? 'normal' : 'high',
    ...(tag ? { tag } : {}),
    ...(ttl ? { ttl } : {}),
  }));
}

/** Splits the pushes into requests of at most 100 messages, keeping each push's messages together. */
function batchesOf(pushes: Push[]): Push[][] {
  const sizeOf = (batch: Push[]) => batch.reduce((count, push) => count + push.tokens.length, 0);
  return pushes.reduce<Push[][]>((batches, push) => {
    const last = batches.at(-1);
    if (last && sizeOf(last) + push.tokens.length <= MESSAGES_PER_REQUEST) {
      return [...batches.slice(0, -1), [...last, push]];
    }
    return [...batches, [push]];
  }, []);
}

async function postToExpo<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, { method: 'POST', headers: expoHeaders(), body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`Expo answered ${response.status}: ${await response.text()}`);
  return ((await response.json()) as { data: T }).data;
}

/**
 * Sends one batch. Its pushes leave the queue even when Expo refused a message for good;
 * when the request itself fails they stay, and the next call tries them again.
 */
async function sendBatch(db: SupabaseClient, batch: Push[]): Promise<{ sent: number; gone: number }> {
  const withMessages = batch.map((push) => ({ push, messages: messagesOf(push) }));
  const messages = withMessages.flatMap((item) => item.messages);
  const tickets = messages.length > 0 ? await postToExpo<ExpoTicket[]>(EXPO_SEND_URL, messages) : [];

  const sent = tickets.flatMap((ticket, index) =>
    ticket.status === 'ok' ? [{ id: ticket.id, token: messages[index].to }] : [],
  );
  const gone = tickets.flatMap((ticket, index) =>
    ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? [messages[index].to] : [],
  );
  tickets
    .filter((ticket) => ticket.status === 'error' && ticket.details?.error !== 'DeviceNotRegistered')
    .forEach((ticket) => console.error('Expo refused a push:', JSON.stringify(ticket)));

  const { error } = await db.rpc('finish_pushes', {
    p_queue_ids: batch.map((push) => push.queue_id),
    p_tickets: sent,
    p_gone_tokens: gone,
  });
  if (error) throw new Error(`finish_pushes failed: ${error.message}`);
  return { sent: sent.length, gone: gone.length };
}

async function sendWaitingPushes(db: SupabaseClient) {
  const totals = { sent: 0, gone: 0, failed: 0 };
  for (let round = 0; round < MAX_CLAIMS; round += 1) {
    const { data, error } = await db.rpc('claim_pushes', { p_limit: CLAIM_LIMIT });
    if (error) throw new Error(`claim_pushes failed: ${error.message}`);
    const pushes = (data ?? []) as Push[];

    for (const batch of batchesOf(pushes)) {
      try {
        const result = await sendBatch(db, batch);
        totals.sent += result.sent;
        totals.gone += result.gone;
      } catch (batchError) {
        totals.failed += batch.length;
        console.error(batchError instanceof Error ? batchError.message : batchError);
      }
    }
    if (pushes.length < CLAIM_LIMIT) break;
  }
  return totals;
}

/** Reads Expo's receipts for tickets that are due, and deletes the phones that are gone. */
async function checkReceipts(db: SupabaseClient) {
  const { data, error } = await db.rpc('due_push_tickets', { p_limit: RECEIPTS_PER_REQUEST });
  if (error) throw new Error(`due_push_tickets failed: ${error.message}`);
  const tickets = (data ?? []) as { id: string; token: string }[];
  if (tickets.length === 0) return { checked: 0, gone: 0 };

  const receipts = await postToExpo<Record<string, ExpoReceipt>>(EXPO_RECEIPTS_URL, {
    ids: tickets.map((ticket) => ticket.id),
  });
  // Receipts that are not ready yet are missing; their tickets wait for the next check.
  const checked = tickets.filter((ticket) => receipts[ticket.id]);
  const gone = checked.flatMap((ticket) => {
    const receipt = receipts[ticket.id];
    if (receipt.status !== 'error') return [];
    if (receipt.details?.error === 'DeviceNotRegistered') return [ticket.token];
    console.error('Expo could not deliver a push:', JSON.stringify(receipt));
    return [];
  });

  const { error: finishError } = await db.rpc('finish_push_receipts', {
    p_ticket_ids: checked.map((ticket) => ticket.id),
    p_gone_tokens: gone,
  });
  if (finishError) throw new Error(`finish_push_receipts failed: ${finishError.message}`);
  return { checked: checked.length, gone: gone.length };
}

Deno.serve(async (request) => {
  const key = secretKey();
  if (!key || !sameKey(request.headers.get('apikey') ?? '', key)) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }

  const db = createClient(Deno.env.get('SUPABASE_URL') ?? '', key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const body = (await request.json().catch(() => ({}))) as { receipts?: boolean };
  try {
    const result = body.receipts ? await checkReceipts(db) : await sendWaitingPushes(db);
    return Response.json(result);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    return Response.json({ error: 'failed' }, { status: 500 });
  }
});
