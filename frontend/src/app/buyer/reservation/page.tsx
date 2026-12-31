'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect, useState} from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Navigation,
} from 'lucide-react';
import {cancelReservation} from '@/lib/api';
import {
  loadDemoState,
  saveDemoState,
  subscribeDemoState,
  type DemoReservation,
} from '@/lib/demoStore';
import {FruitThumb} from '@/components/FruitThumb';
import {RoleGuard} from '@/components/RoleGuard';
import {ToastBanner, type ToastMessage} from '@/components/Toast';
import {buildOsmWalkingDirectionsUrl} from '@/lib/liveLocation';

const TOTAL_HOLD_SECONDS = 15 * 60;

function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, Math.floor(secondsLeft));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function BuyerReservationPage() {
  return (
    <RoleGuard requiredRole="BUYER">
      <BuyerReservationInner />
    </RoleGuard>
  );
}

function BuyerReservationInner() {
  const router = useRouter();
  const [reservation, setReservation] = useState<DemoReservation | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_HOLD_SECONDS);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    const sync = () => {
      const state = loadDemoState();
      setReservation(state.activeReservation);
      if (state.activeReservation) {
        const diff = Math.round(
          (new Date(state.activeReservation.expiresAt).getTime() - Date.now()) / 1000,
        );
        setSecondsLeft(Math.max(0, diff));
      }
    };
    sync();
    const unsub = subscribeDemoState(sync);
    const interval = window.setInterval(() => {
      setReservation((prev) => {
        if (!prev || prev.status !== 'ACTIVE') return prev;
        const diff = Math.round((new Date(prev.expiresAt).getTime() - Date.now()) / 1000);
        setSecondsLeft(Math.max(0, diff));
        return prev;
      });
    }, 1000);

    return () => {
      unsub();
      window.clearInterval(interval);
    };
  }, []);

  const handleCancel = async () => {
    if (!reservation) return;
    try {
      const raw = localStorage.getItem('smartcart_auth_session');
      const token = raw ? (JSON.parse(raw) as {token?: string | null}).token : null;
      if (token && !reservation.id.startsWith('demo-')) {
        await cancelReservation(reservation.id, token);
      } else {
        const state = loadDemoState();
        const restored = state.vendorListings.map((item) =>
          item.id === reservation.listingId
            ? {...item, stockKg: item.stockKg + reservation.qtyKg}
            : item,
        );
        saveDemoState({
          ...state,
          vendorListings: restored,
          activeReservation: {...reservation, status: 'CANCELLED'},
        });
      }
      setToast({
        id: `${Date.now()}`,
        text: 'Hold cancelled and stock returned to the cart.',
        tone: 'info',
      });
      window.setTimeout(() => router.push('/buyer'), 900);
    } catch (err) {
      setToast({
        id: `${Date.now()}`,
        text: err instanceof Error ? err.message : 'Unable to cancel hold.',
        tone: 'error',
      });
    }
  };

  if (!reservation) {
    return (
      <main className="min-h-screen bg-surface-ground px-4 py-10 flex items-center justify-center">
        <div className="max-w-md w-full bg-surface-card border border-outline-subtle rounded-3xl p-6 text-center space-y-4 shadow-sm">
          <MapPin className="w-10 h-10 text-primary mx-auto" />
          <h1 className="font-headline text-xl font-extrabold text-on-surface">
            No Active Hold Yet
          </h1>
          <p className="text-sm text-on-surface-muted">
            Reserve a fruit batch on the live map to lock stock and receive your 4-digit Pickup OTP.
          </p>
          <Link
            href="/buyer"
            className="min-h-12 px-5 rounded-xl bg-primary text-on-primary text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Live Map</span>
          </Link>
        </div>
      </main>
    );
  }

  const isExpired = reservation.status === 'ACTIVE' && secondsLeft <= 0;
  const isCompleted = reservation.status === 'COMPLETED';
  const progress = Math.max(0, Math.min(1, secondsLeft / TOTAL_HOLD_SECONDS));
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);
  const otpDigits = reservation.pickupOtp.padEnd(4, '0').slice(0, 4).split('');
  const mapsUrl = buildOsmWalkingDirectionsUrl(null, {
    lat: reservation.latitude,
    lng: reservation.longitude,
  });

  return (
    <div className="min-h-screen bg-surface-ground pb-10">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Top Status Header (Matches Screen 4 Reference) */}
      <header className="bg-surface-card border-b border-outline-subtle px-4 py-3.5">
        <div className="max-w-md mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-7 h-7 rounded-full bg-primary text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h1 className="font-headline text-[16px] font-extrabold text-on-surface leading-tight truncate">
                {isCompleted ? 'Order Completed' : 'Cart Hold Confirmed'}
              </h1>
              <p className="text-xs text-on-surface-muted truncate">{reservation.cartName}</p>
            </div>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
              isExpired || reservation.status === 'CANCELLED'
                ? 'bg-crisp-red-container text-crisp-red'
                : 'bg-fresh-leaf-green-container text-primary'
            }`}
          >
            {isCompleted
              ? 'Completed'
              : isExpired
                ? 'Expired'
                : reservation.status === 'CANCELLED'
                  ? 'Cancelled'
                  : 'Reserved'}
          </span>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 pt-6 space-y-5">
        {/* Giant Circular Countdown Ring (Matches Screen 4 Reference) */}
        <div className="flex justify-center py-1">
          <div className="relative w-44 h-44 flex items-center justify-center">
            <svg className="w-44 h-44 -rotate-90" viewBox="0 0 160 160" aria-hidden="true">
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="#FFFFFF"
                stroke="#E2E8F0"
                strokeWidth="12"
              />
              <circle
                cx="80"
                cy="80"
                r={radius}
                fill="none"
                stroke={isCompleted ? '#16A34A' : '#EA580C'}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{transition: 'stroke-dashoffset 600ms linear'}}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-headline text-[34px] font-extrabold text-on-surface leading-none tabular-nums">
                {formatCountdown(secondsLeft)}
              </span>
              <span className="text-xs font-semibold text-on-surface-muted mt-1.5">
                {isCompleted ? 'picked up' : 'left to pick up'}
              </span>
            </div>
          </div>
        </div>

        {/* 4 Individual Pickup OTP Boxes */}
        <section className="bg-surface-card border border-primary/50 rounded-2xl p-5 shadow-sm text-center space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-on-surface-muted">
            Show Pickup OTP at Cart
          </p>
          <div className="grid grid-cols-4 gap-2.5">
            {otpDigits.map((digit, idx) => (
              <div
                key={idx}
                className="h-16 rounded-2xl bg-fresh-leaf-green-tint border-2 border-primary flex items-center justify-center font-headline text-3xl font-extrabold text-primary tabular-nums"
              >
                {digit}
              </div>
            ))}
          </div>
        </section>

        {/* Order Summary Card with FruitThumb + Amber Note */}
        <section className="bg-surface-card border border-outline-subtle rounded-2xl p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-3">
            <FruitThumb
              fruitKey={reservation.fruitKey}
              alt={reservation.fruitName}
              className="w-12 h-12 rounded-xl shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="font-headline text-[15px] font-extrabold text-on-surface truncate">
                {reservation.fruitName}
              </p>
              <p className="text-xs font-medium text-on-surface-muted tabular-nums">
                {reservation.qtyKg} kg · ₹{reservation.agreedPricePerKg}/kg agreed
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-semibold text-on-surface-muted">Total</p>
              <p className="font-price text-[20px] font-extrabold text-primary tabular-nums leading-tight">
                ₹{reservation.totalAmount}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-mango-amber-container/75 border border-mango-amber/40 px-3 py-2 text-xs font-semibold text-on-mango-amber-container text-center">
            Inspect fruit &amp; pay via UPI / Cash at the cart.
          </div>
        </section>

        {/* Actions */}
        <div className="space-y-3 pt-1">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer"
            className="w-full min-h-14 rounded-2xl bg-primary text-on-primary font-headline text-[15px] font-extrabold inline-flex items-center justify-center gap-2 hover:bg-fresh-leaf-green shadow-sm"
          >
            <Navigation className="w-4 h-4" />
            <span>Open Walking Directions (Free OSM)</span>
          </a>

          {reservation.status === 'ACTIVE' && !isExpired ? (
            <button
              type="button"
              onClick={() => void handleCancel()}
              className="w-full py-2 text-center text-sm font-bold text-crisp-red hover:underline cursor-pointer"
            >
              Cancel Hold
            </button>
          ) : (
            <Link
              href="/buyer"
              className="block w-full py-2 text-center text-sm font-bold text-primary hover:underline"
            >
              Back to Live Map
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}
