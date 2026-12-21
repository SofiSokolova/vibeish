import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BackHandler,
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CityPicker, OTHER_CITY, type CityChoice } from '@/components/city-picker';
import { CommunityRules } from '@/components/community-rules';
import { Dialog } from '@/components/dialog';
import { FieldError, HintButton, PickedValues } from '@/components/form-controls';
import { HobbyPicker } from '@/components/hobby-picker';
import { RoundButton } from '@/components/round-button';
import { SpokenLanguagePicker } from '@/components/spoken-language-picker';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { ICONS } from '@/constants/icons';
import { spokenLanguageNames } from '@/constants/languages';
import { Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { useBottomInset } from '@/hooks/use-bottom-inset';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { currentLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { isNetworkFailure } from '@/lib/auth-errors';
import { toInterestRows, type HobbyChoices } from '@/lib/hobbies';
import { supabase } from '@/lib/supabase';

/** The steps of onboarding; their values name them in the locale files (`onboarding.steps.<step>`). */
const Step = {
  Rules: 'rules',
  Profile: 'profile',
  Hobbies: 'hobbies',
  City: 'city',
} as const;
type Step = (typeof Step)[keyof typeof Step];

/** The steps in the order they come. */
const STEPS = Object.values(Step);

/** The three fields of the date of birth. */
const DatePart = {
  Day: 'day',
  Month: 'month',
  Year: 'year',
} as const;
type DatePart = (typeof DatePart)[keyof typeof DatePart];

const ADULT_AGE = 18;
const MAX_AGE = 120;

type ErrorKey =
  | 'onboarding.profile.errors.invalidDate'
  | 'onboarding.profile.errors.underage'
  | 'onboarding.profile.errors.name'
  | 'onboarding.profile.errors.languages'
  | 'onboarding.city.errors.city'
  | 'onboarding.city.errors.otherCity'
  | 'onboarding.emailBanned'
  | 'common.errors.network'
  | 'common.errors.generic';

/**
 * Four steps after the first sign-in, as in the design: the rules, then name, date of birth
 * and languages, then hobbies with their levels (people may skip this one), then the city.
 * The profile and its hobbies are created only at the end, by complete_onboarding().
 */
export default function OnboardingScreen() {
  const { t } = useTranslation();
  const { markProfileComplete, signOut } = useAuth();

  const [step, setStep] = useState<Step>(Step.Rules);
  const [name, setName] = useState('');
  const [day, setDay] = useState('');
  const [month, setMonth] = useState('');
  const [year, setYear] = useState('');
  const [languages, setLanguages] = useState<string[]>(() => [currentLanguage()]);
  const [languagesOpen, setLanguagesOpen] = useState(false);
  const [hobbies, setHobbies] = useState<HobbyChoices>({});
  const [city, setCity] = useState<CityChoice | null>(null);
  const [otherCity, setOtherCity] = useState('');
  const [error, setError] = useState<ErrorKey | null>(null);
  const [saving, setSaving] = useState(false);

  const index = STEPS.indexOf(step);

  function goTo(next: Step) {
    setStep(next);
    setError(null);
  }

  // The Android back button goes to the previous step instead of leaving the app.
  useEffect(() => {
    if (step === Step.Rules) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setStep(STEPS[STEPS.indexOf(step) - 1]);
      setError(null);
      return true;
    });
    return () => subscription.remove();
  }, [step]);

  /** The checked date of birth, or null after showing what is wrong with it. */
  function checkedBirthDate(): string | null {
    const date = toIsoDate(day, month, year);
    const age = date ? ageOn(date, new Date()) : null;
    if (date === null || age === null || age > MAX_AGE) {
      setError('onboarding.profile.errors.invalidDate');
      return null;
    }
    if (age < ADULT_AGE) {
      setError('onboarding.profile.errors.underage');
      return null;
    }
    return date;
  }

  function continueFromProfile() {
    if (!name.trim()) {
      setError('onboarding.profile.errors.name');
      return;
    }
    if (checkedBirthDate() === null) return;
    if (languages.length === 0) {
      setError('onboarding.profile.errors.languages');
      return;
    }
    goTo(Step.Hobbies);
  }

  async function finish() {
    const typedCity = otherCity.trim();
    if (city === null) {
      setError('onboarding.city.errors.city');
      return;
    }
    if (city === OTHER_CITY && !typedCity) {
      setError('onboarding.city.errors.otherCity');
      return;
    }
    const birthDate = toIsoDate(day, month, year);
    if (birthDate === null) {
      goTo(Step.Profile);
      return;
    }

    setSaving(true);
    setError(null);
    const { error: saveError } = await supabase.rpc('complete_onboarding', {
      p_display_name: name.trim(),
      p_birth_date: birthDate,
      p_languages: languages,
      p_home_city: city === OTHER_CITY ? undefined : city,
      p_ui_language: currentLanguage(),
      p_requested_city: city === OTHER_CITY ? typedCity : undefined,
      p_interests: toInterestRows(hobbies),
    });

    // 23505: the profile already exists, so onboarding was finished before (say, on another device).
    if (!saveError || saveError.code === '23505') {
      markProfileComplete();
      return;
    }
    setSaving(false);
    if (saveError.message.includes('must_be_adult')) {
      setStep(Step.Profile);
      setError('onboarding.profile.errors.underage');
    } else if (saveError.message.includes('email_banned')) {
      setError('onboarding.emailBanned');
    } else {
      setError(isNetworkFailure(saveError) ? 'common.errors.network' : 'common.errors.generic');
    }
  }

  const errorText = error ? t(error) : null;
  const nameError = error === 'onboarding.profile.errors.name' ? errorText : null;
  const dateError =
    error === 'onboarding.profile.errors.invalidDate' || error === 'onboarding.profile.errors.underage' ? errorText : null;
  const languagesError = error === 'onboarding.profile.errors.languages' ? errorText : null;
  const otherCityError = error === 'onboarding.city.errors.otherCity' ? errorText : null;
  // Errors that belong to no single field are shown above the main button.
  const formError = nameError || dateError || languagesError || otherCityError ? null : errorText;

  /** Each step's main button, pinned at the bottom. */
  function mainButton() {
    switch (step) {
      case Step.Rules:
        return <Button variant="accent" title={t('onboarding.rules.accept')} onPress={() => goTo(Step.Profile)} />;
      case Step.Profile:
        return <Button variant="accent" title={t('common.continue')} onPress={continueFromProfile} />;
      case Step.Hobbies:
        // With nothing chosen, the same button skips the step.
        return (
          <Button
            variant="accent"
            title={Object.keys(hobbies).length > 0 ? t('common.continue') : t('onboarding.hobbies.skip')}
            onPress={() => goTo(Step.City)}
          />
        );
      case Step.City:
        return (
          <Button variant="accent" title={t('onboarding.city.finish')} loading={saving} onPress={() => void finish()} />
        );
    }
  }

  return (
    <OnboardingLayout
      step={step}
      // On the first step «back» leads out of the account, to the sign-in screen.
      backLabel={index === 0 ? t('onboarding.signOut') : t('common.back')}
      onBack={() => (index === 0 ? void signOut() : goTo(STEPS[index - 1]))}
      backDisabled={saving}
      footer={
        <>
          <FieldError error={formError} />
          {mainButton()}
        </>
      }>
      {step === Step.Rules ? (
        <>
          <ThemedText style={styles.title}>{t('onboarding.rules.title')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('onboarding.rules.intro')}</ThemedText>
          <CommunityRules />
        </>
      ) : null}

      {step === Step.Profile ? (
        <>
          <ThemedText style={styles.title}>{t('onboarding.profile.title')}</ThemedText>
          <TextField
            label={t('onboarding.profile.name')}
            placeholder={t('onboarding.profile.namePlaceholder')}
            error={nameError}
            value={name}
            onChangeText={(value) => {
              setName(value);
              setError(null);
            }}
            maxLength={50}
            autoCapitalize="words"
            autoComplete="given-name"
            textContentType="givenName"
            returnKeyType="next"
          />
          <View style={styles.group}>
            <View style={styles.labelRow}>
              <ThemedText type="smallBold">{t('onboarding.profile.birthDate')}</ThemedText>
              <HintButton label={t('onboarding.profile.birthDateHintLabel')} hint={t('onboarding.profile.birthDateHint')} />
            </View>
            <BirthDateFields
              day={day}
              month={month}
              year={year}
              onChange={(part, value) => {
                setError(null);
                if (part === DatePart.Day) setDay(value);
                else if (part === DatePart.Month) setMonth(value);
                else setYear(value);
              }}
              onSubmit={continueFromProfile}
            />
            <FieldError error={dateError} />
          </View>
          <View style={styles.group}>
            <ThemedText type="smallBold">{t('onboarding.profile.languages')}</ThemedText>
            <PickedValues
              labels={spokenLanguageNames(languages)}
              editLabel={t('editProfile.changeLanguages')}
              chooseLabel={t('editProfile.choose')}
              onEdit={() => setLanguagesOpen(true)}
            />
            <FieldError error={languagesError} />
          </View>
          <Dialog
            visible={languagesOpen}
            title={t('onboarding.profile.languages')}
            closeLabel={t('common.done')}
            onClose={() => setLanguagesOpen(false)}>
            <SpokenLanguagePicker
              value={languages}
              onChange={(value) => {
                setLanguages(value);
                setError(null);
              }}
            />
          </Dialog>
        </>
      ) : null}

      {step === Step.Hobbies ? (
        <>
          <ThemedText style={styles.title}>{t('onboarding.hobbies.title')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('onboarding.hobbies.body')}</ThemedText>
          <HobbyPicker
            value={hobbies}
            onChange={(value) => {
              setHobbies(value);
              setError(null);
            }}
          />
        </>
      ) : null}

      {step === Step.City ? (
        <>
          <ThemedText style={styles.title}>{t('onboarding.city.title')}</ThemedText>
          <ThemedText themeColor="textSecondary">{t('onboarding.city.body')}</ThemedText>
          <CityPicker
            label={t('onboarding.city.title')}
            city={city}
            onChangeCity={(value) => {
              setCity(value);
              setError(null);
            }}
            otherCity={otherCity}
            onChangeOtherCity={(value) => {
              setOtherCity(value);
              setError(null);
            }}
            otherCityError={otherCityError}
            onSubmitOtherCity={() => void finish()}
          />
        </>
      ) : null}
    </OnboardingLayout>
  );
}

