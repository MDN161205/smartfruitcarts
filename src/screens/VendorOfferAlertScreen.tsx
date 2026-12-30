import {BellRing, Check, Timer, X} from 'lucide-react';
import {BargainOffer, Language} from '../types';
import {FRUIT_NAMES, FRUIT_SHORT_NAMES, TRANSLATIONS} from '../i18n';
import {formatTimer} from '../data/seedData';
import {FruitThumb} from '../components/FruitThumb';

interface VendorOfferAlertScreenProps {
  language: Language;
  offer: BargainOffer;
  onAccept: (offerId: string) => void;
  onReject: (offerId: string) => void;
  onBackToDashboard: () => void;
}

export function VendorOfferAlertScreen({
  language,
  offer,
  onAccept,
  onReject,
  onBackToDashboard,
}: VendorOfferAlertScreenProps) {
  const t = TRANSLATIONS[language];
  const totalPayout = offer.qtyKg * offer.offeredPricePerKg;
  const pctRemaining = Math.max(
    0,
    Math.min(100, Math.round((offer.secondsLeft / Math.max(1, offer.totalSeconds)) * 100)),
  );
  const isActionable = offer.status === 'pending' && offer.secondsLeft > 0;

  return (
    <div className="min-h-screen bg-surface-card flex items-center justify-center px-4 py-6 pb-24 lg:py-10">
      <main className="w-full max-w-md lg:max-w-lg min-h-[calc(100vh-7rem)] lg:min-h-[620px] flex flex-col justify-between gap-5">
        {/* Bold High-Contrast Header */}
        <header className="bg-mango-amber-container border-2 border-mango-amber rounded-2xl px-4 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BellRing className="w-6 h-6 text-on-mango-amber-container shrink-0" />
            <h1 className="font-headline text-[20px] sm:text-[22px] font-bold text-on-mango-amber-container tabular-nums truncate">
              {t.newOffer} · {offer.distanceKm} km {t.away}
            </h1>
          </div>
        </header>

        {/* Clean Visual Offer Summary */}
        <section
          aria-label="Incoming buyer offer details"
          className="flex-1 flex flex-col justify-center gap-4"
        >
          <div className="bg-surface-ground border border-outline-subtle rounded-2xl p-6 flex flex-col items-center text-center gap-4">
            <FruitThumb
              fruitKey={offer.fruitKey}
              alt={FRUIT_NAMES[offer.fruitKey][language]}
              className="w-28 h-28 rounded-2xl border border-outline-subtle shadow-sm"
            />

            <div className="flex flex-col gap-1">
              <span className="font-display text-[32px] font-extrabold text-on-surface tabular-nums leading-tight">
                {offer.qtyKg} kg {FRUIT_SHORT_NAMES[offer.fruitKey][language]}
              </span>
              <p className="font-headline text-[18px] font-bold text-on-surface-muted tabular-nums">
                {t.buyerOffers}{' '}
                <span className="text-primary font-extrabold">
                  ₹{offer.offeredPricePerKg}/kg
                </span>
              </p>
              <span className="text-[15px] font-semibold text-on-surface-muted tabular-nums">
                ({t.listed}: ₹{offer.listedPricePerKg}/kg)
              </span>
            </div>

            <div className="w-full pt-4 border-t border-outline-subtle flex items-center justify-between gap-2">
              <span className="text-[15px] font-semibold text-on-surface-muted">
                {t.totalPayoutAtCart}
              </span>
              <span className="font-display text-[32px] font-extrabold text-primary tabular-nums leading-none">
                ₹{totalPayout}
              </span>
            </div>
          </div>

          {/* Expiry Progress Bar */}
          <div className="bg-flash-deal-coral-container border border-flash-deal-coral rounded-2xl p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-semibold text-on-flash-deal-coral-container inline-flex items-center gap-1.5">
                <Timer className="w-5 h-5 text-flash-deal-coral" />
                {t.offerExpiresIn}
              </span>
              <span className="font-headline text-[18px] font-bold text-on-flash-deal-coral-container tabular-nums">
                {formatTimer(offer.secondsLeft)}
              </span>
            </div>
            <div
              className="w-full h-3 rounded-full bg-surface-card overflow-hidden border border-outline-subtle"
              role="progressbar"
              aria-valuenow={pctRemaining}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Offer time remaining"
            >
              <div
                className="h-full bg-flash-deal-coral rounded-full transition-[width] duration-700 ease-linear"
                style={{width: `${pctRemaining}%`}}
              />
            </div>
          </div>
        </section>

        {/* Two Giant Thumb-Friendly Bottom Buttons (50% / 50%) */}
        {isActionable ? (
          <footer className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={() => onReject(offer.id)}
              className="min-h-16 py-4 px-4 rounded-2xl bg-crisp-red text-on-primary font-headline text-[18px] font-bold inline-flex items-center justify-center gap-2 shadow-md hover:bg-red-700 active:scale-[0.98] transition-all cursor-pointer"
            >
              <X className="w-6 h-6" />
              <span>{t.reject}</span>
            </button>

            <button
              type="button"
              onClick={() => onAccept(offer.id)}
              className="min-h-16 py-4 px-4 rounded-2xl bg-primary text-on-primary font-headline text-[18px] font-bold inline-flex items-center justify-center gap-2 shadow-md hover:bg-fresh-leaf-green active:scale-[0.98] transition-all cursor-pointer"
            >
              <Check className="w-6 h-6" />
              <span>{t.accept}</span>
            </button>
          </footer>
        ) : (
          <footer className="pt-1">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="w-full min-h-14 px-6 rounded-2xl bg-surface-subtle border border-outline text-on-surface font-headline text-base font-bold cursor-pointer"
            >
              Return to Vendor Dashboard
            </button>
          </footer>
        )}
      </main>
    </div>
  );
}
