import {FormEvent, useState} from 'react';
import {
  CheckCircle2,
  Circle,
  MapPin,
  MessageSquareText,
  Mic,
  ShieldCheck,
  Store,
  Timer,
} from 'lucide-react';
import {Language, UserRole} from '../types';
import {LANGUAGE_LABELS, TRANSLATIONS} from '../i18n';
import {ROLE_IMAGES} from '../data/seedData';
import {SmartCartLogo} from '../components/SmartCartLogo';

interface OnboardingScreenProps {
  language: Language;
  selectedRole: UserRole;
  phone: string;
  onLanguageChange: (lang: Language) => void;
  onRoleChange: (role: UserRole) => void;
  onPhoneChange: (phone: string) => void;
  onContinue: (role: UserRole) => void;
}

const LANGUAGES: Language[] = ['te', 'en', 'hi'];

export function OnboardingScreen({
  language,
  selectedRole,
  phone,
  onLanguageChange,
  onRoleChange,
  onPhoneChange,
  onContinue,
}: OnboardingScreenProps) {
  const t = TRANSLATIONS[language];
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('4829');
  const [phoneError, setPhoneError] = useState('');
  const [buyerImgError, setBuyerImgError] = useState(false);
  const [vendorImgError, setVendorImgError] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (digits.length > 0 && digits.length < 10) {
      setPhoneError('Please enter a valid 10-digit mobile number or leave blank for quick preview.');
      return;
    }
    setPhoneError('');
    if (!otpSent) {
      setOtpSent(true);
      if (digits.length === 0) {
        onPhoneChange('9876543210');
      }
      return;
    }
    onContinue(selectedRole);
  };

  return (
    <div className="min-h-screen bg-surface-ground flex flex-col lg:grid lg:grid-cols-12">
      {/* Desktop Showcase Side Panel (Hidden on mobile so mobile reproduces Stitch 1:1) */}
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
              <p className="font-headline text-sm font-bold text-on-surface">Live Map</p>
              <p className="text-xs text-on-surface-muted leading-snug">
                Real-time prices and distance to nearby carts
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

        <div className="flex items-center gap-2 text-xs font-medium text-on-surface-muted">
          <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
          <span>Switch anytime between Buyer and Vendor views to test the full live flow.</span>
        </div>
      </aside>

      {/* Primary Onboarding Column (Matches Stitch Role_Selection___Onboarding.html) */}
      <main className="flex-1 lg:col-span-6 w-full max-w-md mx-auto lg:max-w-lg px-4 py-6 lg:px-10 lg:py-10 flex flex-col justify-between gap-6">
        {/* Top Brand Header & Language Toggle */}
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
                Welcome to SmartCart
              </h1>
              <p className="text-sm text-on-surface-muted mt-0.5">
                Choose your language and role to get started.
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
                  onClick={() => onLanguageChange(lang)}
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
            onClick={() => onRoleChange('buyer')}
            aria-pressed={selectedRole === 'buyer'}
            className={`w-full text-left bg-surface-card rounded-2xl p-4 shadow-sm flex items-center gap-3.5 transition-colors cursor-pointer ${
              selectedRole === 'buyer'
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
                  src={ROLE_IMAGES.buyer}
                  alt="Buyer finding fresh fruits nearby"
                  referrerPolicy="no-referrer"
                  onError={() => setBuyerImgError(true)}
                  className="w-full h-full object-cover"
                />
              )}
              <span className="absolute bottom-1 right-1 w-7 h-7 rounded-full bg-primary text-on-primary flex items-center justify-center shadow-sm">
                <MapPin className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-primary">
                {t.forShoppers}
              </p>
              <h3 className="font-headline text-[18px] font-bold text-on-surface mt-0.5 leading-snug text-balance">
                {t.buyerTitle}
              </h3>
              <p className="text-[14px] text-on-surface-muted mt-1 leading-snug">
                {t.buyerDesc}
              </p>
            </div>
            {selectedRole === 'buyer' ? (
              <CheckCircle2 className="w-6 h-6 text-primary shrink-0 fill-fresh-leaf-green-container" />
            ) : (
              <Circle className="w-6 h-6 text-outline shrink-0" />
            )}
          </button>

          {/* Vendor Card */}
          <button
            type="button"
            onClick={() => onRoleChange('vendor')}
            aria-pressed={selectedRole === 'vendor'}
            className={`w-full text-left bg-surface-card rounded-2xl p-4 shadow-sm flex items-center gap-3.5 transition-colors cursor-pointer ${
              selectedRole === 'vendor'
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
                  src={ROLE_IMAGES.vendor}
                  alt="Vendor selling fresh fruits from pushcart"
                  referrerPolicy="no-referrer"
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
            {selectedRole === 'vendor' ? (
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
            <label
              htmlFor="phone-input"
              className="text-[16px] font-semibold text-on-surface"
            >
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
                onPhoneChange(e.target.value.replace(/\D/g, '').slice(0, 10));
                if (phoneError) setPhoneError('');
              }}
              placeholder="98765 43210"
              aria-label="10-digit mobile number"
              className="flex-1 min-h-12 px-3.5 rounded-xl bg-surface-ground border border-outline text-on-surface text-[16px] font-semibold tabular-nums placeholder:text-on-surface-muted/70 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {otpSent && (
            <div className="bg-fresh-leaf-green-tint border border-fresh-leaf-green-container rounded-xl p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-primary">
                  {t.otpSentHint}
                </span>
                <button
                  type="button"
                  onClick={() => setOtpSent(false)}
                  className="text-xs font-semibold text-on-surface-muted underline cursor-pointer"
                >
                  Edit
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={otpCode}
                onChange={(e) =>
                  setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                aria-label="4-digit SMS OTP"
                className="w-full min-h-12 rounded-xl bg-surface-card border border-primary text-center font-headline text-2xl font-extrabold tracking-[0.5em] text-primary tabular-nums focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
          )}

          {phoneError && (
            <p className="text-xs font-semibold text-crisp-red" role="alert">
              {phoneError}
            </p>
          )}

          <button
            type="submit"
            className="w-full min-h-12 px-6 py-3 rounded-xl bg-primary text-on-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm hover:bg-fresh-leaf-green active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            <MessageSquareText className="w-5 h-5" />
            <span>{otpSent ? t.verifyAndEnter : t.getOtpContinue}</span>
          </button>
        </form>
      </main>
    </div>
  );
}
