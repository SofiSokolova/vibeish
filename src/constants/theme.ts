/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

// Light is the «day» design and dark the «neon city» night design from the design canvas.
export const Colors = {
  light: {
    text: '#14102B',
    background: '#F6F3FF',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E9E2FF',
    textSecondary: '#4A4466',
    /** Hairlines between areas, like above the feed's bottom bar. */
    border: '#14102B1F',
    /** The main action on a screen, with `onAccent` for its label. */
    accent: '#6A2CFF',
    onAccent: '#FFFFFF',
    danger: '#C4320A',
    /** Cards that float over the screen, like the level choice. */
    popover: '#FFFFFF',
    /** What is picked in a form, such as languages or the date, shown as chips or text. */
    picked: '#00788A',
    // The two coloured copies behind the logo.
    brandPink: '#C8148F',
    brandCyan: '#00B8D4',
    // Skill levels (see src/constants/skill-levels.ts). Dark enough to read on white and on
    // the background; red is left out because it already means an error.
    levelBeginner: '#16753F',
    levelExperienced: '#8F5B00',
    levelPro: '#6E45CC',
  },
  dark: {
    text: '#EFEAFF',
    background: '#07060F',
    backgroundElement: '#15122B',
    backgroundSelected: '#241F45',
    textSecondary: '#A99FD6',
    border: '#EFEAFF26',
    accent: '#FF2BD6',
    onAccent: '#07060F',
    danger: '#FF7A5C',
    popover: '#15122B',
    picked: '#22F3FF',
    brandPink: '#FF2BD6',
    brandCyan: '#22F3FF',
    levelBeginner: '#3DFF9A',
    levelExperienced: '#FFC83D',
    levelPro: '#C77DFF',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * The neon look of the feed: gradients and shadows written as CSS, which React Native reads in
 * `backgroundImage` and `boxShadow` just like the web does. A gradient that stands in for a
 * border goes on an outer view, with the content on an opaque inner one.
 */
export const Effects = {
  light: {
    /** Behind the whole screen; the day design has a plain background and the orb instead. */
    screenGlow: null,
    /**
     * The soft colour cloud at the top left: four colours that fade into each other, each
     * gone well inside its square so that no edge shows.
     */
    orb: [
      'radial-gradient(circle 200px at 59% 34%, #B6FFD9 0%, #B6FFD900 100%)',
      'radial-gradient(circle 200px at 66% 59%, #C9B6FF 0%, #C9B6FF00 100%)',
      'radial-gradient(circle 200px at 34% 41%, #9AD7FF 0%, #9AD7FF00 100%)',
      'radial-gradient(circle 200px at 41% 66%, #FFB3F0 0%, #FFB3F000 100%)',
    ].join(', '),
    gridLine: '#6A2CFF22',
    /** Round buttons and chips that let the background show through. */
    glass: '#FFFFFFB3',
    glassBorder: '#FFFFFF',
    glassShadow: '0 6px 16px #14102B14',
    filterButton: { background: '#14102B', icon: '#FFFFFF' },
    /** A gradient border around an opaque chip. */
    cityChip: {
      gradientBorder: 'linear-gradient(135deg, #FF2BD6, #00B8D4)',
      border: '#00000000',
      background: '#FFFFFF',
      text: '#14102B',
    },
    card: {
      background: '#FFFFFF',
      border: 'linear-gradient(135deg, #FF2BD6, #00B8D4)',
      borderWidth: 1.5,
      shadow: '0 0 34px #FF2BD640, 0 26px 56px #14102B24',
      header: 'linear-gradient(135deg, #F1E6FF, #FFE4F2)',
      /** The icons of the time, place, people and price lines, and their text. */
      icon: '#6A2CFF',
      meta: '#4A4466',
      iconShadow: 'drop-shadow(0 8px 14px #6A2CFF40)',
      /** The card waiting underneath. */
      next: { background: '#FFFFFF80', border: '#FFFFFF', opacity: 1 },
    },
    author: { background: 'linear-gradient(135deg, #C8148F, #6A2CFF)', text: '#FFFFFF', shadow: undefined },
    /** The gradient ring around a profile photo, as on the profile screen. */
    avatarRing: { background: 'linear-gradient(135deg, #C8148F, #00B8D4)', shadow: '0 0 24px #C8148F33' },
    /** Filled skill level dots glow at night. */
    dotGlow: false,
    nah: { background: '#FFFFFFCC', border: '#FFFFFF', shadow: '0 10px 24px #14102B1F', icon: '#14102B', label: '#14102B' },
    vibe: {
      background: 'linear-gradient(135deg, #C8148F, #6A2CFF)',
      border: '#00000000',
      shadow: '0 0 22px #FF2BD640, 0 12px 26px #6A2CFF40',
      icon: '#FFFFFF',
      label: '#6A2CFF',
    },
    sent: { text: '#16753F', background: '#FFFFFFCC', glow: undefined },
    /** The «+» in the feed's bottom bar. */
    create: { background: 'linear-gradient(135deg, #C8148F, #6A2CFF)', icon: '#FFFFFF' },
    bar: { background: '#FFFFFFCC', border: '#14102B14' },
    /** The side menu that slides in over the feed, and the shade over the rest of the screen. */
    menu: { background: '#FFFFFF', border: '#C8148F40', shadow: '10px 0 40px #6A2CFF26', backdrop: '#14102B66' },
    /**
     * The meetups screen: its cards, the pink border of one with new requests, how much a card
     * that is over fades, the glow of the chosen tab, and status pills as text on a tint.
     */
    meetups: {
      card: '#FFFFFF',
      border: '#14102B14',
      highlight: '#C8148F55',
      faded: 0.7,
      note: '#14102B08',
      tabGlow: '0 6px 16px #6A2CFF33',
      /** A secondary button on a card, such as «Not this time». */
      plain: { border: '#14102B26', background: '#14102B08', text: '#4A4466' },
      status: {
        pink: { text: '#C8148F', background: '#C8148F14' },
        cyan: { text: '#00788A', background: '#00B8D41A' },
        green: { text: '#16753F', background: '#16753F14' },
        yellow: { text: '#8F5B00', background: '#FFC83D2E' },
        neutral: { text: '#4A4466', background: '#14102B0F' },
        muted: { text: '#4A4466', background: '#14102B0A' },
      },
    },
    /** The sheet for the note sent with a request to join, and its send button. */
    note: {
      sheet: '#FFFFFF',
      border: '#6A2CFF33',
      shadow: '0 -10px 40px #6A2CFF26',
      backdrop: '#14102B66',
      field: '#6A2CFF0A',
      fieldBorder: '#6A2CFF55',
      send: 'linear-gradient(135deg, #C8148F, #6A2CFF)',
      sendText: '#FFFFFF',
      sendShadow: '0 10px 24px #6A2CFF40',
    },
    /**
     * The chat: bubbles of others, your own and the bot's, the read ticks, and the colors that
     * tell people's names apart.
     */
    chat: {
      other: { background: '#FFFFFF', border: '#14102B14' },
      mine: 'linear-gradient(135deg, #C8148F, #6A2CFF)',
      mineText: '#FFFFFF',
      bot: { background: '#C8148F0A', border: '#C8148F40' },
      system: '#14102B0D',
      time: '#4A4466',
      delivered: '#FFFFFFA6',
      read: '#7DF9FF',
      names: ['#00788A', '#8F5B00', '#6E45CC', '#16753F', '#B5471F', '#2F5FBF'],
      input: { background: '#FFFFFF', border: '#14102B26' },
      sendGlow: '0 6px 16px #6A2CFF40',
    },
    /**
     * Notifications: each kind's color and the tint of its round icon, the items of the list
     * with the border and tint of a new one, the bell's counter, and the shadow of the sheet
     * that asks to allow pushes. Flat colors, without gradients or glows.
     */
    notifications: {
      kinds: {
        invited: { color: '#16753F', tint: '#16753F14' },
        requests: { color: '#C8148F', tint: '#C8148F14' },
        cancelled: { color: '#8F5B00', tint: '#FFC83D2E' },
        reminder: { color: '#6E45CC', tint: '#6E45CC14' },
        left: { color: '#00788A', tint: '#00B8D41A' },
        declined: { color: '#4A4466', tint: '#14102B0F' },
      },
      item: { border: '#14102B14', background: '#FFFFFF' },
      unread: { border: '#C8148F55', background: '#C8148F0A', dot: '#C8148F' },
      sheetShadow: '0 -10px 40px #6A2CFF26',
    },
  },
  dark: {
    screenGlow: 'radial-gradient(ellipse 90% 50% at 50% 0%, #2A0B4A 0%, #07060F 70%)',
    orb: null,
    gridLine: '#22F3FF40',
    glass: '#FFFFFF0D',
    glassBorder: '#EFEAFF40',
    glassShadow: undefined,
    filterButton: { background: '#FF2BD6', icon: '#07060F' },
    /** No gradient at night: a plain border around a see-through chip. */
    cityChip: { gradientBorder: null, border: '#22F3FF88', background: '#22F3FF14', text: '#22F3FF' },
    card: {
      background: '#0D0B1D',
      border: 'linear-gradient(#FF2BD6, #FF2BD6)',
      borderWidth: 1,
      shadow: '0 0 40px #FF2BD688, 0 30px 60px #000000CC',
      header: 'radial-gradient(circle at 16% 50%, #FF7AA233 0%, #FF7AA200 55%), linear-gradient(160deg, #2A0B4A, #120F2A)',
      icon: '#22F3FF',
      meta: '#CFC6EF',
      iconShadow: 'drop-shadow(0 8px 14px #00000099)',
      next: { background: '#0D0B1D', border: '#22F3FF44', opacity: 0.6 },
    },
    author: { background: 'linear-gradient(#22F3FF, #22F3FF)', text: '#07060F', shadow: '0 0 14px #22F3FF88' },
    avatarRing: { background: 'linear-gradient(135deg, #FF2BD6, #22F3FF)', shadow: '0 0 30px #FF2BD655' },
    dotGlow: true,
    nah: { background: '#FFFFFF0D', border: '#EFEAFF66', shadow: undefined, icon: '#EFEAFF', label: '#EFEAFF' },
    vibe: {
      background: 'linear-gradient(#3DFF9A1F, #3DFF9A1F)',
      border: '#3DFF9A',
      shadow: '0 0 24px #3DFF9A88',
      icon: '#3DFF9A',
      label: '#3DFF9A',
    },
    sent: { text: '#3DFF9A', background: '#00000000', glow: '#3DFF9A88' },
    create: { background: 'linear-gradient(135deg, #FF2BD6, #6A2CFF)', icon: '#FFFFFF' },
    bar: { background: '#07060FCC', border: '#22F3FF22' },
    menu: { background: '#0D0B1D', border: '#FF2BD666', shadow: '10px 0 40px #FF2BD633', backdrop: '#000000A6' },
    meetups: {
      card: '#0D0B1D',
      border: '#EFEAFF1F',
      highlight: '#FF2BD655',
      faded: 0.6,
      note: '#FFFFFF08',
      tabGlow: '0 0 16px #FF2BD655',
      plain: { border: '#EFEAFF40', background: '#FFFFFF0D', text: '#CFC6EF' },
      status: {
        pink: { text: '#FF2BD6', background: '#FF2BD626' },
        cyan: { text: '#22F3FF', background: '#22F3FF14' },
        green: { text: '#3DFF9A', background: '#3DFF9A1F' },
        yellow: { text: '#FFC83D', background: '#FFC83D1F' },
        neutral: { text: '#CFC6EF', background: '#EFEAFF1A' },
        muted: { text: '#A99FD6', background: '#EFEAFF14' },
      },
    },
    note: {
      sheet: '#0D0B1D',
      border: '#3DFF9A88',
      shadow: '0 -10px 40px #3DFF9A33',
      backdrop: '#04030ACC',
      field: '#3DFF9A0D',
      fieldBorder: '#3DFF9A',
      send: 'linear-gradient(#3DFF9A, #3DFF9A)',
      sendText: '#07060F',
      sendShadow: '0 0 24px #3DFF9A66',
    },
    chat: {
      other: { background: '#FFFFFF0F', border: '#EFEAFF1F' },
      mine: 'linear-gradient(135deg, #FF2BD6, #6A2CFF)',
      mineText: '#FFFFFF',
      bot: { background: '#FF2BD60F', border: '#FF2BD655' },
      system: '#FFFFFF0D',
      time: '#6F68A0',
      delivered: '#FFFFFF99',
      read: '#22F3FF',
      names: ['#22F3FF', '#FFC83D', '#C77DFF', '#3DFF9A', '#FF8A5C', '#7DB5FF'],
      input: { background: '#FFFFFF0A', border: '#EFEAFF40' },
      sendGlow: '0 0 16px #FF2BD666',
    },
    notifications: {
      kinds: {
        invited: { color: '#3DFF9A', tint: '#3DFF9A1F' },
        requests: { color: '#FF2BD6', tint: '#FF2BD626' },
        cancelled: { color: '#FFC83D', tint: '#FFC83D1F' },
        reminder: { color: '#C77DFF', tint: '#C77DFF1F' },
        left: { color: '#22F3FF', tint: '#22F3FF1F' },
        declined: { color: '#A99FD6', tint: '#A99FD61F' },
      },
      item: { border: '#EFEAFF1A', background: '#FFFFFF06' },
      unread: { border: '#FF2BD655', background: '#FF2BD60D', dot: '#FF2BD6' },
      sheetShadow: '0 -10px 40px #000000AA',
    },
  },
} as const;

/**
 * The app's typeface. The root layout loads its weights 400–800 from @expo-google-fonts/geologica
 * under this one name, so text picks a weight with `fontWeight`.
 */
export const AppFont = 'Geologica';

export const Fonts = Platform.select({
  ios: {
    sans: AppFont,
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: AppFont,
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: AppFont,
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const MaxContentWidth = 800;