/**
 * The frame of every step: a back button and the four steps by name on top, the content
 * scrolling in the middle, and the main button pinned at the bottom.
 */
function OnboardingLayout({
  step,
  backLabel,
  onBack,
  backDisabled,
  footer,
  children,
}: {
  step: Step;
  backLabel: string;
  onBack: () => void;
  backDisabled: boolean;
  footer: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const current = STEPS.indexOf(step);
  const sides = { paddingLeft: insets.left + Spacing.four, paddingRight: insets.right + Spacing.four };

  return (
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.screen, { backgroundColor: theme.background, backgroundImage: fx.screenGlow ?? undefined }]}>
      <View style={[styles.header, sides, { paddingTop: insets.top + Spacing.three }]}>
        <View style={styles.headerRow}>
          <RoundButton icon={ICONS.back} label={backLabel} disabled={backDisabled} onPress={onBack} />
          <View
            role="list"
            aria-label={t('onboarding.progress', { step: current + 1, total: STEPS.length })}
            style={styles.progress}>
            {STEPS.map((name, index) => (
              <View key={name} role="listitem" aria-current={index === current ? 'step' : undefined} style={styles.progressItem}>
                <View
                  style={[
                    styles.bar,
                    index <= current
                      ? { backgroundImage: fx.create.background, boxShadow: `0 0 8px ${theme.accent}88` }
                      : { backgroundColor: theme.border },
                  ]}
                />
                <ThemedText
                  numberOfLines={1}
                  style={[
                    styles.stepName,
                    index === current
                      ? { color: theme.text, fontWeight: 800 }
                      : { color: theme.textSecondary, fontWeight: 600 },
                  ]}>
                  {t(`onboarding.steps.${name}`)}
                </ThemedText>
              </View>
            ))}
          </View>
        </View>
      </View>

      <ScrollView
        // A new key per step starts each step scrolled to the top.
        key={step}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, sides]}>
        <View style={styles.column}>{children}</View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          sides,
          { paddingBottom: bottomInset + Spacing.three, borderTopColor: theme.border },
        ]}>
        <View style={[styles.column, styles.footerContent]}>{footer}</View>
      </View>
    </KeyboardAvoidingView>
  );
}

