'use client';

import Link from 'next/link';
import {useParams, useRouter} from 'next/navigation';
import {useCallback, useEffect, useState} from 'react';
import {
  ArrowLeft,
  Minus,
  Plus,
  ShoppingBag,
  Zap,
} from 'lucide-react';
import {createOffer, createReservation, fetchCartById} from '@/lib/api';
import {
  generateDemoOtp,
  loadDemoState,
  saveDemoState,
  subscribeDemoState,
  type DemoOffer,
  type DemoReservation,
} from '@/lib/demoStore';
import {DEFAULT_MAP_CENTER, haversineMeters, MOCK_CARTS} from '@/lib/mockCarts';
import {subscribeVendorLocations} from '@/lib/liveLocation';
import {getSupabaseClient} from '@/lib/supabase';
import type {NearbyCart, NearbyListing} from '@/lib/types';
import {FruitThumb} from '@/components/FruitThumb';
import {RoleGuard} from '@/components/RoleGuard';
import {ToastBanner, type ToastMessage} from '@/components/Toast';

const SESSION_KEY = 'smartcart_auth_session';

function getAuthToken(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return (JSON.parse(raw) as {token?: string | null}).token ?? null;
  } catch {
    return null;
  }
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, seconds);
  return `${Math.floor(safe / 60)}:${(safe % 60).toString().padStart(2, '0')}`;
}

export default function BuyerCartDetailPage() {
  return (
    <RoleGuard requiredRole="BUYER">
      <BuyerCartDetailInner />
    </RoleGuard>
  );
}

