'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Flame,
  LocateFixed,
  Lock,
  LogOut,
  MapPin,
  Navigation,
  Search,
  Ticket,
  X,
} from 'lucide-react';
import {clearAuthSession} from './RoleGuard';
import {fetchNearbyCarts} from '@/lib/api';
import {loadDemoState, subscribeDemoState} from '@/lib/demoStore';
import {
  buildOsmWalkingDirectionsUrl,
  subscribeVendorLocations,
  type VendorLocationBroadcast,
} from '@/lib/liveLocation';
import {buildLocalPreviewCartsNear} from '@/lib/localDemoCarts';
import {DEFAULT_MAP_CENTER, filterMockCartsNearby, haversineMeters} from '@/lib/mockCarts';
import {getSupabaseClient} from '@/lib/supabase';
import type {NearbyCart} from '@/lib/types';
import {ToastBanner, type ToastMessage} from './Toast';

const LiveCartMap = dynamic(() => import('./LiveCartMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[320px] rounded-2xl border border-outline-subtle bg-surface-subtle flex items-center justify-center text-sm font-semibold text-on-surface-muted">
      Loading OpenStreetMap…
    </div>
  ),
});

function formatDistance(meters: number): string {
  return meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${Math.round(meters)} m`;
}

export function BuyerMapClient() {
  const router = useRouter();
  const [center, setCenter] = useState(DEFAULT_MAP_CENTER);
  // Buyer's GPS stays strictly LOCAL on this phone — NEVER uploaded or broadcast to sellers.
  const [privateBuyerPos, setPrivateBuyerPos] = useState<{lat: number; lng: number} | null>(null);
  const [trackingPrivateGps, setTrackingPrivateGps] = useState(false);
  const [showRouteLine, setShowRouteLine] = useState(false);
  const [livePingBanner, setLivePingBanner] = useState<string | null>(null);
  const [radiusMeters, setRadiusMeters] = useState<number>(2000);
  const [localPreviewActive, setLocalPreviewActive] = useState(false);
  const [flashOnly, setFlashOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [carts, setCarts] = useState<NearbyCart[]>([]);
  const [selectedCartId, setSelectedCartId] = useState<string | null>(null);
  const [dataSource, setDataSource] = useState<'postgis' | 'preview'>('preview');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [hasActiveHold, setHasActiveHold] = useState(false);

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    setToast({id: `${Date.now()}`, text, tone});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(id);
  }, [toast]);

  const loadCarts = useCallback(async () => {
    if (localPreviewActive && privateBuyerPos) {
      const localCarts = buildLocalPreviewCartsNear(privateBuyerPos).filter(
        (c) => (!flashOnly || c.isFlashDeal) && c.distanceMeters <= radiusMeters,
      );
      setCarts(localCarts);
      setDataSource('preview');
      setSelectedCartId((prev) =>
        prev && localCarts.some((c) => c.id === prev) ? prev : localCarts[0]?.id ?? null,
      );
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await fetchNearbyCarts({
        lat: center.lat,
        lng: center.lng,
        radiusMeters,
        flashOnly,
      });
      setCarts(res.carts);
      setDataSource('postgis');
      setSelectedCartId((prev) =>
        prev && res.carts.some((c) => c.id === prev) ? prev : res.carts[0]?.id ?? null,
      );
      setHasActiveHold(loadDemoState().activeReservation?.status === 'ACTIVE');
    } catch {
      const state = loadDemoState();
      setHasActiveHold(state.activeReservation?.status === 'ACTIVE');
      const fallback = filterMockCartsNearby({
        lat: center.lat,
        lng: center.lng,
        radiusMeters,
        flashOnly,
        fruit: 'all',
      }).map((c) => {
        if (c.id !== 'mock-cart-1') return c;
        return {
          ...c,
          latitude: state.vendorCoords.lat,
          longitude: state.vendorCoords.lng,
          isFlashDeal: state.vendorCartFlash,
          isOpen: state.vendorCartOpen,
          listings: state.vendorListings,
          listingCount: state.vendorListings.length,
          minPricePerKg:
            state.vendorListings.length > 0
              ? Math.min(...state.vendorListings.map((l) => l.pricePerKg))
              : null,
        };
      });
      setCarts(fallback);
      setDataSource('preview');
      setSelectedCartId((prev) =>
        prev && fallback.some((c) => c.id === prev) ? prev : fallback[0]?.id ?? null,
      );
    } finally {
      setLoading(false);
    }
  }, [center.lat, center.lng, flashOnly, localPreviewActive, privateBuyerPos, radiusMeters]);

  useEffect(() => {
    void loadCarts();
  }, [loadCarts]);

  // Zero-refresh Realtime sync (Supabase Realtime on `listings` + local BroadcastChannel)
  useEffect(() => {
    const unsubDemo = subscribeDemoState((state) => {
      setHasActiveHold(state.activeReservation?.status === 'ACTIVE');
      if (dataSource === 'preview') void loadCarts();
    });

    // One-way Supabase Realtime Broadcast listener (Vendor -> Buyer ONLY)
    const unsubLive = subscribeVendorLocations({
      onLocation: (msg: VendorLocationBroadcast) => {
        setCarts((prev) => {
          const origin = privateBuyerPos ?? center;
          const dist = haversineMeters(origin.lat, origin.lng, msg.lat, msg.lng);
          const minPrice =
            msg.listings.length > 0
              ? Math.min(...msg.listings.map((l) => l.pricePerKg))
              : null;
          const updatedCart: NearbyCart = {
            id: msg.cartId,
            vendorId: msg.vendorId,
            name: msg.name,
            locationLabel: msg.locationLabel || 'Live Cart',
            latitude: msg.lat,
            longitude: msg.lng,
            isOpen: msg.isOpen,
            isFlashDeal: msg.isFlashDeal,
            flashExpiresAt: null,
            distanceMeters: dist,
            minPricePerKg: minPrice,
            listingCount: msg.listings.length,
            listings: msg.listings,
          };

          const existingIdx = prev.findIndex((c) => c.id === msg.cartId);
          if (!msg.isOpen) {
            return existingIdx >= 0 ? prev.filter((c) => c.id !== msg.cartId) : prev;
          }
          if (existingIdx >= 0) {
            const copy = [...prev];
            copy[existingIdx] = updatedCart;
            return copy.sort((a, b) => a.distanceMeters - b.distanceMeters);
          }
          return [updatedCart, ...prev].sort((a, b) => a.distanceMeters - b.distanceMeters);
        });
        setLivePingBanner(`${msg.name} is live with fresh stock`);
      },
      onOffline: ({cartId}) => {
        setCarts((prev) => prev.filter((c) => c.id !== cartId));
      },
    });

    const supabase = getSupabaseClient();
    const channel = supabase
      ? supabase
          .channel('buyer-home-listings')
          .on(
            'postgres_changes',
            {event: '*', schema: 'public', table: 'listings'},
            () => void loadCarts(),
          )
          .subscribe()
      : null;

    return () => {
      unsubDemo();
      unsubLive();
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [center, dataSource, loadCarts, privateBuyerPos]);

  const filteredCarts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return carts
      .filter((cart) => cart.distanceMeters <= radiusMeters)
      .filter((cart) => !flashOnly || cart.isFlashDeal)
      .filter(
        (cart) =>
          !q ||
          cart.name.toLowerCase().includes(q) ||
          cart.locationLabel.toLowerCase().includes(q) ||
          cart.listings.some(
            (l) => l.name.toLowerCase().includes(q) || l.fruitKey.toLowerCase().includes(q),
          ),
      );
  }, [carts, flashOnly, radiusMeters, searchQuery]);

  // Silently center on the buyer's real live GPS on load if permission is already granted (stays 100% local)
  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextPos = {lat: pos.coords.latitude, lng: pos.coords.longitude};
        setPrivateBuyerPos(nextPos);
        setCenter(nextPos);
      },
      () => undefined,
      {enableHighAccuracy: true, maximumAge: 30000, timeout: 6000},
    );
  }, []);

  // Private on-device GPS watch — NEVER transmitted to any server or seller.
  useEffect(() => {
    if (!trackingPrivateGps || !('geolocation' in navigator)) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextPos = {lat: pos.coords.latitude, lng: pos.coords.longitude};
        setPrivateBuyerPos(nextPos);
        setCenter(nextPos);
      },
      () => {
        setTrackingPrivateGps(false);
        showToast('Location permission denied — map stays on default location.', 'warning');
      },
      {enableHighAccuracy: true, maximumAge: 5000, timeout: 10000},
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [trackingPrivateGps, showToast]);

  const handleSpawnLocalPreviewCarts = () => {
    const origin = privateBuyerPos ?? center;
    setLocalPreviewActive(true);
    const localCarts = buildLocalPreviewCartsNear(origin).filter(
      (c) => (!flashOnly || c.isFlashDeal) && c.distanceMeters <= radiusMeters,
    );
    setCarts(localCarts);
    setSelectedCartId(localCarts[0]?.id ?? null);
    setShowRouteLine(Boolean(privateBuyerPos));
    setDataSource('preview');
    showToast('Added preview pushcarts around your live location (private on-device).', 'success');
  };

  const handleUseMyGps = () => {
    if (!('geolocation' in navigator)) {
      showToast('Geolocation is unavailable in this browser.', 'warning');
      return;
    }
    if (trackingPrivateGps) {
      setTrackingPrivateGps(false);
      setShowRouteLine(false);
      showToast('Private GPS tracking paused.', 'info');
      return;
    }
    setTrackingPrivateGps(true);
    setShowRouteLine(true);
    showToast('Showing your private location on this phone only (never shared with sellers).', 'success');
  };

  const selectedCart = filteredCarts.find((c) => c.id === selectedCartId) ?? null;

  return (
    <div className="min-h-screen bg-surface-ground pb-24">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Top Search Bar + Filter Pills (Matches Screen 2 Reference) */}
      <header className="sticky top-0 z-20 bg-surface-card border-b border-outline-subtle px-4 pt-3 pb-3">
        <div className="max-w-5xl mx-auto space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="flex-1 min-h-12 px-3.5 rounded-full bg-surface-ground border border-outline-subtle flex items-center gap-2 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
              <Search className="w-4 h-4 text-on-surface-muted shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Mango, Banana, Apple..."
                aria-label="Search fruits or pushcarts"
                className="flex-1 bg-transparent text-sm font-medium text-on-surface placeholder:text-on-surface-muted focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery('')}
                  className="p-0.5 text-on-surface-muted hover:text-on-surface cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleUseMyGps}
              aria-label="Use my GPS location"
              className="w-12 h-12 rounded-full bg-fresh-leaf-green-container text-primary border border-primary/25 flex items-center justify-center shrink-0 hover:bg-primary hover:text-white transition-colors cursor-pointer"
            >
              <LocateFixed className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => {
                setFlashOnly(false);
                setRadiusMeters(1000);
              }}
              className={`min-h-10 px-4 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
                radiusMeters === 1000
                  ? 'bg-primary text-on-primary border-primary shadow-xs'
                  : 'bg-surface-card border-outline-subtle text-on-surface'
              }`}
            >
              Under 1 km
            </button>

            <button
              type="button"
              onClick={() => setRadiusMeters(2000)}
              className={`min-h-10 px-4 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
                radiusMeters === 2000
                  ? 'bg-primary text-on-primary border-primary shadow-xs'
                  : 'bg-surface-card border-outline-subtle text-on-surface'
              }`}
            >
              Under 2 km
            </button>

            <button
              type="button"
              onClick={() => setRadiusMeters(5000)}
              className={`min-h-10 px-4 rounded-full text-xs font-bold whitespace-nowrap cursor-pointer border transition-colors ${
                radiusMeters === 5000
                  ? 'bg-primary text-on-primary border-primary shadow-xs'
                  : 'bg-surface-card border-outline-subtle text-on-surface'
              }`}
            >
              Under 5 km
            </button>

            <button
              type="button"
              onClick={() => setFlashOnly((prev) => !prev)}
              aria-pressed={flashOnly}
              className={`min-h-10 px-4 rounded-full text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-colors border ${
                flashOnly
                  ? 'bg-flash-deal-coral text-white border-flash-deal-coral shadow-xs'
                  : 'bg-flash-deal-coral-container text-on-flash-deal-coral-container border-flash-deal-coral/40'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Flash Deals</span>
            </button>

            <span
              className={`ml-auto px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                dataSource === 'postgis'
                  ? 'bg-fresh-leaf-green-container text-primary'
                  : 'bg-mango-amber-container text-on-mango-amber-container'
              }`}
            >
              {localPreviewActive
                ? 'Local Near Me'
                : dataSource === 'postgis'
                  ? 'Live PostGIS'
                  : 'Preview'}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-3 space-y-4 lg:grid lg:grid-cols-12 lg:gap-5 lg:space-y-0">
        {/* Live Leaflet + OpenStreetMap */}
        <div className="lg:col-span-7 space-y-2.5">
          {/* Privacy assurance pill + live vendor status */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-primary bg-fresh-leaf-green-tint border border-fresh-leaf-green-container px-2.5 py-1 rounded-full">
              <Lock className="w-3 h-3" />
              Your location stays private on your phone
            </span>
            {livePingBanner && (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-on-flash-deal-coral-container bg-flash-deal-coral-container px-2.5 py-1 rounded-full">
                <span className="w-2 h-2 rounded-full bg-flash-deal-coral animate-pulse" />
                {livePingBanner}
              </span>
            )}
          </div>

          <LiveCartMap
            center={center}
            radiusMeters={radiusMeters}
            carts={filteredCarts}
            selectedCartId={selectedCartId}
            onSelectCart={(id) => {
              setSelectedCartId(id);
            }}
            buyerPosition={privateBuyerPos}
            showRouteLine={showRouteLine}
            heightClassName="h-[310px] sm:h-[380px] lg:h-[calc(100vh-230px)] lg:sticky lg:top-[132px]"
          />

          {/* Free On-Device Walking Navigation Bar (OSM / OSRM Foot — No API Key) */}
          {selectedCart && (
            <div className="rounded-2xl bg-surface-card border border-outline-subtle px-3.5 py-2.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-on-surface truncate">
                  {selectedCart.name}
                </p>
                <p className="text-[11px] font-medium text-on-surface-muted tabular-nums">
                  {formatDistance(selectedCart.distanceMeters)} · ~
                  {Math.max(1, Math.round(selectedCart.distanceMeters / 80))} min walk
                  {privateBuyerPos ? ' · route shown on map' : ' · tap GPS to show your dot'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {privateBuyerPos && (
                  <button
                    type="button"
                    onClick={() => setShowRouteLine((prev) => !prev)}
                    className={`min-h-9 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                      showRouteLine
                        ? 'bg-fresh-leaf-green-container border-primary text-primary'
                        : 'bg-surface-ground border-outline-subtle text-on-surface'
                    }`}
                  >
                    {showRouteLine ? 'Hide Line' : 'Show Line'}
                  </button>
                )}
                <a
                  href={buildOsmWalkingDirectionsUrl(privateBuyerPos, {
                    lat: selectedCart.latitude,
                    lng: selectedCart.longitude,
                  })}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-9 px-3.5 rounded-xl bg-primary text-white text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-fresh-leaf-green"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Navigate</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Bottom-Sheet Style Pushcart Cards (Matches Screen 2 Reference) */}
        <section
          aria-label="Pushcarts nearby"
          className="lg:col-span-5 space-y-3"
        >
          <div className="flex items-center justify-between px-0.5">
            <h1 className="font-headline text-[18px] font-extrabold text-on-surface">
              {loading ? 'Finding Carts…' : `${filteredCarts.length} Pushcarts Nearby`}
            </h1>
            <span className="text-xs font-bold text-primary">Live Stock</span>
          </div>

          {filteredCarts.length === 0 && !loading ? (
            <div className="bg-surface-card border border-outline-subtle rounded-2xl p-6 text-center space-y-3">
              <MapPin className="w-8 h-8 text-primary mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-on-surface">
                  No live pushcarts within {formatDistance(radiusMeters)} of your location
                </p>
                <p className="text-xs text-on-surface-muted">
                  Sellers appear here live as soon as they open the Vendor app near you and tap <strong>Go Live</strong>.
                </p>
              </div>
              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSpawnLocalPreviewCarts}
                  className="w-full min-h-11 px-4 rounded-xl bg-primary text-white text-xs font-extrabold hover:bg-fresh-leaf-green cursor-pointer"
                >
                  Drop Demo Carts Near My Location
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLocalPreviewActive(false);
                    setPrivateBuyerPos(null);
                    setCenter(DEFAULT_MAP_CENTER);
                    setRadiusMeters(2000);
                  }}
                  className="w-full min-h-10 px-4 rounded-xl bg-surface-subtle text-on-surface text-xs font-bold hover:bg-outline-subtle cursor-pointer"
                >
                  View Hyderabad Seeded Carts
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCarts.map((cart, idx) => {
                const walkMin = Math.max(1, Math.round(cart.distanceMeters / 80));
                const isPrimaryCard = idx === 0 || cart.id === selectedCartId;

                return (
                  <article
                    key={cart.id}
                    onClick={() => setSelectedCartId(cart.id)}
                    className={`bg-surface-card rounded-2xl p-4 shadow-sm space-y-3 transition-all cursor-pointer ${
                      cart.id === selectedCartId
                        ? 'border-2 border-primary'
                        : 'border border-outline-subtle hover:border-primary/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="font-headline text-[16px] font-extrabold text-on-surface leading-snug">
                          {cart.name}
                        </h2>
                        <p className="text-xs font-medium text-on-surface-muted mt-0.5 tabular-nums">
                          {formatDistance(cart.distanceMeters)} away · {walkMin} min walk
                        </p>
                      </div>
                      {cart.isFlashDeal ? (
                        <span className="px-2.5 py-1 rounded-full bg-flash-deal-coral-container text-on-flash-deal-coral-container text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                          <Flame className="w-3 h-3 fill-flash-deal-coral text-flash-deal-coral" />
                          Flash Deal
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-fresh-leaf-green-container text-primary text-[11px] font-bold shrink-0 whitespace-nowrap">
                          Open Now
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {cart.listings.slice(0, 3).map((item) => (
                        <span
                          key={item.id}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums ${
                            cart.isFlashDeal
                              ? 'bg-flash-deal-coral-container/60 text-on-flash-deal-coral-container'
                              : 'bg-surface-subtle text-on-surface'
                          }`}
                        >
                          {item.name.split(' ').slice(-1)[0]} {item.stockKg}kg · ₹{item.pricePerKg}/kg
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/buyer/cart/${cart.id}`);
                      }}
                      className={`w-full min-h-12 rounded-xl font-headline text-sm font-extrabold transition-colors cursor-pointer ${
                        isPrimaryCard
                          ? 'bg-primary text-on-primary hover:bg-fresh-leaf-green shadow-xs'
                          : 'bg-surface-card border-2 border-outline-subtle text-on-surface hover:border-primary hover:text-primary'
                      }`}
                    >
                      View Cart
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Buyer-Only Navigation Dock (No Vendor controls or links) */}
      <nav
        aria-label="Buyer navigation"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-1.5rem)] bg-surface-card/95 backdrop-blur-md border border-outline-subtle rounded-full shadow-lg p-1 flex items-center gap-0.5"
      >
        <Link
          href="/buyer"
          className="min-h-10 px-3.5 rounded-full bg-primary text-on-primary text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Map</span>
        </Link>
        {hasActiveHold && (
          <Link
            href="/buyer/reservation"
            className="min-h-10 px-3 rounded-full text-on-surface-muted hover:bg-surface-subtle text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Ticket className="w-3.5 h-3.5 text-primary" />
            <span>My OTP</span>
          </Link>
        )}
        <button
          type="button"
          onClick={() => {
            clearAuthSession();
            router.replace('/');
          }}
          className="min-h-10 px-3 rounded-full text-on-surface-muted hover:bg-crisp-red-container hover:text-crisp-red text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </nav>
    </div>
  );
}
