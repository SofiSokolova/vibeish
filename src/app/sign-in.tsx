import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { CodeInput } from '@/components/code-input';
import { FeedBackdrop } from '@/components/feed-backdrop';
import { LanguageButton } from '@/components/language-picker';
import { Logo } from '@/components/logo';
import { TextField } from '@/components/text-field';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useBottomInset } from '@/hooks/use-bottom-inset';
import { useEffects, useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { authErrorKey, type AuthErrorKey } from '@/lib/auth-errors';
import { supabase } from '@/lib/supabase';

/** Supabase lets people ask for a new code once a minute. */
const RESEND_DELAY_SECONDS = 60;
/**
 * Digits in the emailed code. It must match the Supabase project setting "Email OTP length"
 * (Authentication → Sign In / Providers → Email) and `otp_length` in supabase/config.toml.
 */
const CODE_LENGTH = 6;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** The column stays narrow on wide screens, like a phone. */
const COLUMN_WIDTH = 440;

type ErrorKey = AuthErrorKey | 'auth.errors.shortCode';

/** The two steps of signing in: the email address, then the code sent to it. */
const SignInStep = {
  Email: 'email',
  Code: 'code',
} as const;
type SignInStep = (typeof SignInStep)[keyof typeof SignInStep];

/** What signing in is waiting for, which shows on the button that started it. */
const SignInWork = {
  Sending: 'sending',
  Verifying: 'verifying',
} as const;
type SignInWork = (typeof SignInWork)[keyof typeof SignInWork];

/**
 * Passwordless sign-in, in the neon design: the wordmark and the language at the top, then what
 * Vibeish is for with the email field, and on the next step the code Supabase sends to that
 * address. New and returning people go through the same steps; the root layout takes it from there.
 */
export default function SignInScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const fx = useEffects();
  const insets = useSafeAreaInsets();
  const bottomInset = useBottomInset();
  const { accountDeleted } = useAuth();
  const [step, setStep] = useState<SignInStep>(SignInStep.Email);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<ErrorKey | null>(null);
  const [busy, setBusy] = useState<SignInWork | null>(null);
  const secondsLeft = useCountdown();

  async function sendCode(address: string) {
    setBusy(SignInWork.Sending);
    setError(null);
    const { error: sendError } = await supabase.auth.signInWithOtp({
      email: address,
      options: { shouldCreateUser: true },
    });
    setBusy(null);
    if (sendError) {
      setError(authErrorKey(sendError));
      return false;
    }
    secondsLeft.restart(RESEND_DELAY_SECONDS);
    return true;
  }

  async function submitEmail() {
    const address = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(address)) {
      setError('auth.errors.invalidEmail');
      return;
    }
    if (await sendCode(address)) {
      setEmail(address);
      setCode('');
      setStep(SignInStep.Code);
    }
  }

  /** Checks the code; runs on its own once the last digit is typed or pasted. */
  async function submitCode(token = code) {
    if (busy !== null) return;
    if (token.length < CODE_LENGTH) {
      setError('auth.errors.shortCode');
      return;
    }
    setBusy(SignInWork.Verifying);
    setError(null);
    const { error: verifyError } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
    if (verifyError) {
      setBusy(null);
      setError(authErrorKey(verifyError));
    }
    // On success the new session moves the root layout on to onboarding or the app.
  }

  function backToEmail() {
    setStep(SignInStep.Email);
    setCode('');
    setError(null);
  }

  return (
    // The status bar's space stays out of what scrolls: with large text the screen is longer than a small phone.
    <KeyboardAvoidingView
      behavior="padding"
      style={[styles.screen, { paddingTop: insets.top, backgroundColor: theme.background }]}>
      <FeedBackdrop />
      <ScrollView
        // Lets a tap on a button go through while the keyboard is open.
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Spacing.three,
            paddingBottom: bottomInset + Spacing.four,
            paddingLeft: insets.left + Spacing.four,
            paddingRight: insets.right + Spacing.four,
          },
        ]}>
        <View style={styles.column}>
          <View style={styles.top}>
            <Logo size={36} />
            <LanguageButton />
          </View>

          {step === SignInStep.Email ? (
            <View style={styles.hero}>
              <ThemedText style={styles.tagline}>{t('auth.tagline')}</ThemedText>
              <ThemedText style={[styles.intro, { color: theme.textSecondary }]}>{t('auth.intro')}</ThemedText>
            </View>
          ) : null}

          {step === SignInStep.Email ? (
            <View style={styles.form}>
              {accountDeleted ? (
                <View style={[styles.notice, { backgroundColor: fx.glass, borderColor: fx.glassBorder }]}>
                  <ThemedText type="small">{t('auth.accountDeleted')}</ThemedText>
                </View>
              ) : null}
              <TextField
                label={t('auth.email')}
                error={error ? t(error) : null}
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  setError(null);
                }}
                onSubmitEditing={() => void submitEmail()}
                editable={busy === null}
                placeholder="you@example.com"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                inputMode="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                // Not "send": Android takes a field with a send key for a chat and never offers to fill it in.
                returnKeyType="go"
                style={{
                  borderColor: error ? theme.danger : theme.picked,
                  backgroundColor: `${theme.picked}0F`,
                  boxShadow: `0 0 16px ${theme.picked}33`,
                }}
              />
              <Button
                variant="accent"
                title={t('auth.getCode')}
                loading={busy === SignInWork.Sending}
                onPress={() => void submitEmail()}
              />
            </View>
          ) : (
            <View style={styles.form}>
              <CodeSentNote email={email} />
              <CodeInput
                label={t('auth.code')}
                length={CODE_LENGTH}
                error={error ? t(error) : null}
                value={code}
                onChangeText={(value) => {
                  setCode(value);
                  setError(null);
                }}
                onComplete={(value) => void submitCode(value)}
                editable={busy === null}
                autoFocus
              />
              <Button
                variant="accent"
                title={t('auth.signIn')}
                loading={busy === SignInWork.Verifying}
                onPress={() => void submitCode()}
              />
              <View style={styles.links}>
                <Button
                  variant="link"
                  title={
                    secondsLeft.value > 0 ? t('auth.resendIn', { seconds: secondsLeft.value }) : t('auth.resend')
                  }
                  disabled={secondsLeft.value > 0 || busy !== null}
                  onPress={() => {
                    setCode('');
                    void sendCode(email);
                  }}
                />
                <Button
                  variant="link"
                  title={t('auth.changeEmail')}
                  disabled={busy !== null}
                  onPress={backToEmail}
                />
              </View>
            </View>
          )}

          <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
            {t('auth.adultsOnly')}
          </ThemedText>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Where the code went, with the address in bold so that a typo in it is easy to notice. */
function CodeSentNote({ email }: { email: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [before, after] = t('auth.codeSent', { email }).split(email);

  return (
    <ThemedText style={[styles.intro, { color: theme.textSecondary }]}>
      {before}
      <ThemedText style={[styles.intro, styles.address]}>{email}</ThemedText>
      {after}
    </ThemedText>
  );
}

/** Seconds until a new code may be requested, counting down once a second. */
function useCountdown() {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (value <= 0) return;
    const timer = setTimeout(() => setValue((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [value]);

  return { value, restart: setValue };
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  // Tall enough to fill the screen, so the 18+ line sits at the bottom.
  content: {
    flexGrow: 1,
    alignItems: 'center',
  },
  column: {
    flexGrow: 1,
    width: '100%',
    maxWidth: COLUMN_WIDTH,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  hero: {
    marginTop: 44,
    gap: 14,
  },
  tagline: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: 800,
  },
  intro: {
    fontSize: 15,
    lineHeight: 22,
  },
  address: {
    fontWeight: 700,
  },
  form: {
    marginTop: 36,
    gap: 12,
  },
  notice: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
    alignItems: 'center',
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: Spacing.three,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: Spacing.four,
    textAlign: 'center',
  },
});