function BuyerCartDetailInner() {
  const params = useParams<{id: string}>();
  const router = useRouter();
  const cartId = params?.id ?? '';

  const [cart, setCart] = useState<NearbyCart | null>(null);
  const [dataSource, setDataSource] = useState<'postgis' | 'preview'>('preview');
  const [selectedListingId, setSelectedListingId] = useState<string>('');
  const [qtyKg, setQtyKg] = useState(1);
  const [flashSecondsLeft, setFlashSecondsLeft] = useState(28 * 60 + 40);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    setToast({id: `${Date.now()}`, text, tone});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadCart = useCallback(async () => {
    if (!cartId) return;
    try {
      const res = await fetchCartById(cartId, DEFAULT_MAP_CENTER);
      setCart(res.cart);
      setDataSource('postgis');
      setSelectedListingId((prev) => prev || res.cart.listings[0]?.id || '');
      if (res.cart.flashExpiresAt) {
        const diff = Math.round((new Date(res.cart.flashExpiresAt).getTime() - Date.now()) / 1000);
        if (diff > 0) setFlashSecondsLeft(diff);
      }
    } catch {
      const state = loadDemoState();
      const found = MOCK_CARTS.find((c) => c.id === cartId) ?? MOCK_CARTS[0];
      const isVendorMock = found.id === 'mock-cart-1';
      const listings = isVendorMock ? state.vendorListings : found.listings;
      const lat = isVendorMock ? state.vendorCoords.lat : found.latitude;
      const lng = isVendorMock ? state.vendorCoords.lng : found.longitude;
      const mapped: NearbyCart = {
        id: found.id,
        vendorId: found.vendorId,
        name: found.name,
        locationLabel: found.locationLabel,
        latitude: lat,
        longitude: lng,
        isOpen: isVendorMock ? state.vendorCartOpen : found.isOpen,
        isFlashDeal: isVendorMock ? state.vendorCartFlash : found.isFlashDeal,
        flashExpiresAt: null,
        distanceMeters: haversineMeters(DEFAULT_MAP_CENTER.lat, DEFAULT_MAP_CENTER.lng, lat, lng),
        minPricePerKg: listings.length > 0 ? Math.min(...listings.map((l) => l.pricePerKg)) : null,
        listingCount: listings.length,
        listings,
      };
      setCart(mapped);
      setDataSource('preview');
      setSelectedListingId((prev) => prev || listings[0]?.id || '');
    }
  }, [cartId]);

  useEffect(() => {
    void loadCart();
    const unsubDemo = subscribeDemoState(() => {
      if (dataSource === 'preview') void loadCart();
    });
    const unsubLive = subscribeVendorLocations({
      onLocation: (msg) => {
        if (msg.cartId === cartId || (cartId === 'mock-cart-1' && msg.cartId === 'mock-cart-1')) {
          setCart((prev) =>
            prev
              ? {
                  ...prev,
                  isOpen: msg.isOpen,
                  isFlashDeal: msg.isFlashDeal,
                  listings: msg.listings,
                  listingCount: msg.listings.length,
                }
              : prev,
          );
        }
      },
      onOffline: () => undefined,
    });
    const supabase = getSupabaseClient();
    const channel = supabase
      ? supabase
          .channel(`cart-detail-${cartId}`)
          .on(
            'postgres_changes',
            {event: '*', schema: 'public', table: 'listings'},
            () => void loadCart(),
          )
          .subscribe()
      : null;

    return () => {
      unsubDemo();
      unsubLive();
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [cartId, dataSource, loadCart]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setFlashSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  if (!cart) {
    return (
      <main className="min-h-screen bg-surface-ground flex items-center justify-center p-6">
        <p className="text-sm font-semibold text-on-surface-muted">Loading pushcart stock…</p>
      </main>
    );
  }

  const selected: NearbyListing | undefined =
    cart.listings.find((l) => l.id === selectedListingId) ?? cart.listings[0];
  const walkMin = Math.max(1, Math.round(cart.distanceMeters / 80));
  const distKm = (cart.distanceMeters / 1000).toFixed(1);

  // Compute preset counter-offers strictly from public listed price (never expose vendor's floor/cost price)
  const offer12 = selected ? Math.max(1, Math.round(selected.pricePerKg * 0.88)) : 0;
  const offer20 = selected ? Math.max(1, Math.round(selected.pricePerKg * 0.8)) : 0;

  const handleReserve = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const token = getAuthToken();
      if (token && dataSource === 'postgis') {
        const res = (await createReservation(
          {listingId: selected.id, qtyKg},
          token,
        )) as {reservation?: {id: string; pickupOtp: string; totalAmount: number; expiresAt: string}};
        if (res.reservation) {
          const state = loadDemoState();
          saveDemoState({
            ...state,
            activeReservation: {
              id: res.reservation.id,
              cartId: cart.id,
              cartName: cart.name,
              locationLabel: cart.locationLabel,
              latitude: cart.latitude,
              longitude: cart.longitude,
              listingId: selected.id,
              fruitKey: selected.fruitKey,
              fruitName: selected.name,
              qtyKg,
              agreedPricePerKg: selected.pricePerKg,
              totalAmount: res.reservation.totalAmount,
              pickupOtp: res.reservation.pickupOtp,
              status: 'ACTIVE',
              expiresAt: res.reservation.expiresAt,
              createdAt: new Date().toISOString(),
            },
          });
        }
      } else {
        const state = loadDemoState();
        const updatedListings = state.vendorListings.map((l) =>
          l.id === selected.id ? {...l, stockKg: Math.max(0, l.stockKg - qtyKg)} : l,
        );
        const reservation: DemoReservation = {
          id: `demo-res-${Date.now()}`,
          cartId: cart.id,
          cartName: cart.name,
          locationLabel: cart.locationLabel,
          latitude: cart.latitude,
          longitude: cart.longitude,
          listingId: selected.id,
          fruitKey: selected.fruitKey,
          fruitName: selected.name,
          qtyKg,
          agreedPricePerKg: selected.pricePerKg,
          totalAmount: Math.round(qtyKg * selected.pricePerKg),
          pickupOtp: generateDemoOtp(),
          status: 'ACTIVE',
          expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          createdAt: new Date().toISOString(),
        };
        saveDemoState({
          ...state,
          vendorListings: updatedListings,
          activeReservation: reservation,
        });
      }
      router.push('/buyer/reservation');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reserve batch.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickOffer = async (offeredPricePerKg: number, pctLabel: string) => {
    if (!selected) return;
    setBusy(true);
    try {
      const token = getAuthToken();
      if (token && dataSource === 'postgis') {
        await createOffer({listingId: selected.id, qtyKg, offeredPricePerKg}, token);
      } else {
        const state = loadDemoState();
        const offer: DemoOffer = {
          id: `demo-offer-${Date.now()}`,
          cartId: cart.id,
          cartName: cart.name,
          listingId: selected.id,
          fruitKey: selected.fruitKey,
          fruitName: selected.name,
          qtyKg,
          listedPricePerKg: selected.pricePerKg,
          offeredPricePerKg,
          status: 'PENDING',
          expiresAt: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
          createdAt: new Date().toISOString(),
        };
        saveDemoState({
          ...state,
          offers: [offer, ...state.offers.filter((o) => o.status === 'PENDING')],
        });
      }
      showToast(
        `Offer sent: ${qtyKg} kg ${selected.name} at ₹${offeredPricePerKg}/kg (${pctLabel}). Vendor alerted!`,
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send offer.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-ground pb-[230px]">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Top Cart Header (Matches Screen 3 Reference) */}
      <header className="sticky top-0 z-20 bg-surface-card border-b border-outline-subtle px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <Link
            href="/buyer"
            aria-label="Back to map"
            className="w-10 h-10 rounded-full hover:bg-surface-subtle flex items-center justify-center shrink-0"
          >
            <ArrowLeft className="w-5 h-5 text-on-surface" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-headline text-[16px] font-extrabold text-on-surface truncate">
              {cart.name}
            </h1>
            <p className="text-xs font-medium text-on-surface-muted tabular-nums">
              {distKm} km · {walkMin} min walk ·{' '}
              <span className="text-primary font-bold">• Open Now</span>
            </p>
          </div>
        </div>
      </header>

      {/* Flash Clearance Active Banner */}
      {cart.isFlashDeal && (
        <div className="bg-flash-deal-coral-container border-b border-flash-deal-coral/30 px-4 py-2.5">
          <div className="max-w-lg mx-auto flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-on-flash-deal-coral-container">
              <Zap className="w-4 h-4 text-flash-deal-coral fill-flash-deal-coral" />
              Flash Clearance Active
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-surface-card border border-flash-deal-coral/40 text-xs font-extrabold text-on-flash-deal-coral-container tabular-nums">
              {formatTimer(flashSecondsLeft)} left
            </span>
          </div>
        </div>
      )}

      {/* Selectable Fruit Row Cards */}
      <main className="max-w-lg mx-auto px-4 py-4 space-y-3">
        {cart.listings.map((item) => {
          const isSelected = selected?.id === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setSelectedListingId(item.id);
                setQtyKg(1);
              }}
              className={`w-full text-left bg-surface-card rounded-2xl p-3.5 shadow-sm flex items-center gap-3.5 transition-all cursor-pointer ${
                isSelected
                  ? 'border-2 border-primary'
                  : 'border border-outline-subtle hover:border-primary/40'
              }`}
            >
              <FruitThumb
                fruitKey={item.fruitKey}
                alt={item.name}
                className="w-16 h-16 rounded-2xl shrink-0"
              />
              <div className="flex-1 min-w-0">
                <h2 className="font-headline text-[16px] font-extrabold text-on-surface truncate">
                  {item.name}
                </h2>
                <p className="text-xs font-medium text-on-surface-muted mt-0.5 tabular-nums">
                  {item.stockKg} kg remaining
                </p>
              </div>
              <div className="text-right shrink-0">
                {item.originalPricePerKg && item.originalPricePerKg > item.pricePerKg && (
                  <p className="text-xs line-through text-on-surface-muted tabular-nums">
                    ₹{item.originalPricePerKg}/kg
                  </p>
                )}
                <p className="font-price text-[20px] font-extrabold text-primary tabular-nums leading-tight">
                  ₹{item.pricePerKg}/kg
                </p>
              </div>
            </button>
          );
        })}
      </main>

      {/* Sticky Bottom Action Dock (Matches Screen 3 Reference) */}
      {selected && (
        <div className="fixed bottom-0 left-0 right-0 z-30 bg-surface-card border-t border-outline-subtle shadow-[0_-6px_24px_rgba(15,23,42,0.08)] px-4 pt-3.5 pb-4">
          <div className="max-w-lg mx-auto space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
                  Selected Fruit
                </p>
                <p className="font-headline text-[15px] font-extrabold text-on-surface truncate">
                  {selected.name}
                </p>
              </div>

              <div className="flex items-center gap-1 bg-surface-subtle p-1 rounded-xl shrink-0">
                <button
                  type="button"
                  aria-label="Decrease kg"
                  onClick={() => setQtyKg((q) => Math.max(1, q - 1))}
                  className="w-10 h-10 rounded-lg bg-surface-card border border-outline-subtle flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="min-w-12 text-center font-headline text-sm font-extrabold text-on-surface tabular-nums">
                  {qtyKg} kg
                </span>
                <button
                  type="button"
                  aria-label="Increase kg"
                  onClick={() => setQtyKg((q) => Math.min(Math.max(1, Math.floor(selected.stockKg)), q + 1))}
                  className="w-10 h-10 rounded-lg bg-fresh-leaf-green-container border border-primary text-primary flex items-center justify-center cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={busy || selected.stockKg <= 0}
              onClick={() => void handleReserve()}
              className="w-full min-h-13 rounded-xl bg-primary text-on-primary font-headline text-[15px] font-extrabold inline-flex items-center justify-center gap-2 hover:bg-fresh-leaf-green shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Reserve at ₹{selected.pricePerKg}/kg</span>
            </button>

            <div className="space-y-2">
              <p className="text-center text-[11px] font-bold text-on-surface-muted">
                Make a Quick Offer (1-Tap, No Chat)
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleQuickOffer(offer12, '−12%')}
                  className="min-h-11 rounded-xl bg-mango-amber-container border border-mango-amber text-on-mango-amber-container font-headline text-xs font-extrabold cursor-pointer hover:bg-mango-amber/30 tabular-nums"
                >
                  Offer ₹{offer12}/kg (−12%)
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleQuickOffer(offer20, '−20%')}
                  className="min-h-11 rounded-xl bg-mango-amber-container border border-mango-amber text-on-mango-amber-container font-headline text-xs font-extrabold cursor-pointer hover:bg-mango-amber/30 tabular-nums"
                >
                  Offer ₹{offer20}/kg (−20%)
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
