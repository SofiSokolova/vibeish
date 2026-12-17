import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/button';
import { CostField } from '@/components/listing-form/cost-field';
import { HobbyField } from '@/components/listing-form/hobby-field';
import { LanguagesField } from '@/components/listing-form/languages-field';
import { LevelField } from '@/components/listing-form/level-field';
import { PeopleField } from '@/components/listing-form/people-field';
import { PlaceField } from '@/components/listing-form/place-field';
import { PreviewDialog, PublishState } from '@/components/listing-form/preview-dialog';
import { WhenField } from '@/components/listing-form/when-field';
import { Screen } from '@/components/screen';
import { TextField } from '@/components/text-field';
import { hasSkillLevels, type CategorySlug } from '@/constants/categories';
import { isNetworkFailure } from '@/lib/auth-errors';
import { CostType, type FeedItem } from '@/lib/feed';
import {
  createListingArgs,
  DESCRIPTION_MAX_LENGTH,
  draftProblems,
  draftStartsAt,
  loadListingDefaults,
  newDraft,
  parseEuros,
  rememberListingDefault,
  settleDraft,
  suggestedGroupMax,
  TITLE_MAX_LENGTH,
  DraftProblem,
  type ListingDraft,
} from '@/lib/listing-form';
import { ModerationStatus } from '@/lib/meetups';
import { useMyProfile } from '@/lib/my-profile';
import { supabase } from '@/lib/supabase';

/**
 * A new meetup, in the order of the design: the hobby and who it is for, the title and
 * details, when and where, how many people, the cost and the languages. «Publish» stays at
 * the bottom; it first shows the card as the feed will, and «Confirm» publishes it.
 */