/** Day, month and year as three number fields, which work the same on phones and on the web. */
function BirthDateFields({
  day,
  month,
  year,
  onChange,
  onSubmit,
}: {
  day: string;
  month: string;
  year: string;
  onChange: (part: DatePart, value: string) => void;
  onSubmit: () => void;
}) {
  const { t } = useTranslation();
  const monthRef = useRef<TextInputInstance>(null);
  const yearRef = useRef<TextInputInstance>(null);

  return (
    <View style={styles.dateRow}>
      <NumberBox
        value={day}
        placeholder={t('onboarding.profile.day')}
        maxLength={2}
        style={styles.shortBox}
        onChangeText={(value) => {
          onChange(DatePart.Day, value);
          if (value.length === 2) monthRef.current?.focus();
        }}
        returnKeyType="next"
        onSubmitEditing={() => monthRef.current?.focus()}
      />
      <NumberBox
        ref={monthRef}
        value={month}
        placeholder={t('onboarding.profile.month')}
        maxLength={2}
        style={styles.shortBox}
        onChangeText={(value) => {
          onChange(DatePart.Month, value);
          if (value.length === 2) yearRef.current?.focus();
        }}
        returnKeyType="next"
        onSubmitEditing={() => yearRef.current?.focus()}
      />
      <NumberBox
        ref={yearRef}
        value={year}
        placeholder={t('onboarding.profile.year')}
        maxLength={4}
        style={styles.longBox}
        onChangeText={(value) => onChange(DatePart.Year, value)}
        returnKeyType="done"
        onSubmitEditing={onSubmit}
      />
    </View>
  );
}

