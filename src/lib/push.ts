// Provides localStorage on Android and iOS (the browser has its own); the device's flags are kept there.
import 'expo-sqlite/localStorage/install';

import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import i18n from '@/i18n';
import { chatHref, isNotificationKind, NotificationKind, notificationTarget } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';

/**
 * Pushes come to the Android app only. The web shows notifications only in their list and gets
 * push.web.ts instead of this file, so it never loads expo-notifications; iOS comes later.
 */
const ON_ANDROID = Platform.OS === 'android';
/** Expo Go has no remote pushes on Android since SDK 53; a development build has them. */
const REMOTE_PUSHES = ON_ANDROID && !isRunningInExpoGo();

/** Set once the sheet that asks to allow pushes has shown on this device, whatever the answer. */
const ASKED_KEY = 'vibeish.pushAsked';
/** The token this device registered for the signed-in person, so signing out can remove it. */
const TOKEN_KEY = 'vibeish.pushToken';

/**
 * The Android channels the server sends to (`channelId` in send-push). People can tune each
 * in the phone's settings; their names follow the app's language.
 */
const Channel = {
  Meetups: 'meetups',
  Messages: 'messages',
  Quiet: 'quiet',
} as const;
type Channel = (typeof Channel)[keyof typeof Channel];

const CHANNEL_IMPORTANCE: Record<Channel, AndroidImportance> = {
  [Channel.Meetups]: AndroidImportance.HIGH,
  [Channel.Messages]: AndroidImportance.HIGH,
  // «Not this time» comes without a sound or a banner.
  [Channel.Quiet]: AndroidImportance.LOW,
};

/** What a push is about, as send-push writes it in its data for the tap. */
const PushKind = { ...NotificationKind, Message: 'message' } as const;

/** The chat on screen right now: its message pushes don't show while it is open. */
let openChatId: string | null = null;

function isOpenChatPush(data: Record<string, unknown> | undefined): boolean {
  return openChatId !== null && data?.kind === PushKind.Message && data.listingId === openChatId;
}

if (ON_ANDROID) {
  // A push that comes while the app is open shows as a banner too, except one from the open chat.
  Notifications.setNotificationHandler({
    handleNotification: (notification) => {
      const shown = !isOpenChatPush(notification.request.content.data);
      return Promise.resolve({
        shouldShowBanner: shown,
        shouldShowList: shown,
        // On Android a push without its sound also shows no banner.
        shouldPlaySound: shown,
        shouldSetBadge: false,
      });
    },
  });
}

async function setUpChannels() {
  await Promise.all(
    Object.values(Channel).map((channel) =>
      Notifications.setNotificationChannelAsync(channel, {
        name: i18n.t(`notifications.channels.${channel}`),
        importance: CHANNEL_IMPORTANCE[channel],
        lightColor: '#FF2BD6',
      }),
    ),
  );
}

/**
 * Creates the push channels on Android and renames them when the language changes. Android 13
 * and newer show the permission dialog only once a channel exists, so this runs at start.
 */
export function usePushChannels() {
  useEffect(() => {
    if (!ON_ANDROID) return undefined;
    const update = () => {
      setUpChannels().catch((error: unknown) => console.warn('Could not set up the push channels:', error));
    };
    update();
    i18n.on('languageChanged', update);
    return () => {
      i18n.off('languageChanged', update);
    };
  }, []);
}

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** The EAS project's id, which Expo's push tokens belong to; missing until the project is set up. */
function easProjectId(): string | null {
  const fromConfig: unknown = Constants.expoConfig?.extra?.eas?.projectId;
  const projectId = fromConfig ?? Constants.easConfig?.projectId;
  return typeof projectId === 'string' ? projectId : null;
}

/**
 * The person and device token registered in this run of the app. Fetching the device token also
 * hands it to the push token listener, which would register the same token a second time.
 */
let registeredFor: string | null = null;

/**
 * Registers this device for the signed-in person's pushes, while the phone allows them. A token
 * from the push token listener is used as it is: fetching it again there would call the listener
 * again, in an endless loop.
 */
async function registerToken(deviceToken?: Notifications.DevicePushToken): Promise<void> {
  if (!REMOTE_PUSHES) return;
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;
  const projectId = easProjectId();
  if (!projectId) {
    console.warn('Pushes need the EAS project id in app.json (extra.eas.projectId).');
    return;
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return;
  const devicePushToken = deviceToken ?? (await Notifications.getDevicePushTokenAsync());
  const key = `${session.user.id} ${String(devicePushToken.data)}`;
  if (registeredFor === key) return;
  registeredFor = key;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken });
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (error) throw new Error(error.message);
    localStorage.setItem(TOKEN_KEY, token);
  } catch (error) {
    // The next start, or the app coming back to the front, tries again.
    registeredFor = null;
    throw error;
  }
}

