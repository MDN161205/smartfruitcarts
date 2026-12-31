'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {type FormEvent, useEffect, useState} from 'react';
import {
  CheckCircle2,
  Circle,
  Mail,
  MapPin,
  MessageSquareText,
  Mic,
  ShieldCheck,
  Store,
  Timer,
} from 'lucide-react';
import {requestOtp, verifyOtp} from '@/lib/api';
import {LANGUAGE_LABELS, ONBOARDING_COPY} from '@/lib/i18n';
import {getSupabaseClient} from '@/lib/supabase';
import type {Language, UserRole} from '@/lib/types';
import {SmartCartLogo} from './SmartCartLogo';

const LANGUAGES: Language[] = ['te', 'en', 'hi'];
const SESSION_KEY = 'smartcart_auth_session';
const DEVICE_EMAIL_KEY = 'smartcart_device_email';

export function OnboardingClient() {
  const router = useRouter();
  const [language, setLanguage] = useState<Language>('en');
  const [selectedRole, setSelectedRole] = useState<UserRole>('BUYER');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [isEditingEmail, setIsEditingEmail] = useState(true);
  const [otpSent, setOtpSent] = useState(false);
  const [otpChannel, setOtpChannel] = useState<'email' | 'demo'>('email');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [buyerImgError, setBuyerImgError] = useState(false);
  const [vendorImgError, setVendorImgError] = useState(false);

  // Auto-load remembered Gmail address OR captured Supabase Google OAuth session
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DEVICE_EMAIL_KEY);
      if (saved && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(saved)) {
        setEmail(saved);
        setIsEditingEmail(false);
      }
    } catch {
      // ignore storage errors
    }

    const supabase = getSupabaseClient();
    if (!supabase) return;

    const applyGoogleUser = (userEmail: string | undefined) => {
      if (!userEmail) return;
      setEmail(userEmail);
      setIsEditingEmail(false);
      try {
        localStorage.setItem(DEVICE_EMAIL_KEY, userEmail);
      } catch {
        // ignore storage errors
      }
      setStatusNote(`Google account linked: ${userEmail}. Tap Edit anytime to change it.`);
    };

    void supabase.auth.getSession().then(({data}) => {
      applyGoogleUser(data.session?.user?.email);
    });

    const {data: listener} = supabase.auth.onAuthStateChange((_event, session) => {
      applyGoogleUser(session?.user?.email);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  const handlePickGoogleAccount = async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setPhoneError('Supabase keys missing in frontend/.env.local.');
      return;
    }

    setPhoneError('');
    setStatusNote('');
    setGoogleLoading(true);
    try {
      // Pre-flight check so users never hit a raw Supabase JSON 400 page when Google isn't enabled yet
      const sbUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const sbKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (sbUrl && sbKey) {
        const settingsRes = await fetch(`${sbUrl}/auth/v1/settings`, {
          headers: {apikey: sbKey},
        }).catch(() => null);
        if (settingsRes?.ok) {
          const settings = (await settingsRes.json().catch(() => null)) as {
            external?: {google?: boolean};
          } | null;
          if (settings?.external && settings.external.google !== true) {
            setPhoneError(
              'Google Sign-In is not enabled in Supabase yet. Turn it ON in Supabase Dashboard → Authentication → Providers → Google (or just type your Gmail below).',
            );
            return;
          }
        }
      }

      const {error} = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/`,
          queryParams: {prompt: 'select_account'},
        },
      });
      if (error) {
        setPhoneError(
          `Google Sign-In error: ${error.message}. Enable Google under Supabase Dashboard -> Authentication -> Providers -> Google.`,
        );
      }
    } catch (err) {
      setPhoneError(
        err instanceof Error
          ? err.message
          : 'Unable to start Google Sign-In. Check Supabase Google provider settings.',
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  const t = ONBOARDING_COPY[language];

  const handleRequestOtp = async (resolvedDigits: string, trimmedEmail: string) => {
    const res = await requestOtp(resolvedDigits, selectedRole, language, trimmedEmail || undefined);
    setOtpSent(true);
    if (res.channel === 'email') {
      try {
        localStorage.setItem(DEVICE_EMAIL_KEY, trimmedEmail);
      } catch {
        // ignore storage errors
      }
      setIsEditingEmail(false);
      setOtpChannel('email');
      setMaskedEmail(res.maskedEmail ?? trimmedEmail);
      setOtpCode('');
      setStatusNote(`Real 4-digit OTP sent to ${res.maskedEmail ?? trimmedEmail}. Check your inbox (and spam).`);
    } else {
      setOtpChannel('demo');
      setMaskedEmail('');
      setOtpCode(res.demoOtpHint ?? '4829');
      setStatusNote(`Demo OTP ready (${res.demoOtpHint ?? '4829'}). Enter an email above to receive a real Gmail OTP.`);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    const resolvedDigits = digits.length === 0 ? '9876543210' : digits;
    const trimmedEmail = email.trim();

    if (!/^[6-9]\d{9}$/.test(resolvedDigits)) {
      setPhoneError(t.invalidPhoneError);
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setPhoneError('Please enter a valid email address for OTP delivery.');
      return;
    }

    setPhoneError('');
    setStatusNote('');
    setSubmitting(true);

    try {
      if (!otpSent) {
        if (digits.length === 0) {
          setPhone(resolvedDigits);
        }
        try {
          await handleRequestOtp(resolvedDigits, trimmedEmail);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Unable to send OTP.';
          // Surface real SMTP / validation errors instead of faking success when an email was entered
          if (trimmedEmail) {
            setPhoneError(message);
          } else {
            setOtpChannel('demo');
            setOtpCode('4829');
            setStatusNote('API offline — using local preview OTP (4829) to test role routing.');
            setOtpSent(true);
          }
        }
        return;
      }

      if (!/^\d{4}$/.test(otpCode)) {
        setPhoneError('Enter the 4-digit OTP code.');
        return;
      }

      try {
        const res = await verifyOtp(
          resolvedDigits,
          otpCode,
          selectedRole,
          language,
          trimmedEmail || undefined,
        );
        localStorage.setItem(
          SESSION_KEY,
          JSON.stringify({token: res.token, user: res.user}),
        );
        router.push(selectedRole === 'BUYER' ? '/buyer' : '/vendor');
      } catch (err) {
        const message = err instanceof Error ? err.message : 'OTP verification failed.';
        if (otpChannel === 'email' || trimmedEmail) {
          setPhoneError(message);
          return;
        }
        setPhoneError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-ground flex flex-col lg:grid lg:grid-cols-12">
      {/* Desktop Showcase Side Panel */}
      <aside className="hidden lg:flex lg:col-span-6 bg-fresh-leaf-green-tint border-r border-outline-subtle flex-col justify-between p-12">
        <div className="flex items-center gap-3">
          <SmartCartLogo size={48} />
          <div>
            <p className="font-headline text-2xl font-extrabold text-on-surface leading-none tracking-tight">
              SmartCart
            </p>
            <p className="text-sm font-medium text-on-surface-muted mt-1">
              {t.brandTagline}
            </p>
          </div>
        </div>

        <div className="max-w-lg space-y-8 my-auto py-8">
          <div className="space-y-4">
            <h2 className="font-headline text-4xl font-extrabold text-on-surface leading-tight tracking-tight text-balance">
              Neighborhood fruit carts, live in your pocket.
            </h2>
            <p className="text-base text-on-surface-muted leading-relaxed">
              See which pushcarts are open around Gandhi Park and Bus Stand Road, catch evening clearance drops, agree on a price in one tap, and pick up within 15 minutes with a simple OTP.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 pt-2">
            <div className="bg-surface-card border border-outline-subtle rounded-2xl p-4 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-fresh-leaf-green-container text-primary flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <p className="font-headline text-sm font-bold text-on-surface">PostGIS Map</p>
              <p className="text-xs text-on-surface-muted leading-snug">
                GIST-indexed nearby pushcart radius search
              </p>
            </div>
            <div className="bg-surface-card border border-outline-subtle rounded-2xl p-4 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-mango-amber-container text-on-mango-amber-container flex items-center justify-center">
                <Timer className="w-5 h-5" />
              </div>
              <p className="font-headline text-sm font-bold text-on-surface">15-Min Hold</p>
              <p className="text-xs text-on-surface-muted leading-snug">
                1-tap offer, no chat, inspect & pay at cart
              </p>
            </div>
            <div className="bg-surface-card border border-outline-subtle rounded-2xl p-4 space-y-2">
              <div className="w-10 h-10 rounded-xl bg-flash-deal-coral-container text-flash-deal-coral flex items-center justify-center">
                <Mic className="w-5 h-5" />
              </div>
              <p className="font-headline text-sm font-bold text-on-surface">Voice Stock</p>
              <p className="text-xs text-on-surface-muted leading-snug">
                Speak fruit stock in Telugu, Hindi, or English
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 text-xs font-medium text-on-surface-muted">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <span>Phone OTP & role-based auth ready for Buyer & Vendor routes.</span>
          </div>
          <Link
            href="/voice-test"
            className="text-primary font-semibold hover:underline whitespace-nowrap"
          >
            {t.voiceTestLink}
          </Link>
        </div>
      </aside>

      {/* Primary Role-Selection & OTP Column */}
      <main className="flex-1 lg:col-span-6 w-full max-w-md mx-auto lg:max-w-lg px-4 py-6 lg:px-10 lg:py-10 flex flex-col justify-between gap-6">
        <div className="flex flex-col gap-4">
          <header className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 lg:hidden">
              <SmartCartLogo size={44} />
              <div>
                <h1 className="font-headline text-[22px] font-bold text-on-surface leading-none tracking-[-0.25px]">
                  SmartCart
                </h1>
                <p className="text-xs font-semibold text-on-surface-muted mt-1">
                  {t.brandTagline}
                </p>
              </div>
            </div>
            <div className="hidden lg:block">
              <h1 className="font-headline text-2xl font-extrabold text-on-surface tracking-tight">
                {t.welcomeHeading}
              </h1>
              <p className="text-sm text-on-surface-muted mt-0.5">
                {t.welcomeSubheading}
              </p>
            </div>
          </header>

          {/* Language Toggle Pills */}
          <div
            role="group"
            aria-label="Choose language"
            className="grid grid-cols-3 gap-1.5 bg-surface-card p-1 rounded-full border border-outline-subtle"
          >
            {LANGUAGES.map((lang) => {
              const active = language === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setLanguage(lang)}
                  className={`min-h-12 px-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
                  }`}
                >
                  {LANGUAGE_LABELS[lang]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Role Selection Cards */}
        <section aria-label="Select your role" className="flex flex-col gap-3">
          <h2 className="font-headline text-[18px] font-bold text-on-surface tracking-[-0.15px] text-balance">
            {t.howWillYouUse}
          </h2>

          {/* Buyer Card */}
          <button
            type="button"
            onClick={() => setSelectedRole('BUYER')}
            aria-pressed={selectedRole === 'BUYER'}
            className={`w-full text-left bg-surface-card rounded-2xl p-4 shadow-sm flex items-center gap-3.5 transition-colors cursor-pointer ${
              selectedRole === 'BUYER'
                ? 'border-2 border-primary'
                : 'border border-outline-subtle hover:border-primary/50'
            }`}
          >
            <div className="relative w-24 h-24 rounded-2xl bg-fresh-leaf-green-tint border border-fresh-leaf-green-container overflow-hidden shrink-0">
              {buyerImgError ? (
                <div className="w-full h-full flex items-center justify-center text-primary">
                  <MapPin className="w-10 h-10" />
                </div>
              ) : (
                <img
                  src="/images/role_buyer_illustration_1798624342310.jpg"
                  alt="Buyer finding fresh fruits nearby"
                  onError={() => setBuyerImgError(true)}
                  className="w-full h-full object-cover"
                />
              )}
              <span className="absolute bottom-1 right-1 w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-sm">
                <MapPin className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-primary">{t.forShoppers}</p>
              <h3 className="font-headline text-[18px] font-bold text-on-surface mt-0.5 leading-snug text-balance">
                {t.buyerTitle}
              </h3>
              <p className="text-[14px] text-on-surface-muted mt-1 leading-snug">
                {t.buyerDesc}
              </p>
            </div>
            {selectedRole === 'BUYER' ? (
              <CheckCircle2 className="w-6 h-6 text-primary shrink-0 fill-fresh-leaf-green-container" />
            ) : (
              <Circle className="w-6 h-6 text-outline shrink-0" />
            )}
          </button>

          {/* Vendor Card */}
          <button
            type="button"
            onClick={() => setSelectedRole('VENDOR')}
            aria-pressed={selectedRole === 'VENDOR'}
            className={`w-full text-left bg-surface-card rounded-2xl p-4 shadow-sm flex items-center gap-3.5 transition-colors cursor-pointer ${
              selectedRole === 'VENDOR'
                ? 'border-2 border-primary'
                : 'border border-outline-subtle hover:border-mango-amber'
            }`}
          >
            <div className="relative w-24 h-24 rounded-2xl bg-mango-amber-container border border-mango-amber overflow-hidden shrink-0">
              {vendorImgError ? (
                <div className="w-full h-full flex items-center justify-center text-on-mango-amber-container">
                  <Store className="w-10 h-10" />
                </div>
              ) : (
                <img
                  src="/images/role_vendor_illustration_1798624341516.jpg"
                  alt="Vendor selling fresh fruits from pushcart"
                  onError={() => setVendorImgError(true)}
                  className="w-full h-full object-cover"
                />
              )}
              <span className="absolute bottom-1 right-1 w-7 h-7 rounded-full bg-mango-amber text-on-mango-amber-container flex items-center justify-center shadow-sm">
                <Store className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-on-flash-deal-coral-container">
                {t.forVendors}
              </p>
              <h3 className="font-headline text-[18px] font-bold text-on-surface mt-0.5 leading-snug text-balance">
                {t.vendorTitle}
              </h3>
              <p className="text-[14px] text-on-surface-muted mt-1 leading-snug">
                {t.vendorDesc}
              </p>
            </div>
            {selectedRole === 'VENDOR' ? (
              <CheckCircle2 className="w-6 h-6 text-primary shrink-0 fill-fresh-leaf-green-container" />
            ) : (
              <Circle className="w-6 h-6 text-outline shrink-0" />
            )}
          </button>
        </section>

        {/* Simple Phone Number OTP Login */}
        <form
          onSubmit={handleSubmit}
          aria-label="Phone number login"
          className="bg-surface-card border border-outline-subtle rounded-2xl p-4 shadow-sm flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="phone-input" className="text-[16px] font-semibold text-on-surface">
              {t.enterMobile}
            </label>
            <span className="text-xs font-semibold text-on-surface-muted">
              {t.quickOtpLogin}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="min-h-12 px-3 rounded-xl bg-surface-subtle border border-outline-subtle flex items-center justify-center shrink-0">
              <span className="text-[16px] font-semibold text-on-surface tabular-nums">
                +91
              </span>
            </div>
            <input
              id="phone-input"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                if (phoneError) setPhoneError('');
              }}
              placeholder="98765 43210"
              aria-label="10-digit mobile number"
              className="flex-1 min-h-12 px-3.5 rounded-xl bg-surface-ground border border-outline text-on-surface text-[16px] font-semibold tabular-nums placeholder:text-on-surface-muted/70 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {/* Device Google Email (autofilled / remembered) with Edit option */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="email-input" className="text-xs font-semibold text-on-surface-muted">
                Google / Email for Real OTP
              </label>
              <div className="flex items-center gap-2.5">
                {!otpSent && (
                  <button
                    type="button"
                    disabled={googleLoading}
                    onClick={() => void handlePickGoogleAccount()}
                    className="text-xs font-bold text-on-surface bg-surface-subtle hover:bg-outline-subtle px-2.5 py-1 rounded-full inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.82-.07-1.64-.21-2.43H12v4.61h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.8Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.29v3.11A12 12 0 0 0 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.29A7.19 7.19 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.6H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.4l3.99-3.11Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.76c1.76 0 3.34.6 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.6l3.99 3.11C6.23 6.87 8.88 4.76 12 4.76Z"
                      />
                    </svg>
                    <span>{googleLoading ? 'Opening…' : 'Pick Google'}</span>
                  </button>
                )}
              </div>
            </div>

            {!isEditingEmail && email ? (
              <div className="min-h-12 px-3.5 rounded-xl bg-fresh-leaf-green-tint border border-fresh-leaf-green-container flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-on-surface truncate">
                  <Mail className="w-4 h-4 text-primary shrink-0" />
                  <span className="truncate">{email}</span>
                </span>
                {!otpSent && (
                  <button
                    type="button"
                    onClick={() => setIsEditingEmail(true)}
                    className="px-2.5 py-1 rounded-lg bg-white border border-outline-subtle text-xs font-bold text-on-surface hover:border-primary cursor-pointer shrink-0"
                  >
                    Edit
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <input
                  id="email-input"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  disabled={otpSent}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (phoneError) setPhoneError('');
                  }}
                  placeholder="Tap to autofill your Gmail"
                  aria-label="Email address for OTP"
                  className="w-full min-h-12 px-3.5 rounded-xl bg-surface-ground border border-outline text-on-surface text-[15px] font-medium placeholder:text-on-surface-muted/70 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
                />
                <p className="text-[11px] text-on-surface-muted">
                  Saved on this device automatically after first OTP login. You can edit it anytime.
                </p>
              </div>
            )}
          </div>

          {otpSent && (
            <div className="bg-fresh-leaf-green-tint border border-fresh-leaf-green-container rounded-xl p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-primary">
                  {otpChannel === 'email'
                    ? `Enter the 4-digit OTP sent to ${maskedEmail}`
                    : t.otpSentHint}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                    setPhoneError('');
                  }}
                  className="text-xs font-semibold text-on-surface-muted underline cursor-pointer shrink-0"
                >
                  {t.editLabel}
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={otpCode}
                placeholder="• • • •"
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                aria-label="4-digit OTP"
                className="w-full min-h-12 rounded-xl bg-surface-card border border-primary text-center font-headline text-2xl font-extrabold tracking-[0.5em] text-primary tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
              {otpChannel === 'email' && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setPhoneError('');
                    setSubmitting(true);
                    try {
                      await handleRequestOtp(phone.replace(/\D/g, '') || '9876543210', email.trim());
                    } catch (err) {
                      setPhoneError(err instanceof Error ? err.message : 'Unable to resend OTP.');
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="text-xs font-bold text-primary hover:underline self-end cursor-pointer disabled:opacity-50"
                >
                  Resend OTP
                </button>
              )}
            </div>
          )}

          {statusNote && (
            <p className="text-xs font-medium text-on-surface-muted" role="status">
              {statusNote}
            </p>
          )}

          {phoneError && (
            <p className="text-xs font-semibold text-crisp-red" role="alert">
              {phoneError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-12 px-6 py-3 rounded-xl bg-primary text-on-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm hover:bg-fresh-leaf-green active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer whitespace-nowrap"
          >
            <MessageSquareText className="w-5 h-5" />
            <span>{otpSent ? t.verifyAndEnter : t.getOtpContinue}</span>
          </button>

          <Link
            href="/voice-test"
            className="lg:hidden text-center text-xs font-semibold text-primary hover:underline pt-1 inline-flex items-center justify-center gap-1.5"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>{t.voiceTestLink}</span>
          </Link>
        </form>
      </main>
    </div>
  );
}