export default function CreateScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { profile } = useMyProfile();
  const [defaults, setDefaults] = useState(loadListingDefaults);
  const [draft, setDraft] = useState<ListingDraft>(() => newDraft(defaults));
  // Once someone sets the group size, a new hobby no longer suggests its own.
  const [peopleTouched, setPeopleTouched] = useState(false);
  // Problems show only after the first try to publish.
  const [checked, setChecked] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [publishState, setPublishState] = useState<PublishState>(PublishState.Idle);
  const [publishError, setPublishError] = useState<string | null>(null);
  // Whether the published meetup went straight into the feed, as it does until there is moderation.
  const [live, setLive] = useState(false);
  // The published meetup, which the meetups screen asks about pushes for.
  const [publishedId, setPublishedId] = useState<string | null>(null);

  // Until someone picks the languages, the profile's own stand in, even if it loads later.
  const form = settleDraft(draft, profile?.languages ?? []);
  const problems = draftProblems(form, new Date());
  const errorFor = (...kinds: DraftProblem[]) => {
    const problem = checked ? kinds.find((kind) => problems.has(kind)) : undefined;
    return problem ? t(`create.errors.${problem}`) : null;
  };
  const update = (patch: Partial<ListingDraft>) => setDraft((current) => ({ ...current, ...patch }));

  function chooseCategory(category: CategorySlug, remember: boolean) {
    rememberListingDefault('category', remember ? category : undefined);
    setDefaults((current) => ({ ...current, category: remember ? category : undefined }));
    setDraft((current) => {
      const groupMax = peopleTouched ? current.groupMax : suggestedGroupMax(category);
      return {
        ...current,
        category,
        skillLevel: hasSkillLevels(category) ? current.skillLevel : null,
        groupMax,
        alreadyGoing: Math.min(current.alreadyGoing, groupMax - 1),
      };
    });
  }

  function chooseLanguages(languages: string[], remember: boolean) {
    rememberListingDefault('languages', remember ? languages : undefined);
    setDefaults((current) => ({ ...current, languages: remember ? languages : undefined }));
    update({ languages });
  }

  function publish() {
    setChecked(true);
    if (problems.size > 0) return;
    setPublishError(null);
    setPreviewOpen(true);
  }

  async function confirm() {
    setPublishState(PublishState.Publishing);
    setPublishError(null);
    const { data: id, error } = await supabase.rpc('create_listing', createListingArgs(form));
    if (error) {
      setPublishState(PublishState.Idle);
      setPublishError(t(isNetworkFailure(error) ? 'common.errors.network' : 'common.errors.generic'));
      return;
    }
    // Without an answer here, the meetup is said to wait for review, which stays true soon enough.
    const { data: created } = await supabase.from('listings').select('moderation_status').eq('id', id).maybeSingle();
    setLive(created?.moderation_status === ModerationStatus.Approved);
    setPublishedId(id);
    setPublishState(PublishState.Published);
  }

  function closePreview() {
    if (publishState === PublishState.Published) {
      // Back to the meetups screen when the form was opened from there, otherwise it opens in its place.
      router.dismissTo({ pathname: '/meetups', params: publishedId ? { published: publishedId } : {} });
      return;
    }
    setPreviewOpen(false);
  }

  function previewItem(): FeedItem | null {
    const startsAt = draftStartsAt(draft);
    if (!draft.category || !startsAt || !draft.place) return null;
    return {
      id: 'preview',
      category: draft.category,
      forLevel: draft.skillLevel,
      title: draft.title.trim(),
      description: draft.description.trim(),
      startsAt,
      timeTbd: draft.time === null,
      city: draft.place.city,
      placeName: draft.place.name,
      groupMax: draft.groupMax,
      spotsLeft: draft.groupMax - draft.alreadyGoing,
      costType: draft.costType,
      costEur: draft.costType === CostType.Free ? null : parseEuros(draft.costText),
      author: {
        // The preview is the person's own card, which nothing links from.
        id: 'me',
        name: profile?.displayName ?? '',
        avatarPath: profile?.avatarPath ?? null,
        level: profile?.hobbies[draft.category] ?? null,
      },
    };
  }

  return (
    <Screen back="close" title={t('create.title')} footer={<Button variant="accent" title={t('create.publish')} onPress={publish} />}>
      <HobbyField
        value={draft.category}
        remembered={defaults.category !== undefined}
        onChange={chooseCategory}
        error={errorFor(DraftProblem.Hobby)}
      />
      {draft.category && hasSkillLevels(draft.category) ? (
        <LevelField value={draft.skillLevel} onChange={(skillLevel) => update({ skillLevel })} />
      ) : null}
      <TextField
        label={t('create.name')}
        value={draft.title}
        onChangeText={(title) => update({ title })}
        maxLength={TITLE_MAX_LENGTH}
        counter={`${draft.title.length}/${TITLE_MAX_LENGTH}`}
        error={errorFor(DraftProblem.Title)}
      />
      <TextField
        label={t('create.details')}
        value={draft.description}
        onChangeText={(description) => update({ description })}
        maxLength={DESCRIPTION_MAX_LENGTH}
        multiline
        placeholder={t('create.detailsPlaceholder')}
      />
      <WhenField
        day={draft.day}
        time={draft.time}
        onChange={({ day, time }) => update({ day, time })}
        error={errorFor(DraftProblem.When, DraftProblem.Past)}
      />
      <PlaceField
        value={draft.place}
        defaultCity={profile?.homeCity ?? 'tallinn'}
        onChange={(place) => update({ place })}
        error={errorFor(DraftProblem.Place)}
      />
      <PeopleField
        alreadyGoing={draft.alreadyGoing}
        groupMax={draft.groupMax}
        onChange={(people) => {
          setPeopleTouched(true);
          update(people);
        }}
      />
      <CostField costType={draft.costType} costText={draft.costText} onChange={update} error={errorFor(DraftProblem.Amount)} />
      <LanguagesField
        value={form.languages}
        own={profile?.languages ?? []}
        remembered={defaults.languages !== undefined}
        onChange={chooseLanguages}
        error={errorFor(DraftProblem.Languages)}
      />
      <PreviewDialog
        visible={previewOpen}
        item={previewOpen ? previewItem() : null}
        state={publishState}
        live={live}
        error={publishError}
        onConfirm={confirm}
        onClose={closePreview}
      />
    </Screen>
  );
}