function register(deviceToken?: Notifications.DevicePushToken) {
  registerToken(deviceToken).catch((error: unknown) => console.warn('Could not register for pushes:', error));
}

/** Where a tapped push leads, from the data send-push gave it. */
function pushTarget(data: Record<string, unknown> | undefined): Href | null {
  const kind = data?.kind;
  const listingId = data?.listingId;
  if (typeof kind !== 'string' || typeof listingId !== 'string') return null;
  if (kind === PushKind.Message) return chatHref(listingId);
  if (!isNotificationKind(kind)) return null;
  return notificationTarget(kind, listingId, data?.inChat === true);
}

/**
 * The signed-in part of the app: registers the device for pushes at each start while the phone
 * allows them, again when Firebase replaces its token, and opens the screen a tapped push is
 * about, also when the tap started the app.
 */
export function usePushes(userId: string) {
  useEffect(() => {
    // Signing out empties the id for a moment before this part of the app closes.
    if (!REMOTE_PUSHES || !userId) return undefined;
    register();
    const tokens = Notifications.addPushTokenListener((deviceToken) => register(deviceToken));
    // Pushes allowed in the phone's settings meanwhile start once the app is back in front.
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !readStored(TOKEN_KEY)) register();
    });
    return () => {
      tokens.remove();
      appState.remove();
    };
  }, [userId]);

  useEffect(() => {
    if (!ON_ANDROID) return undefined;
    const open = (response: Notifications.NotificationResponse) => {
      // Handled once: the next sign-in on this device starts on the feed.
      Notifications.clearLastNotificationResponse();
      const target = pushTarget(response.notification.request.content.data);
      if (target) router.push(target);
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) open(last);
    const taps = Notifications.addNotificationResponseReceivedListener(open);
    return () => taps.remove();
  }, []);
}

/** Removes a chat's message pushes from the phone's notifications. */
async function dismissChatPushes(listingId: string) {
  try {
    const shown = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(
      shown
        .filter(({ request }) => {
          const { data } = request.content;
          return data?.kind === PushKind.Message && data.listingId === listingId;
        })
        .map(({ request }) => Notifications.dismissNotificationAsync(request.identifier)),
    );
  } catch (error) {
    console.warn('Could not clear the chat from the notifications:', error);
  }
}

/**
 * While a chat is on screen, its pushes don't show, and the ones already in the phone's
 * notifications go away, also when the app comes back to the front on it.
 */
export function useOpenChat(listingId: string) {
  useFocusEffect(
    useCallback(() => {
      if (!ON_ANDROID || !listingId) return undefined;
      openChatId = listingId;
      void dismissChatPushes(listingId);
      const appState = AppState.addEventListener('change', (state) => {
        if (state === 'active') void dismissChatPushes(listingId);
      });
      return () => {
        appState.remove();
        if (openChatId === listingId) openChatId = null;
      };
    }, [listingId]),
  );
}

/**
 * Stops this device's pushes for the signed-in person; called before signing out. False when
 * that failed, e.g. without internet: signing out then waits, so the phone doesn't keep
 * getting the person's pushes.
 */
export async function forgetPushToken(): Promise<boolean> {
  const token = readStored(TOKEN_KEY);
  if (!token) return true;
  const { error } = await supabase.from('push_tokens').delete().eq('token', token);
  if (error) return false;
  localStorage.removeItem(TOKEN_KEY);
  // The next sign-in registers the device again, also for the same person.
  registeredFor = null;
  return true;
}

/** The example push on the sheet that asks to allow pushes (see `src/components/push-ask-sheet.tsx`). */
export type PushPreview = { title: string; text: string };

/** Whether to ask: on Android, once per device, while the phone can still show its dialog. */
async function shouldAsk(): Promise<boolean> {
  if (!ON_ANDROID || readStored(ASKED_KEY)) return false;
  try {
    const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    return !granted && canAskAgain;
  } catch {
    return false;
  }
}

/**
 * The sheet that asks to allow pushes, after the person's first request or first published
 * meetup. `offer` opens it unless this device was asked already or the phone allows pushes, as
 * Android 12 and older do; it never opens again on this device, whatever the answer.
 */
export function usePushAsk() {
  const [preview, setPreview] = useState<PushPreview | null>(null);
  const offer = useCallback(async (next: PushPreview) => {
    if (!(await shouldAsk())) return;
    try {
      localStorage.setItem(ASKED_KEY, '1');
    } catch {
      // Without storage it may ask again after the app restarts.
    }
    setPreview(next);
  }, []);
  const close = useCallback(() => setPreview(null), []);
  return { preview, offer, close };
}

/** Shows Android's own dialog; pushes start once the person allows them. */
export async function allowPushes(): Promise<void> {
  try {
    await setUpChannels();
    const { granted } = await Notifications.requestPermissionsAsync();
    if (granted) await registerToken();
  } catch (error) {
    console.warn('Could not turn on pushes:', error);
  }
}
