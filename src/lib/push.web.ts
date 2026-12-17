// For TypeScript './push' is push.ts, the file this one stands in for; the linter resolves it the
// way Metro does on the web, to this file. Both imports are types only and leave no code behind.
// eslint-disable-next-line import/no-self-import
import type * as Push from './push';

// eslint-disable-next-line import/no-self-import
export type { PushPreview } from './push';

/**
 * The web's stand-in for push.ts, which Metro picks on the web: no pushes come there, so the
 * web never loads expo-notifications, and notifications show only in their list. TypeScript
 * checks the app's code against push.ts; typing this object with it keeps the two files' exports
 * the same.
 */
const WEB: typeof Push = {
  usePushChannels: () => {},
  usePushes: () => {},
  useOpenChat: () => {},
  forgetPushToken: () => Promise.resolve(true),
  usePushAsk: () => ({ preview: null, offer: () => Promise.resolve(), close: () => {} }),
  allowPushes: () => Promise.resolve(),
};

export const { usePushChannels, usePushes, useOpenChat, forgetPushToken, usePushAsk, allowPushes } = WEB;
