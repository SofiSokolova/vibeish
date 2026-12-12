import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Dialog } from '@/components/dialog';
import { FieldError } from '@/components/form-controls';
import { Icon, type IconName } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { isNetworkFailure } from '@/lib/auth-errors';
import {
  blockPerson,
  hasRequestsWith,
  loadBlockedPeople,
  unblockPerson,
  type BlockedPerson,
  type PeopleError,
} from '@/lib/people';

/** Someone a dialog is about. */
export type DialogPerson = { userId: string; name: string; avatarPath: string | null };

type ErrorKey = 'common.errors.network' | 'common.errors.generic';

function errorKey(error: PeopleError): ErrorKey {
  return isNetworkFailure(error) ? 'common.errors.network' : 'common.errors.generic';
}

/** The person's photo or initial with their name, so it is clear who the dialog is about. */
function PersonRow({ person }: { person: DialogPerson }) {
  const theme = useTheme();
  const fx = useEffects();

  return (
    <View style={[styles.person, { borderColor: theme.border, backgroundColor: fx.glass }]}>
      <Avatar path={person.avatarPath} name={person.name} size={40} tint={fx.author} />
      <ThemedText numberOfLines={1} style={styles.name}>
        {person.name}
      </ThemedText>
    </View>
  );
}

function Line({ icon, text }: { icon: IconName; text: string }) {
  const theme = useTheme();

  return (
    <View style={styles.line}>
      <Icon name={icon} color={theme.textSecondary} size={18} />
      <ThemedText themeColor="textSecondary" style={styles.lineText}>
        {text}
      </ThemedText>
    </View>
  );
}

type BlockDialogProps = {
  /** Who would be blocked; null keeps the dialog closed. */
  person: DialogPerson | null;
  onClose: () => void;
  /** Called once the block is saved, instead of onClose. */
  onBlocked: (person: DialogPerson) => void;
};

/**
 * Asks before blocking someone, as a sheet that says what the block does. The line about
 * requests shows only when the two have requests that the block would cancel.
 */
export function BlockDialog({ person, onClose, onBlocked }: BlockDialogProps) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [requests, setRequests] = useState<{ userId: string; any: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const userId = person?.userId ?? null;

  useEffect(() => {
    if (!userId) return;
    let current = true;
    void hasRequestsWith(userId).then((any) => {
      if (current) setRequests({ userId, any });
    });
    return () => {
      current = false;
    };
  }, [userId]);

  function close() {
    setError(null);
    onClose();
  }

  async function block() {
    if (!person || !session) return;
    setSaving(true);
    setError(null);
    const failure = await blockPerson(session.user.id, person.userId);
    setSaving(false);
    if (failure) {
      setError(errorKey(failure));
      return;
    }
    onBlocked(person);
  }

  return (
    <Dialog
      visible={person !== null}
      placement="bottom"
      title={t('block.title')}
      closeLabel={t('common.cancel')}
      onClose={close}
      action={{ label: t('block.confirm'), danger: true, loading: saving, onPress: () => void block() }}>
      {person ? (
        <>
          <PersonRow person={person} />
          <View style={styles.lines}>
            <Line icon={ICONS.hidden} text={t('block.feed')} />
            <Line icon={ICONS.collapsed} text={t('block.messages')} />
            {requests?.userId === person.userId && requests.any ? (
              <Line icon={ICONS.cancelled} text={t('block.requests')} />
            ) : null}
            <Line icon={ICONS.silent} text={t('block.silent', { name: person.name })} />
          </View>
          <FieldError error={error ? t(error) : null} />
        </>
      ) : null}
    </Dialog>
  );
}

type UnblockDialogProps = {
  /** Who would be unblocked; null keeps the dialog closed. */
  person: DialogPerson | null;
  onClose: () => void;
  /** Called once the block is gone, instead of onClose. */
  onUnblocked: (person: DialogPerson) => void;
};

/** Asks before unblocking someone. Nobody is told, and nothing the block cancelled comes back. */
export function UnblockDialog({ person, onClose, onUnblocked }: UnblockDialogProps) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);

  function close() {
    setError(null);
    onClose();
  }

  async function unblock() {
    if (!person || !session) return;
    setSaving(true);
    setError(null);
    const failure = await unblockPerson(session.user.id, person.userId);
    setSaving(false);
    if (failure) {
      setError(errorKey(failure));
      return;
    }
    onUnblocked(person);
  }

  return (
    <Dialog
      visible={person !== null}
      title={t('unblock.title')}
      closeLabel={t('common.cancel')}
      onClose={close}
      action={{ label: t('unblock.confirm'), loading: saving, onPress: () => void unblock() }}>
      {person ? (
        <>
          <PersonRow person={person} />
          <FieldError error={error ? t(error) : null} />
        </>
      ) : null}
    </Dialog>
  );
}

