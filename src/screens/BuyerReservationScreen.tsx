import {useState} from 'react';
import {
  BadgeCheck,
  Footprints,
  Navigation,
  Wallet,
  X,
} from 'lucide-react';
import {Language, Pushcart, Reservation} from '../types';
import {FRUIT_NAMES, TRANSLATIONS} from '../i18n';
import {formatTimer} from '../data/seedData';
import {FruitThumb} from '../components/FruitThumb';

interface BuyerReservationScreenProps {
  language: Language;
  reservation: Reservation;
  cart?: Pushcart;
  onCancelHold: (reservationId: string) => void;
  onBackToMap: () => void;
}

const RING_RADIUS = 68;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function BuyerReservationScreen({
  language,
  reservation,
  cart,
  onCancelHold,
  onBackToMap,
}: BuyerReservationScreenProps) {
  const t = TRANSLATIONS[language];
  const [showDirections, setShowDirections] = useState(false);

  const progress = Math.max(
    0,
    Math.min(1, reservation.secondsLeft / Math.max(1, reservation.totalSeconds)),
  );
  const dashOffset = RING_CIRCUMFERENCE * (1 - progress);
  const totalAmount = reservation.qtyKg * reservation.agreedPricePerKg;
  const otpDigits = reservation.otp.padEnd(4, '0').slice(0, 4).split('');

  return (
    <div className="min-h-screen bg-surface-ground flex items-center justify-center px-4 py-6 pb-24 lg:py-10">
      <main className="w-full max-w-md lg:max-w-lg bg-surface-ground flex flex-col justify-between gap-5">
        {/* Top Status Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-full bg-fresh-leaf-green-container text-primary flex items-center justify-center shrink-0">
              <BadgeCheck className="w-6 h-6" />
            </span>
            <div className="min-w-0">
              <h1 className="font-headline text-[18px] font-bold text-on-surface truncate">
                {t.holdConfirmed}
              </h1>
              <p className="text-xs font-semibold text-on-surface-muted truncate">
                {reservation.cartName}
              </p>
            </div>
          </div>
          <span className="px-3 py-1 rounded-full bg-fresh-leaf-green-container text-on-fresh-leaf-green-container text-xs font-semibold shrink-0 whitespace-nowrap">
            {t.reserved}
          </span>
        </header>

        {/* Prominent Circular Countdown Timer */}
        <section
          aria-label="Pickup countdown timer"
          className="flex flex-col items-center justify-center py-2"
        >
          <div className="relative w-44 h-44 flex items-center justify-center">
            <svg
              className="w-44 h-44 -rotate-90"
              viewBox="0 0 160 160"
              aria-hidden="true"
            >
              <circle
                cx="80"
                cy="80"
                r={RING_RADIUS}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="12"
              />
              <circle
                cx="80"
                cy="80"
                r={RING_RADIUS}
                fill="none"
                stroke={reservation.secondsLeft < 180 ? '#DC2626' : '#EA580C'}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-700 ease-linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
              <span className="font-display text-[32px] font-extrabold text-on-surface tabular-nums leading-none">
                {formatTimer(reservation.secondsLeft)}
              </span>
              <span className="text-xs font-semibold text-on-flash-deal-coral-container mt-1.5">
                {t.leftToPickup}
              </span>
            </div>
          </div>
        </section>

        {/* Large Bold 4-Digit Pickup OTP Box */}
        <section
          aria-label="4-digit pickup OTP"
          className="bg-surface-card border-2 border-primary rounded-2xl p-4 shadow-sm flex flex-col items-center gap-2.5 text-center"
        >
          <span className="text-[13px] font-semibold text-on-surface-muted">
            {t.showOtpAtCart}
          </span>
          <div
            className="grid grid-cols-4 gap-2.5 w-full max-w-xs my-0.5"
            aria-label={`OTP ${otpDigits.join(' ')}`}
          >
            {otpDigits.map((digit, i) => (
              <div
                key={i}
                className="min-h-14 rounded-xl bg-fresh-leaf-green-tint border border-primary flex items-center justify-center"
              >
                <span className="font-display text-[32px] font-extrabold text-primary tabular-nums">
                  {digit}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Summary Card */}
        <article className="bg-surface-card border border-outline-subtle rounded-2xl p-4 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <FruitThumb
                fruitKey={reservation.fruitKey}
                alt={FRUIT_NAMES[reservation.fruitKey][language]}
                className="w-14 h-14 rounded-xl shrink-0"
              />
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold text-on-surface truncate">
                  {FRUIT_NAMES[reservation.fruitKey][language]}
                </h2>
                <p className="text-[13px] font-medium text-on-surface-muted tabular-nums mt-0.5">
                  {reservation.qtyKg} kg · ₹{reservation.agreedPricePerKg}/kg{' '}
                  {t.agreed}
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-xs font-semibold text-on-surface-muted block">
                {t.total}
              </span>
              <span className="font-price text-[24px] font-extrabold text-primary tabular-nums">
                ₹{totalAmount}
              </span>
            </div>
          </div>

          <div className="bg-mango-amber-container rounded-xl px-3.5 py-2.5 flex items-center gap-2.5">
            <Wallet className="w-5 h-5 text-on-mango-amber-container shrink-0" />
            <p className="text-[13px] font-semibold text-on-mango-amber-container text-balance">
              {t.inspectAndPay}
            </p>
          </div>
        </article>

        {/* Actions */}
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setShowDirections(true)}
            className="w-full min-h-12 px-6 py-3 rounded-xl bg-primary text-on-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm hover:bg-fresh-leaf-green active:scale-[0.98] transition-all cursor-pointer"
          >
            <Footprints className="w-5 h-5" />
            <span>
              {t.openWalkingDirections} ({reservation.walkMin} min)
            </span>
          </button>

          <button
            type="button"
            onClick={() => onCancelHold(reservation.id)}
            className="w-full min-h-12 px-4 rounded-xl text-crisp-red text-[14px] font-semibold inline-flex items-center justify-center hover:bg-crisp-red-container transition-colors cursor-pointer"
          >
            {t.cancelHold}
          </button>
        </div>
      </main>

      {/* Walking Directions Overlay Sheet */}
      {showDirections && (
        <div
          className="fixed inset-0 z-50 bg-on-surface/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Walking directions"
        >
          <div className="w-full max-w-md bg-surface-card rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Navigation className="w-5 h-5 text-primary" />
                <h2 className="font-headline text-lg font-bold text-on-surface">
                  Walking Route · {reservation.walkMin} min
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close directions"
                onClick={() => setShowDirections(false)}
                className="w-10 h-10 rounded-full bg-surface-subtle text-on-surface flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl overflow-hidden border border-outline-subtle bg-[#EEF2F6]">
              <svg viewBox="0 0 390 220" className="w-full h-52 block" aria-hidden="true">
                <rect width="390" height="220" fill="#EEF2F6" />
                <rect x="20" y="18" width="110" height="72" rx="14" fill="#DCFCE7" />
                <text x="36" y="56" fill="#006E2D" fontSize="11" fontWeight="700">
                  Gandhi Park
                </text>
                <path d="M0 112 L390 98" stroke="#FFFFFF" strokeWidth="14" />
                <path d="M170 0 L186 220" stroke="#FFFFFF" strokeWidth="14" />
                <path d="M300 0 L286 220" stroke="#FFFFFF" strokeWidth="10" />
                {/* Dashed walking route */}
                <path
                  d={`M186 156 L180 105 L${cart?.mapX ?? 182} ${Math.min(180, Math.max(40, (cart?.mapY ?? 96) * 0.72))}`}
                  stroke="#006E2D"
                  strokeWidth="5"
                  strokeDasharray="8 7"
                  strokeLinecap="round"
                  fill="none"
                />
                {/* Start dot */}
                <circle cx="186" cy="156" r="8" fill="#006E2D" stroke="#FFFFFF" strokeWidth="3" />
                {/* Destination cart pin */}
                <circle
                  cx={cart?.mapX ?? 182}
                  cy={Math.min(180, Math.max(40, (cart?.mapY ?? 96) * 0.72))}
                  r="10"
                  fill="#EA580C"
                  stroke="#FFFFFF"
                  strokeWidth="3"
                />
              </svg>
            </div>

            <div className="space-y-1.5 text-sm text-on-surface-muted">
              <p>
                <strong className="text-on-surface">1.</strong> Head north toward{' '}
                <strong className="text-on-surface">{cart?.locationLabel ?? 'Bus Stand Road'}</strong>.
              </p>
              <p>
                <strong className="text-on-surface">2.</strong> Spot{' '}
                <strong className="text-on-surface">{reservation.cartName}</strong> and show OTP{' '}
                <strong className="text-primary tabular-nums">{reservation.otp}</strong>.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onBackToMap}
                className="min-h-12 px-4 rounded-xl bg-surface-subtle text-on-surface text-sm font-semibold cursor-pointer"
              >
                Back to Map
              </button>
              <button
                type="button"
                onClick={() => setShowDirections(false)}
                className="min-h-12 px-4 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
