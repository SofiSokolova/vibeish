import type { IconName } from '@/components/icon';

/** Icons used across the app: SF Symbols on iOS, Material Symbols on Android and web. */
export const ICONS = {
  back: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  notifications: { ios: 'bell', android: 'notifications', web: 'notifications' },
  meetups: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  create: { ios: 'plus', android: 'add', web: 'add' },
  profile: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  // The feed's filters and cards.
  filters: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' },
  chooseMore: { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' },
  /** Folds a section that `chooseMore` opened, such as past meetups. */
  showLess: { ios: 'chevron.up', android: 'keyboard_arrow_up', web: 'keyboard_arrow_up' },
  more: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  time: { ios: 'clock', android: 'schedule', web: 'schedule' },
  place: { ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' },
  people: { ios: 'person.2', android: 'group', web: 'group' },
  price: { ios: 'tag', android: 'sell', web: 'sell' },
  /** A hobby that has no picture of its own yet. */
  hobby: { ios: 'sparkles', android: 'interests', web: 'interests' },
  nah: { ios: 'xmark', android: 'close', web: 'close' },
  vibe: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
  language: { ios: 'globe', android: 'language', web: 'language' },
  // The community rules in onboarding.
  respect: { ios: 'heart', android: 'favorite', web: 'favorite' },
  moderation: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  report: { ios: 'flag', android: 'flag', web: 'flag' },
  // The create form.
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  calendar: { ios: 'calendar', android: 'calendar_today', web: 'calendar_today' },
  previous: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  minus: { ios: 'minus', android: 'remove', web: 'remove' },
  person: { ios: 'person.fill', android: 'person', web: 'person' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  // Headers, the profile and settings.
  close: { ios: 'xmark', android: 'close', web: 'close' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  themeLight: { ios: 'sun.max', android: 'light_mode', web: 'light_mode' },
  themeDark: { ios: 'moon', android: 'dark_mode', web: 'dark_mode' },
  // The feed's side menu.
  menu: { ios: 'line.3.horizontal', android: 'menu', web: 'menu' },
  signOut: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  // The chat.
  chat: { ios: 'bubble.left.and.bubble.right', android: 'forum', web: 'forum' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  send: { ios: 'paperplane.fill', android: 'send', web: 'send' },
  /** Two ticks on a message of your own: delivered, or read once they light up. */
  ticks: { ios: 'checkmark.circle', android: 'done_all', web: 'done_all' },
  // Reports and blocks.
  /** Reports a problem with a meetup. */
  warning: { ios: 'exclamationmark.triangle', android: 'warning', web: 'warning' },
  /** Blocking someone, and a collapsed message from someone the person blocked. */
  blocked: { ios: 'nosign', android: 'block', web: 'block' },
  /** What a block does: meetups leave the feed, messages fold, requests end, nobody is told. */
  hidden: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  collapsed: { ios: 'bubble.left', android: 'chat_bubble_outline', web: 'chat_bubble_outline' },
  cancelled: { ios: 'xmark.circle', android: 'cancel', web: 'cancel' },
  silent: { ios: 'bell.slash', android: 'notifications_off', web: 'notifications_off' },
  // The kinds of notifications in their list.
  invited: { ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' },
  newRequests: { ios: 'person.badge.plus', android: 'person_add', web: 'person_add' },
  meetupCancelled: { ios: 'calendar.badge.exclamationmark', android: 'event_busy', web: 'event_busy' },
  reminder: { ios: 'alarm', android: 'alarm', web: 'alarm' },
  left: { ios: 'person.badge.minus', android: 'person_remove', web: 'person_remove' },
  declined: { ios: 'minus.circle', android: 'do_not_disturb_on', web: 'do_not_disturb_on' },
} satisfies Record<string, IconName>;
