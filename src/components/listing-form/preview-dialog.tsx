import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Dialog } from '@/components/dialog';
import { FeedCard } from '@/components/feed-card';
import { FieldError } from '@/components/form-controls';
import { ThemedText } from '@/components/themed-text';
import type { FeedItem } from '@/lib/feed';

/** About as tall as a card in the feed on a phone. */
const CARD_HEIGHT = 440;

/** Where publishing stands: not started, on its way, or done. */
export const PublishState = {
  Idle: 'idle',
  Publishing: 'publishing',
  Published: 'published',
} as const;
export type PublishState = (typeof PublishState)[keyof typeof PublishState];

type PreviewDialogProps = {
  visible: boolean;
  /** The meetup as the feed will show it. */
  item: FeedItem | null;
  state: PublishState;
  /** The published meetup is in the feed already rather than waiting for review. */
  live: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
};

/**
 * The step after «Publish»: the meetup's card as others will see it in the feed, with
 * «Confirm» to publish it and «Back» to keep editing. Once published, it says whether the
 * meetup is in the feed already or waits for review.
 */
export function PreviewDialog({ visible, item, state, live, error, onConfirm, onClose }: PreviewDialogProps) {
  const { t } = useTranslation();

  if (state === PublishState.Published) {
    return (
      <Dialog
        visible={visible}
        title={live ? t('create.liveTitle') : t('create.sentTitle')}
        closeLabel={t('create.ok')}
        onClose={onClose}>
        <ThemedText>{live ? t('create.liveBody') : t('create.sentBody')}</ThemedText>
      </Dialog>
    );
  }

  return (
    <Dialog
      visible={visible}
      title={t('create.preview')}
      closeLabel={t('common.back')}
      onClose={onClose}
      action={{ label: t('create.confirm'), onPress: onConfirm, loading: state === PublishState.Publishing }}>
      {item ? (
        <View style={styles.card}>
          <FeedCard item={item} now={new Date()} />
        </View>
      ) : null}
      <FieldError error={error} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  card: {
    height: CARD_HEIGHT,
  },
});