/** A digits-only input, labelled by its placeholder for screen readers. */
function NumberBox({
  onChangeText,
  placeholder,
  style,
  ...props
}: TextInputProps & { ref?: Ref<TextInputInstance>; onChangeText: (value: string) => void }) {
  const theme = useTheme();

  return (
    <TextInput
      accessibilityLabel={placeholder}
      placeholder={placeholder}
      placeholderTextColor={theme.textSecondary}
      inputMode="numeric"
      keyboardType="number-pad"
      onChangeText={(value) => onChangeText(value.replace(/\D/g, ''))}
      style={[styles.box, { color: theme.text, backgroundColor: theme.backgroundElement }, style]}
      {...props}
    />
  );
}

/** The date as YYYY-MM-DD when day, month and year make a real calendar date, otherwise null. */
function toIsoDate(day: string, month: string, year: string): string | null {
  if (!day || !month || year.length !== 4) return null;
  const [d, m, y] = [Number(day), Number(month), Number(year)];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return date.toISOString().slice(0, 10);
}

/** Full years from a YYYY-MM-DD birth date to `today`. */
function ageOn(birthDate: string, today: Date): number {
  const [y, m, d] = birthDate.split('-').map(Number);
  const month = today.getMonth() + 1;
  const hadBirthday = month > m || (month === m && today.getDate() >= d);
  return today.getFullYear() - y - (hadBirthday ? 0 : 1);
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    paddingBottom: Spacing.two,
  },
  headerRow: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  progress: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
  },
  progressItem: {
    flex: 1,
    gap: 6,
  },
  bar: {
    height: 4,
    borderRadius: 2,
  },
  stepName: {
    fontSize: 11,
    lineHeight: 14,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
  },
  column: {
    width: '100%',
    maxWidth: MaxContentWidth,
    gap: Spacing.three,
  },
  title: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: 800,
  },
  group: {
    gap: Spacing.two,
  },
  // The «?» is as tall as a finger; the row stays as tall as the label.
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: -12,
  },
  dateRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  box: {
    minHeight: 48,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    fontFamily: Fonts.sans,
    fontSize: 16,
    textAlign: 'center',
  },
  shortBox: {
    width: 88,
  },
  longBox: {
    width: 112,
  },
  footer: {
    alignItems: 'center',
    paddingTop: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerContent: {
    gap: Spacing.two,
  },
});
