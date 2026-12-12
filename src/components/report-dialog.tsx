import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BlockDialog, type DialogPerson } from '@/components/block-dialog';
import { Button } from '@/components/button';
import { Dialog } from '@/components/dialog';
import { FieldError } from '@/components/form-controls';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import { Spacing } from '@/constants/theme';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { isNetworkFailure } from '@/lib/auth-errors';
import { REPORT_DETAILS_MAX, ReportReason, sendReport, type ReportTarget } from '@/lib/reports';

/** Where the dialog stands: the form, the confirmation after sending, or the block it offers. */
const Step = {
  Form: 'form',
  Sent: 'sent',
  Block: 'block',
} as const;
type Step = (typeof Step)[keyof typeof Step];

type ErrorKey = 'common.errors.network' | 'common.errors.generic';

type ReportDialogProps = {
  /** What is reported; null keeps the dialog closed. */
  target: ReportTarget | null;
  /**
   * Whom the confirmation offers to block: the organizer, the message's author or the person.
   * Null when there is nobody to offer, like a deleted account or someone blocked already.
   */
  blockOffer: DialogPerson | null;
  onClose: () => void;
  /** Called once a block from the confirmation is saved, before the dialog closes. */
  onBlocked?: (person: DialogPerson) => void;
};

/**
 * Reports a meetup, a message or a person: a reason, optional details, then a confirmation that
 * offers to block whoever is behind it. A failed send keeps what was entered.
 */
export function ReportDialog({ target, blockOffer, onClose, onBlocked }: ReportDialogProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const [step, setStep] = useState<Step>(Step.Form);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);

  // Starts afresh the next time it opens.
  function close() {
    setStep(Step.Form);
    setReason(null);
    setDetails('');
    setError(null);
    onClose();
  }

  async function send() {
    if (!target || !reason) return;
    setSending(true);
    setError(null);
    const failure = await sendReport(target, reason, details);
    setSending(false);
    if (failure) {
      setError(isNetworkFailure(failure) ? 'common.errors.network' : 'common.errors.generic');
      return;
    }
    setStep(Step.Sent);
  }

  if (!target) return null;
  const { kind } = target;

  if (step === Step.Block) {
    return (
      <BlockDialog
        person={blockOffer}
        onClose={close}
        onBlocked={(person) => {
          onBlocked?.(person);
          close();
        }}
      />
    );
  }

  if (step === Step.Sent) {
    return (
      <Dialog
        visible
        icon={{ name: ICONS.check, color: theme.levelBeginner }}
        title={t('report.sent.title')}
        closeLabel={t('common.done')}
        onClose={close}>
        <ThemedText themeColor="textSecondary" style={styles.text}>
          {t(`report.sent.${kind}`)}
        </ThemedText>
        {blockOffer ? (
          <Button
            variant="danger"
            icon={ICONS.blocked}
            title={t(`report.block.${kind}`)}
            onPress={() => setStep(Step.Block)}
          />
        ) : null}
      </Dialog>
    );
  }

  return (
    <Dialog
      visible
      title={t(`report.title.${kind}`)}
      closeLabel={t('common.cancel')}
      onClose={close}
      action={{
        label: t('report.send'),
        loading: sending,
        disabled: reason === null,
        onPress: () => void send(),
      }}>
      <View role="radiogroup" aria-label={t('report.reasonsLabel')}>
        {Object.values(ReportReason).map((value, index) => (
          <ReasonRow
            key={value}
            label={t(`report.reasons.${value}`)}
            checked={reason === value}
            first={index === 0}
            onPress={() => setReason(value)}
          />
        ))}
      </View>
      <TextField
        label={t('report.details')}
        placeholder={t('report.detailsPlaceholder')}
        value={details}
        onChangeText={setDetails}
        maxLength={REPORT_DETAILS_MAX}
        multiline
        // The field's own color is the dialog's, so it gets an outline as in the design.
        style={{ borderColor: theme.border, backgroundColor: fx.glass }}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {t('report.anonymous')}
      </ThemedText>
      <FieldError error={error ? t(error) : null} />
    </Dialog>
  );
}

type ReasonRowProps = {
  label: string;
  checked: boolean;
  /** The first row has no line above it. */
  first: boolean;
  onPress: () => void;
};

function ReasonRow({ label, checked, first, onPress }: ReasonRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      role="radio"
      aria-checked={checked}
      aria-label={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.reason,
        !first && { borderTopWidth: 1, borderTopColor: theme.border },
        pressed && styles.pressed,
      ]}>
      <View style={[styles.ring, { borderColor: checked ? theme.accent : theme.textSecondary }]}>
        {checked ? <View style={[styles.dot, { backgroundColor: theme.accent }]} /> : null}
      </View>
      <ThemedText style={[styles.reasonText, checked && styles.reasonChecked]}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: {
    fontSize: 15,
    lineHeight: 22,
  },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 46,
  },
  ring: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  reasonText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: 600,
  },
  reasonChecked: {
    fontWeight: 800,
  },
  pressed: {
    opacity: 0.7,
  },
});
