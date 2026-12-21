import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { Chip } from '@/components/chip';
import { Dialog } from '@/components/dialog';
import { FieldError } from '@/components/form-controls';
import { Icon } from '@/components/icon';
import { LocationBlock } from '@/components/location-block';
import { ThemedText } from '@/components/themed-text';
import { CITIES, type CitySlug } from '@/constants/cities';
import { ICONS } from '@/constants/icons';
import { Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { ListingPlace } from '@/lib/listing-form';
import { MIN_QUERY_LENGTH, searchPlaces } from '@/lib/places';

/** The search waits for this pause in typing, so it is not asked about every letter. */
const SEARCH_DELAY = 350;

/** The answer to one search: for which city and text, and what it found. */
type SearchResult = { key: string; places: ListingPlace[]; failed: boolean };

type PlaceFieldProps = {
  value: ListingPlace | null;
  /** The city the search starts in when no place is picked yet. */
  defaultCity: CitySlug;
  onChange: (place: ListingPlace) => void;
  error?: string | null;
};

/**
 * Where the meetup is: the «location block» with the address on the left and a small map on
 * the right. The address is the button that opens the search; before a place is picked it
 * says «Choose» and the map shows a question mark.
 */
export function PlaceField({ value, defaultCity, onChange, error }: PlaceFieldProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const cityName = value ? t(`city.${value.city}`) : '';

  return (
    <View style={styles.field}>
      <ThemedText type="smallBold">{t('create.where')}</ThemedText>
      <LocationBlock
        name={value?.name ?? null}
        details={value ? [value.address, cityName].filter(Boolean).join(', ') : undefined}
        label={value ? t('create.placeLabel', { place: `${value.name}, ${cityName}` }) : t('create.choosePlace')}
        chooseLabel={t('create.choosePlace')}
        error={Boolean(error)}
        onPress={() => setOpen(true)}
      />
      <FieldError error={error} />
      {/* Mounted only while open, so the search starts afresh each time. */}
      {open ? (
        <PlaceDialog
          city={value?.city ?? defaultCity}
          onClose={(place) => {
            setOpen(false);
            if (place) onChange(place);
          }}
        />
      ) : null}
    </View>
  );
}

function PlaceDialog({ city: startCity, onClose }: { city: CitySlug; onClose: (place: ListingPlace | null) => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [city, setCity] = useState(startCity);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<SearchResult | null>(null);
  const body = useRef<ScrollViewInstance>(null);
  const fieldTop = useRef(0);
  const typedEnough = query.trim().length >= MIN_QUERY_LENGTH;
  const key = `${city}|${query.trim()}`;

  useEffect(() => {
    if (!typedEnough) return;
    const request = new AbortController();
    const timer = setTimeout(() => {
      searchPlaces(city, query, request.signal)
        .then((places) => setResult({ key, places, failed: false }))
        .catch(() => {
          if (!request.signal.aborted) setResult({ key, places: [], failed: true });
        });
    }, SEARCH_DELAY);
    // A newer search replaces this one: the pending answer is dropped.
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [city, query, key, typedEnough]);

  // Only the answer for what is typed now counts; until it comes, the search is running.
  const current = typedEnough && result?.key === key ? result : null;
  const searching = typedEnough && current === null;
  const places = current?.places ?? [];

  /** The places show under the field, so over the keyboard the field goes to the top and leaves them the room. */
  function showResults() {
    if (!Keyboard.isVisible()) return;
    // Android scrolls before it applies the new sizes that called for it, hence the next frame.
    requestAnimationFrame(() => body.current?.scrollTo({ y: fieldTop.current, animated: true }));
  }

  return (
    <Dialog
      visible
      title={t('create.where')}
      closeLabel={t('common.cancel')}
      onClose={() => onClose(null)}
      bodyRef={body}
      onBodyResize={showResults}>
      <View role="radiogroup" aria-label={t('create.city')} style={styles.cities}>
        {CITIES.map(({ slug }) => (
          <Chip key={slug} label={t(`city.${slug}`)} selected={city === slug} onPress={() => setCity(slug)} />
        ))}
      </View>
      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder={t('create.searchPlace')}
        accessibilityLabel={t('create.searchPlace')}
        placeholderTextColor={theme.textSecondary}
        autoCorrect={false}
        onLayout={({ nativeEvent }) => {
          fieldTop.current = nativeEvent.layout.y;
        }}
        style={[styles.search, { color: theme.text, backgroundColor: theme.background, borderColor: theme.border }]}
      />
      <SearchResults
        typedEnough={typedEnough}
        searching={searching}
        failed={current?.failed ?? false}
        places={places}
        onPick={onClose}
      />
    </Dialog>
  );
}

type SearchResultsProps = {
  typedEnough: boolean;
  searching: boolean;
  failed: boolean;
  places: ListingPlace[];
  onPick: (place: ListingPlace) => void;
};

/** What shows under the search field: a hint, the search running, an error, nothing found, or the places. */
function SearchResults({ typedEnough, searching, failed, places, onPick }: SearchResultsProps) {
  const { t } = useTranslation();
  const theme = useTheme();

  if (!typedEnough) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        {t('create.searchHint')}
      </ThemedText>
    );
  }
  if (searching) return <ActivityIndicator color={theme.picked} style={styles.searching} />;
  if (failed) {
    return (
      <ThemedText type="small" themeColor="danger" accessibilityLiveRegion="polite">
        {t('create.searchFailed')}
      </ThemedText>
    );
  }
  if (places.length === 0) {
    return (
      <ThemedText type="small" themeColor="textSecondary" accessibilityLiveRegion="polite">
        {t('create.noPlaces')}
      </ThemedText>
    );
  }
  return (
    <>
      <View role="list" style={styles.places}>
        {places.map((place) => (
          <Pressable
            key={`${place.name}|${place.address}`}
            role="button"
            onPress={() => onPick(place)}
            style={({ pressed }) => [styles.place, { borderColor: theme.border }, pressed && styles.pressed]}>
            <Icon name={ICONS.place} color={theme.picked} size={20} />
            <View style={styles.placeText}>
              <ThemedText style={styles.placeName}>{place.name}</ThemedText>
              {place.address ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {place.address}
                </ThemedText>
              ) : null}
            </View>
          </Pressable>
        ))}
      </View>
      {/* OpenStreetMap's data comes with this credit (ODbL). */}
      <ThemedText type="small" themeColor="textSecondary">
        {t('create.osmCredit')}
      </ThemedText>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.two,
  },
  cities: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  search: {
    minHeight: 48,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
    fontFamily: Fonts.sans,
    fontSize: 16,
  },
  searching: {
    alignSelf: 'flex-start',
    minHeight: 44,
  },
  places: {
    gap: Spacing.two,
  },
  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: 56,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
  },
  placeText: {
    flex: 1,
  },
  placeName: {
    fontWeight: 700,
  },
  pressed: {
    opacity: 0.7,
  },
});