type JoinWarningProps = {
  visible: boolean;
  /** Goes on to the note, as if there were no warning. */
  onContinue: () => void;
  onClose: () => void;
};

/**
 * Warns before asking to join a meetup when someone the person blocked is invited to it, as a
 * sheet. It never says who.
 */
export function JoinWarning({ visible, onContinue, onClose }: JoinWarningProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <Dialog
      visible={visible}
      placement="bottom"
      icon={{ name: ICONS.blocked, color: theme.picked }}
      title={t('joinWarning.title')}
      closeLabel={t('common.cancel')}
      onClose={onClose}
      action={{ label: t('joinWarning.continue'), onPress: onContinue }}>
      <ThemedText themeColor="textSecondary" style={styles.lineText}>
        {t('joinWarning.body')}
      </ThemedText>
    </Dialog>
  );
}

/** One load's answer, so a late answer for an earlier attempt is ignored. */
type LoadedBlocked = { attempt: number; people: BlockedPerson[] };

/**
 * The people the person blocked, in settings, each with a button to unblock them. The
 * confirmation takes the list's place until it is answered. Mount it only while it is open, so
 * it loads the list again every time.
 */
export function BlockedDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [loaded, setLoaded] = useState<LoadedBlocked | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [unblocking, setUnblocking] = useState<DialogPerson | null>(null);

  useEffect(() => {
    if (!userId) return;
    let current = true;
    void loadBlockedPeople(userId).then((people) => {
      if (!current) return;
      if (people) {
        setLoaded({ attempt, people });
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    return () => {
      current = false;
    };
  }, [userId, attempt]);

  const people = loaded?.people ?? null;
  let content;
  if (people && people.length > 0) {
    content = (
      <>
        <View role="list">
          {people.map((person, index) => (
            <View
              key={person.userId}
              role="listitem"
              style={[styles.blockedRow, index > 0 && [styles.divided, { borderTopColor: theme.border }]]}>
              <Avatar path={person.avatarPath} name={person.name} size={40} tint={fx.author} />
              <ThemedText numberOfLines={1} style={[styles.name, styles.blockedName]}>
                {person.name}
              </ThemedText>
              <Pressable
                role="button"
                aria-label={t('blocked.unblockPerson', { name: person.name })}
                onPress={() => setUnblocking(person)}
                style={({ pressed }) => [
                  styles.unblock,
                  { borderColor: theme.border, backgroundColor: fx.glass },
                  pressed && styles.pressed,
                ]}>
                <ThemedText style={styles.unblockText}>{t('blocked.unblock')}</ThemedText>
              </Pressable>
            </View>
          ))}
        </View>
        <ThemedText themeColor="textSecondary" style={styles.hint}>
          {t('blocked.hint')}
        </ThemedText>
      </>
    );
  } else if (people) {
    content = <ThemedText themeColor="textSecondary">{t('blocked.empty')}</ThemedText>;
  } else if (failed) {
    content = <ThemedText themeColor="textSecondary">{t('blocked.loadError')}</ThemedText>;
  } else {
    content = <ActivityIndicator color={theme.textSecondary} />;
  }

  return (
    <>
      <Dialog
        visible={unblocking === null}
        title={t('blocked.title')}
        closeLabel={t('common.done')}
        onClose={onClose}
        action={
          failed && !people
            ? {
                label: t('loadError.retry'),
                onPress: () => {
                  setFailed(false);
                  setAttempt((value) => value + 1);
                },
              }
            : undefined
        }>
        {content}
      </Dialog>
      <UnblockDialog
        person={unblocking}
        onClose={() => setUnblocking(null)}
        onUnblocked={(person) => {
          setLoaded((previous) =>
            previous
              ? { ...previous, people: previous.people.filter((item) => item.userId !== person.userId) }
              : previous,
          );
          setUnblocking(null);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: 10,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
  },
  name: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 700,
  },
  lines: {
    gap: 10,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  lineText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  blockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 60,
  },
  divided: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  blockedName: {
    flex: 1,
    minWidth: 0,
  },
  unblock: {
    justifyContent: 'center',
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  unblockText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: 700,
  },
  hint: {
    fontSize: 13,
    lineHeight: 19,
  },
  pressed: {
    opacity: 0.7,
  },
});
