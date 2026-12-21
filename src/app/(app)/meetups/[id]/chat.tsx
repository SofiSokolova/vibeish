import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnchoredPopover } from '@/components/anchored-popover';
import { BackButton } from '@/components/back-button';
import { Button } from '@/components/button';
import { CommunityRules } from '@/components/community-rules';
import { Dialog } from '@/components/dialog';
import { FieldError } from '@/components/form-controls';
import { Icon } from '@/components/icon';
import { ReportDialog } from '@/components/report-dialog';
import { RoundButton } from '@/components/round-button';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import type { CategorySlug } from '@/constants/categories';
import { HOBBY_IMAGES } from '@/constants/hobby-images';
import { ICONS } from '@/constants/icons';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useBottomInset } from '@/hooks/use-bottom-inset';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { isNetworkFailure } from '@/lib/auth-errors';
import {
  followChat,
  loadChat,
  loadMembers,
  markRead,
  MessageStatus,
  NO_CHAT,
  NO_MEETUP,
  sendMessage,
  timeOf,
  type ChatData,
  type ChatMessage,
} from '@/lib/chat';
import { formatDay, formatWhen } from '@/lib/feed';
import { useBlockChanges } from '@/lib/people';
import { useOpenChat } from '@/lib/push';

/** The longest message, as the database allows. */
const MESSAGE_MAX_LENGTH = 2000;

/** How far from the newest message the list still counts as scrolled to the end. */
const END_DISTANCE = 40;

/** The longest a timer can wait, about 24 days. */
const MAX_TIMER_MS = 2 ** 31 - 1;

type SendErrorKey = 'common.errors.network' | 'common.errors.generic';

/** One load's answer, so a late answer for another meetup or attempt is ignored. */
type Loaded = { id: string; attempt: number; chat: ChatData | typeof NO_CHAT | typeof NO_MEETUP };

/** A message of the person's own on its way, shown dimmed until it is saved. */
type Pending = { key: string; body: string };

/**
 * A meetup's chat, as in the design: the meetup on top, when and where it is, the bot's
 * greeting and everyone's messages, and the field to write at the bottom. Messages arrive
 * live, and the ticks on your own light up once someone else has read them. Names open
 * profiles, a long press on someone else's message reports it, and messages from people the
 * person blocked stay collapsed until shown.
 */
export default function ChatScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Its pushes stay away while it is open.
  useOpenChat(id ?? '');

  useEffect(() => {
    if (!id) return;
    let current = true;
    void loadChat(id).then((chat) => {
      if (!current) return;
      if (chat) {
        setLoaded({ id, attempt, chat });
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => {
      current = false;
    };
  }, [id, attempt]);

  const data = loaded?.id === id ? loaded.chat : null;
  if (data && data !== NO_CHAT && data !== NO_MEETUP && userId) {
    return <ChatView key={data.chatId} chat={data} userId={userId} />;
  }

  let content: ReactNode;
  if (data === NO_MEETUP) {
    content = <Message text={t('requests.missing')} />;
  } else if (data === NO_CHAT) {
    content = <Message text={t('chat.notYet')} />;
  } else if (failed) {
    content = (
      <Message text={t('chat.loadError')}>
        <Button
          title={t('loadError.retry')}
          variant="secondary"
          onPress={() => {
            setFailed(false);
            setAttempt((value) => value + 1);
          }}
        />
      </Message>
    );
  } else {
    content = <ActivityIndicator color={theme.textSecondary} style={styles.loading} />;
  }

  return (
    <Screen back title={t('chat.title')}>
      {content}
    </Screen>
  );
}

function ChatView({ chat, userId }: { chat: ChatData; userId: string }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const scroll = useRef<ScrollViewInstance>(null);
  // Whether the person is at the newest messages, and how far down the list was scrolled last.
  const atEnd = useRef(true);
  const scrolledTo = useRef(0);
  const [messages, setMessages] = useState(chat.messages);
  const [members, setMembers] = useState(chat.members);
  const [pending, setPending] = useState<Pending[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<SendErrorKey | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  // The message whose menu is open, with its bubble, and the one being reported.
  const [menu, setMenu] = useState<{ message: ChatMessage; anchor: ViewInstance } | null>(null);
  const [reporting, setReporting] = useState<ChatMessage | null>(null);
  // Collapsed messages shown on this visit; they fold again the next time the chat opens.
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set());
  const blockedNow = useBlockChanges(userId);
  const [now] = useState(() => new Date());
  const { chatId, listing } = chat;
  const [closed, setClosed] = useState(() => now >= listing.chatClosesAt);
  const locale = i18n.language;
  const sides = { paddingLeft: insets.left + Spacing.three, paddingRight: insets.right + Spacing.three };

  /** Keeps the newest messages in view when the list or its content changes size; older ones being read stay put. */
  function followEnd() {
    if (!atEnd.current) return;
    scroll.current?.scrollToEnd({ animated: false });
    // Android scrolls before it applies the new sizes that called for it, so the next frame goes the rest of the way.
    requestAnimationFrame(() => scroll.current?.scrollToEnd({ animated: false }));
  }

  // The chat turns into an archive when it closes, also while it is on screen.
  useEffect(() => {
    const left = listing.chatClosesAt.getTime() - Date.now();
    if (closed || left > MAX_TIMER_MS) return undefined;
    const timer = setTimeout(() => setClosed(true), left);
    return () => clearTimeout(timer);
  }, [closed, listing.chatClosesAt]);

  useEffect(
    () =>
      followChat(chatId, {
        onMessage: (message) =>
          setMessages((current) => (current.some((item) => item.id === message.id) ? current : [...current, message])),
        onMembersChange: () => {
          void loadMembers(chatId).then((next) => {
            if (next) setMembers(next);
          });
        },
      }),
    [chatId],
  );

  // Whatever arrives while the chat is open counts as read.
  const newest = messages.at(-1)?.createdAt ?? null;
  const readUpTo = members.find((member) => member.userId === userId)?.lastReadAt ?? null;
  useEffect(() => {
    if (!newest || (readUpTo && timeOf(readUpTo) >= timeOf(newest))) return;
    void markRead(chatId, userId, newest);
  }, [chatId, userId, newest, readUpTo]);

  async function send() {
    const body = draft.trim();
    if (!body) return;
    const key = `pending-${Date.now()}`;
    // The person's own message comes into view, also from older ones.
    atEnd.current = true;
    setPending((current) => [...current, { key, body }]);
    setDraft('');
    setError(null);
    const result = await sendMessage(chatId, body);
    setPending((current) => current.filter((item) => item.key !== key));
    if ('error' in result) {
      // The text comes back to the field, so nothing written is lost.
      setDraft((current) => current || body);
      setError(isNetworkFailure(result.error) ? 'common.errors.network' : 'common.errors.generic');
      return;
    }
    const { message } = result;
    setMessages((current) => (current.some((item) => item.id === message.id) ? current : [...current, message]));
  }

  // Each person keeps one color for their name, in the order they joined. A deleted account
  // has no name left, only a muted label.
  const colorOf = (senderId: string | null) => {
    if (senderId === null) return theme.textSecondary;
    const index = members.findIndex((member) => member.userId === senderId);
    return fx.chat.names[(index < 0 ? members.length : index) % fx.chat.names.length];
  };
  const nameOf = (senderId: string | null) => {
    if (senderId === null) return t('chat.deletedAccount');
    return members.find((member) => member.userId === senderId)?.name ?? chat.formerNames.get(senderId) ?? '';
  };
  // A block or an unblock made since the chat opened, here or on a profile, counts at once.
  const isBlocked = (senderId: string | null) =>
    senderId !== null && (blockedNow(senderId) ?? chat.blockedIds.has(senderId));
  const toggle = (messageId: string) =>
    setRevealed((current) => {
      const next = new Set(current);
      if (!next.delete(messageId)) next.add(messageId);
      return next;
    });
  const openProfile = (senderId: string) => router.push({ pathname: '/people/[id]', params: { id: senderId } });
  const reportedSender = reporting?.senderId ?? null;
  const blockOffer =
    reportedSender && !isBlocked(reportedSender)
      ? {
          userId: reportedSender,
          name: nameOf(reportedSender),
          avatarPath: members.find((member) => member.userId === reportedSender)?.avatarPath ?? null,
        }
      : null;
  const statusOf = (message: ChatMessage) =>
    members.some(
      (member) =>
        member.userId !== userId && member.lastReadAt !== null && timeOf(member.lastReadAt) >= timeOf(message.createdAt),
    )
      ? MessageStatus.Read
      : MessageStatus.Delivered;

  const when = listing.timeTbd
    ? t('feed.dayTimeTbd', { day: formatDay(listing.startsAt, locale) })
    : formatWhen(listing.startsAt, now, locale);
  const place = listing.city ? `${listing.placeName}, ${t(`city.${listing.city}`)}` : listing.placeName;

  // After the meetup's day, or once it is cancelled, the chat says until when people can still
  // write, and an archive says when it will be deleted.
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let notice: string | null = null;
  if (closed) {
    notice = t('chat.archived', { date: formatDate(listing.expiresAt, locale) });
  } else if (listing.cancelled || listing.startsAt < today) {
    // The chat closes at midnight, so the day before it is the last one to write.
    const lastDay = formatDate(new Date(listing.chatClosesAt.getTime() - 1), locale);
    notice = t(listing.cancelled ? 'chat.cancelledNotice' : 'chat.endedNotice', { date: lastDay });
  }

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.screen, { backgroundColor: theme.background, backgroundImage: fx.screenGlow ?? undefined }]}>
      <View style={[styles.header, sides, { paddingTop: insets.top + Spacing.three, borderBottomColor: fx.bar.border }]}>
        <View style={[styles.column, styles.headerRow]}>
          <BackButton />
          <HobbyPicture category={listing.category} />
          <View style={styles.headerText}>
            <ThemedText role="heading" numberOfLines={1} style={styles.title}>
              {listing.title}
            </ThemedText>
            <ThemedText themeColor="textSecondary" style={styles.subtitle}>
              {t('chat.members', { number: members.length })}
            </ThemedText>
          </View>
          <RoundButton
            icon={ICONS.info}
            label={t('meetup.about')}
            onPress={() => router.push({ pathname: '/meetups/[id]', params: { id: listing.id } })}
          />
        </View>
      </View>

      <View style={[styles.stripRow, sides]}>
        <View style={[styles.column, styles.strip, { borderColor: `${theme.picked}44`, backgroundColor: `${theme.picked}0D` }]}>
          <Icon name={ICONS.place} color={theme.picked} size={18} />
          <ThemedText style={styles.stripText}>{`${when} · ${place}`}</ThemedText>
        </View>
      </View>

      <ScrollView
        ref={scroll}
        style={styles.scroll}
        contentContainerStyle={[styles.messages, sides]}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
          const nearEnd = contentOffset.y + layoutMeasurement.height >= contentSize.height - END_DISTANCE;
          // A new message moves the end away too, until the list has followed, so only scrolling up leaves it.
          atEnd.current = nearEnd || (atEnd.current && contentOffset.y >= scrolledTo.current);
          scrolledTo.current = contentOffset.y;
        }}
        // The keyboard and a growing field make the list shorter.
        onLayout={followEnd}
        onContentSizeChange={followEnd}>
        <View role="list" aria-label={t('chat.messages')} style={[styles.column, styles.list]}>
          <View role="listitem" style={[styles.system, { backgroundColor: fx.chat.system }]}>
            <ThemedText themeColor="textSecondary" style={styles.systemText}>
              {t('chat.opened', { bot: t('chat.botName') })}
            </ThemedText>
          </View>
          <BotGreeting time={formatTime(chat.createdAt, now, locale)} onRules={() => setRulesOpen(true)} />
          {messages.map((message) => {
            const mine = message.senderId === userId;
            const { senderId } = message;
            // Messages from someone the person blocked show only their time, shown or not.
            const blocked = !mine && isBlocked(senderId);
            const name = mine || blocked ? null : nameOf(senderId);
            const time = formatTime(message.createdAt, now, locale);
            // A deleted account's name opens nothing.
            const onName = senderId && name ? () => openProfile(senderId) : undefined;
            if (blocked && !revealed.has(message.id)) {
              return <CollapsedMessage key={message.id} time={time} onShow={() => toggle(message.id)} />;
            }
            return (
              <MessageBubble
                key={message.id}
                message={message}
                mine={mine}
                name={name}
                nameColor={colorOf(senderId)}
                time={time}
                status={mine ? statusOf(message) : null}
                onName={onName}
                onMenu={mine ? undefined : (anchor) => setMenu({ message, anchor })}
                onHide={blocked ? () => toggle(message.id) : undefined}
              />
            );
          })}
          {pending.map((item) => (
            <MessageBubble
              key={item.key}
              message={{ id: item.key, senderId: userId, body: item.body, createdAt: '', hidden: false, hiddenReason: null }}
              mine
              name={null}
              nameColor=""
              time=""
              status={MessageStatus.Sending}
            />
          ))}
        </View>
      </ScrollView>

      <View
        style={[
          styles.composer,
          sides,
          { paddingBottom: bottomInset + 12, borderTopColor: fx.bar.border, backgroundColor: theme.background },
        ]}>
        <View style={[styles.column, styles.composerColumn]}>
          {notice ? (
            <ThemedText role="status" themeColor="textSecondary" style={[styles.notice, closed && styles.archived]}>
              {notice}
            </ThemedText>
          ) : null}
          {closed ? null : <FieldError error={error ? t(error) : null} />}
          {closed ? null : (
            <View style={styles.composerRow}>
              <TextInput
                value={draft}
                onChangeText={(value) => {
                  setDraft(value);
                  setError(null);
                }}
                multiline
                // The web's text area starts two lines tall otherwise.
                rows={Platform.OS === 'web' ? 1 : undefined}
                maxLength={MESSAGE_MAX_LENGTH}
                placeholder={t('chat.placeholder')}
                placeholderTextColor={theme.textSecondary}
                accessibilityLabel={t('chat.placeholder')}
                // On the web, Enter sends and Shift+Enter starts a new line.
                onKeyPress={(event) => {
                  if (Platform.OS !== 'web') return;
                  const { key, shiftKey } = event.nativeEvent as { key: string; shiftKey?: boolean };
                  if (key === 'Enter' && !shiftKey) {
                    event.preventDefault();
                    void send();
                  }
                }}
                style={[
                  styles.input,
                  { color: theme.text, backgroundColor: fx.chat.input.background, borderColor: fx.chat.input.border },
                ]}
              />
              <Pressable
                role="button"
                aria-label={t('chat.send')}
                disabled={!draft.trim()}
                onPress={() => void send()}
                style={({ pressed }) => [
                  styles.send,
                  { backgroundImage: fx.create.background, boxShadow: fx.chat.sendGlow },
                  !draft.trim() && styles.disabled,
                  pressed && styles.pressed,
                ]}>
                <Icon name={ICONS.send} color={fx.create.icon} size={20} />
              </Pressable>
            </View>
          )}
        </View>
      </View>

      <Dialog visible={rulesOpen} title={t('settings.rules')} closeLabel={t('common.done')} onClose={() => setRulesOpen(false)}>
        <CommunityRules />
      </Dialog>

      {menu ? (
        <AnchoredPopover anchor={menu.anchor} onClose={() => setMenu(null)}>
          <View role="menu" aria-label={t('chat.messageMenu')}>
            <Pressable
              role="menuitem"
              onPress={() => {
                setReporting(menu.message);
                setMenu(null);
              }}
              style={({ pressed }) => [styles.menuItem, pressed && styles.pressed]}>
              <Icon name={ICONS.report} color={theme.text} size={18} />
              <ThemedText style={styles.menuText}>{t('chat.reportMessage')}</ThemedText>
            </Pressable>
          </View>
        </AnchoredPopover>
      ) : null}
      <ReportDialog
        target={reporting ? { kind: 'message', messageId: reporting.id } : null}
        blockOffer={blockOffer}
        onClose={() => setReporting(null)}
      />
    </KeyboardAvoidingView>
  );
}

/** A day and month, such as «16 декабря». */
function formatDate(date: Date, locale: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' }).format(date);
}

/** A message's time: just the hour and minute today, with the date before that. */
function formatTime(value: string, now: Date, locale: string): string {
  const date = new Date(timeOf(value));
  const today = date.toDateString() === now.toDateString();
  return new Intl.DateTimeFormat(
    locale,
    today ? { hour: 'numeric', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' },
  ).format(date);
}

function HobbyPicture({ category }: { category: CategorySlug | null }) {
  const fx = useEffects();
  const picture = category ? HOBBY_IMAGES[category] : undefined;
  if (picture) return <Image source={picture} style={styles.picture} contentFit="contain" />;
  return (
    <View aria-hidden style={[styles.picture, styles.pictureFallback, { backgroundColor: `${fx.card.icon}14` }]}>
      <Icon name={ICONS.hobby} color={fx.card.icon} size={22} />
    </View>
  );
}

/** The bot's greeting that opens every chat, with the community rules behind its link. */
function BotGreeting({ time, onRules }: { time: string; onRules: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  return (
    <View role="listitem" style={[styles.item, styles.theirs]}>
      <View style={styles.meta}>
        <ThemedText style={[styles.name, { color: theme.brandPink }]}>{t('chat.botName')}</ThemedText>
        <View style={[styles.botLabel, { borderColor: `${theme.brandPink}66` }]}>
          <ThemedText style={[styles.botLabelText, { color: theme.brandPink }]}>{t('chat.botLabel')}</ThemedText>
        </View>
        <ThemedText style={[styles.time, { color: fx.chat.time }]}>{time}</ThemedText>
      </View>
      <View style={[styles.bubble, styles.theirsBubble, { backgroundColor: fx.chat.bot.background, borderColor: fx.chat.bot.border }]}>
        <ThemedText style={styles.body}>
          {`${t('chat.botHello')} `}
          <ThemedText role="link" onPress={onRules} style={[styles.body, styles.link, { color: theme.picked }]}>
            {t('chat.rules')}
          </ThemedText>
        </ThemedText>
      </View>
    </View>
  );
}

/** The name and time over a message; the name opens the sender's profile. */
function MessageMeta({
  name,
  nameColor,
  time,
  onName,
}: {
  name: string | null;
  nameColor: string;
  time: string;
  onName?: () => void;
}) {
  const { t } = useTranslation();
  const fx = useEffects();
  let nameText: ReactNode = null;
  if (name && onName) {
    nameText = (
      <ThemedText role="link" aria-label={t('person.open', { name })} onPress={onName} style={[styles.name, { color: nameColor }]}>
        {name}
      </ThemedText>
    );
  } else if (name) {
    nameText = <ThemedText style={[styles.name, { color: nameColor }]}>{name}</ThemedText>;
  }

  return (
    <View style={styles.meta}>
      {nameText}
      {time ? <ThemedText style={[styles.time, { color: fx.chat.time }]}>{time}</ThemedText> : null}
    </View>
  );
}

type MessageBubbleProps = {
  message: ChatMessage;
  mine: boolean;
  /** Shown over the bubbles of others. */
  name: string | null;
  nameColor: string;
  time: string;
  /** The ticks on your own messages. */
  status: MessageStatus | null;
  /** Opens the sender's profile from their name. */
  onName?: () => void;
  /** A long press opens the message's menu next to the bubble. */
  onMenu?: (bubble: ViewInstance) => void;
  /** Folds a shown message from someone the person blocked back into its placeholder. */
  onHide?: () => void;
};

function MessageBubble({ message, mine, name, nameColor, time, status, onName, onMenu, onHide }: MessageBubbleProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const bubble = useRef<ViewInstance>(null);
  const statusLabels = {
    [MessageStatus.Sending]: t('chat.sending'),
    [MessageStatus.Delivered]: t('chat.delivered'),
    [MessageStatus.Read]: t('chat.read'),
  };

  function openMenu() {
    if (bubble.current) onMenu?.(bubble.current);
  }

  if (onHide) {
    // A message from someone the person blocked, shown for now.
    return (
      <View role="listitem" style={[styles.item, styles.theirs]}>
        <MessageMeta name={name} nameColor={nameColor} time={time} onName={onName} />
        <Pressable
          ref={bubble}
          onLongPress={onMenu ? openMenu : undefined}
          style={[styles.collapsed, styles.theirsBubble, { borderColor: fx.chat.other.border }]}>
          <ThemedText themeColor="textSecondary" style={styles.body}>
            {message.body}
          </ThemedText>
          <BlockedLabel />
          <ThemedText
            role="button"
            aria-label={t('chat.hideBlocked')}
            onPress={onHide}
            style={[styles.toggle, { color: theme.picked }]}>
            {t('chat.hide')}
          </ThemedText>
        </Pressable>
      </View>
    );
  }

  return (
    <View role="listitem" style={[styles.item, mine ? styles.mine : styles.theirs, status === MessageStatus.Sending && styles.sending]}>
      <MessageMeta name={name} nameColor={nameColor} time={time} onName={onName} />
      <Pressable
        ref={bubble}
        onLongPress={onMenu ? openMenu : undefined}
        style={[
          styles.bubble,
          mine
            ? [styles.mineBubble, { backgroundImage: fx.chat.mine }]
            : [styles.theirsBubble, { backgroundColor: fx.chat.other.background, borderColor: fx.chat.other.border }],
        ]}>
        <ThemedText style={[styles.body, styles.bodyText, mine && { color: fx.chat.mineText }]}>{message.body}</ThemedText>
        {status && status !== MessageStatus.Sending ? (
          <View role="img" aria-label={statusLabels[status]} style={styles.ticks}>
            <Icon
              name={ICONS.ticks}
              color={status === MessageStatus.Read ? fx.chat.read : fx.chat.delivered}
              size={16}
            />
          </View>
        ) : null}
      </Pressable>
      {message.hidden ? (
        <ThemedText themeColor="danger" style={styles.hiddenNote}>
          {message.hiddenReason ? t('chat.hiddenWithReason', { reason: message.hiddenReason }) : t('chat.hidden')}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** The line that marks a message from someone the person blocked. */
function BlockedLabel() {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View style={styles.blockedLabel}>
      <Icon name={ICONS.blocked} color={theme.textSecondary} size={14} />
      <ThemedText themeColor="textSecondary" style={styles.blockedText}>
        {t('chat.blockedMessage')}
      </ThemedText>
    </View>
  );
}

/** A message from someone the person blocked, folded into a placeholder until it is shown. */
function CollapsedMessage({ time, onShow }: { time: string; onShow: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();

  return (
    <View role="listitem" style={[styles.item, styles.theirs]}>
      <MessageMeta name={null} nameColor="" time={time} />
      <Pressable
        role="button"
        aria-label={t('chat.showBlocked')}
        onPress={onShow}
        style={({ pressed }) => [
          styles.collapsed,
          styles.theirsBubble,
          { borderColor: fx.chat.other.border },
          pressed && styles.pressed,
        ]}>
        <View aria-hidden style={[styles.bar, { backgroundColor: theme.border }]} />
        <View aria-hidden style={[styles.bar, styles.shortBar, { backgroundColor: theme.border }]} />
        <BlockedLabel />
        <ThemedText style={[styles.toggle, { color: theme.picked }]}>{t('chat.show')}</ThemedText>
      </Pressable>
    </View>
  );
}

function Message({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <View style={styles.message}>
      <ThemedText themeColor="textSecondary" style={styles.center}>
        {text}
      </ThemedText>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  column: {
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: {
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  picture: {
    width: 40,
    height: 40,
  },
  pictureFallback: {
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: 800,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  stripRow: {
    paddingTop: 10,
  },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  stripText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  scroll: {
    flex: 1,
  },
  messages: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    paddingVertical: 14,
  },
  list: {
    gap: Spacing.two,
  },
  system: {
    alignSelf: 'center',
    maxWidth: 320,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 999,
  },
  systemText: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  item: {
    maxWidth: 300,
    gap: 3,
  },
  mine: {
    alignSelf: 'flex-end',
  },
  theirs: {
    alignSelf: 'flex-start',
  },
  sending: {
    opacity: 0.6,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: 10,
  },
  name: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: 800,
  },
  time: {
    marginLeft: 'auto',
    fontSize: 11,
    lineHeight: 14,
  },
  botLabel: {
    paddingHorizontal: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  botLabelText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: 800,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  bubble: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
    columnGap: Spacing.two,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  mineBubble: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 6,
  },
  theirsBubble: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 18,
  },
  body: {
    fontSize: 15,
    lineHeight: 21,
  },
  bodyText: {
    flexShrink: 1,
  },
  link: {
    fontWeight: 700,
    textDecorationLine: 'underline',
  },
  ticks: {
    marginRight: -4,
    marginBottom: 1,
  },
  // A message from someone the person blocked: a dashed outline instead of the bubble.
  collapsed: {
    width: 230,
    maxWidth: '100%',
    gap: Spacing.two,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  bar: {
    height: 9,
    borderRadius: 5,
  },
  shortBar: {
    width: '62%',
  },
  blockedLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  blockedText: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  toggle: {
    alignSelf: 'flex-start',
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 700,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
  },
  menuText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 700,
  },
  hiddenNote: {
    paddingHorizontal: 10,
    fontSize: 12,
    lineHeight: 16,
  },
  composer: {
    paddingTop: 10,
    borderTopWidth: 1,
  },
  composerColumn: {
    gap: Spacing.one,
  },
  notice: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  // Without the field under it, the archive's line takes the field's place.
  archived: {
    paddingVertical: 6,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 140,
    paddingVertical: 13,
    paddingHorizontal: Spacing.three,
    borderRadius: 24,
    borderWidth: 1,
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 20,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.5,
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
