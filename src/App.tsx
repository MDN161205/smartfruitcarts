import {useEffect, useMemo, useState} from 'react';
import {
  BellRing,
  MapPin,
  Store,
  Ticket,
  UserRound,
  X,
} from 'lucide-react';
import {
  AppToast,
  BargainOffer,
  FruitItem,
  FruitKey,
  Language,
  Pushcart,
  Reservation,
  Screen,
  UserRole,
} from './types';
import {generateOtp, INITIAL_CARTS} from './data/seedData';
import {FRUIT_SHORT_NAMES} from './i18n';
import {OnboardingScreen} from './screens/OnboardingScreen';
import {BuyerMapScreen} from './screens/BuyerMapScreen';
import {BuyerCartDetailScreen} from './screens/BuyerCartDetailScreen';
import {BuyerReservationScreen} from './screens/BuyerReservationScreen';
import {VendorDashboardScreen} from './screens/VendorDashboardScreen';
import {VendorOfferAlertScreen} from './screens/VendorOfferAlertScreen';

const STORAGE_KEY = 'smartcart_state_v1';

interface PersistedState {
  language: Language;
  selectedRole: UserRole;
  phone: string;
  carts: Pushcart[];
  offers: BargainOffer[];
  reservation: Reservation | null;
}

function createDefaultOffer(): BargainOffer {
  return {
    id: 'offer-demo-1',
    cartId: 'cart-raju',
    cartName: 'Raju Fresh Fruits - Bus Stand',
    fruitId: 'raju-banana',
    fruitKey: 'banana',
    fruitName: 'Yelakki Banana',
    qtyKg: 5,
    listedPricePerKg: 40,
    offeredPricePerKg: 35,
    distanceKm: 0.6,
    secondsLeft: 4 * 60 + 30,
    totalSeconds: 6 * 60,
    status: 'pending',
    createdAt: Date.now(),
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (parsed && Array.isArray(parsed.carts) && parsed.carts.length > 0) {
        return {
          language: parsed.language ?? 'en',
          selectedRole: parsed.selectedRole ?? 'buyer',
          phone: parsed.phone ?? '',
          carts: parsed.carts,
          offers: Array.isArray(parsed.offers)
            ? parsed.offers
            : [createDefaultOffer()],
          reservation: parsed.reservation ?? null,
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  return {
    language: 'en',
    selectedRole: 'buyer',
    phone: '',
    carts: INITIAL_CARTS,
    offers: [createDefaultOffer()],
    reservation: null,
  };
}

export default function App() {
  const initial = useMemo(() => loadInitialState(), []);
  const [language, setLanguage] = useState<Language>(initial.language);
  const [selectedRole, setSelectedRole] = useState<UserRole>(
    initial.selectedRole,
  );
  const [phone, setPhone] = useState<string>(initial.phone);
  const [carts, setCarts] = useState<Pushcart[]>(initial.carts);
  const [offers, setOffers] = useState<BargainOffer[]>(initial.offers);
  const [reservation, setReservation] = useState<Reservation | null>(
    initial.reservation,
  );
  const [screen, setScreen] = useState<Screen>('onboarding');
  const [selectedCartId, setSelectedCartId] = useState<string>('cart-raju');
  const [toast, setToast] = useState<AppToast | null>(null);

  const showToast = (
    message: string,
    tone: AppToast['tone'] = 'info',
    actionLabel?: string,
    actionScreen?: Screen,
  ) => {
    setToast({
      id: `${Date.now()}-${Math.random()}`,
      message,
      tone,
      actionLabel,
      actionScreen,
    });
  };

  // Auto-dismiss toast after 5 seconds
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(id);
  }, [toast]);

  // Persist core data in localStorage
  useEffect(() => {
    try {
      const payload: PersistedState = {
        language,
        selectedRole,
        phone,
        carts,
        offers,
        reservation,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [language, selectedRole, phone, carts, offers, reservation]);

  // Live 1-second tick for Flash Clearance timers, Pending Offers, and 15-Min Pickup OTP
  useEffect(() => {
    const interval = window.setInterval(() => {
      setCarts((prev) =>
        prev.map((cart) =>
          cart.isFlashDeal && cart.flashSecondsLeft > 0
            ? {...cart, flashSecondsLeft: cart.flashSecondsLeft - 1}
            : cart,
        ),
      );
      setOffers((prev) =>
        prev.map((offer) => {
          if (offer.status !== 'pending') return offer;
          const next = Math.max(0, offer.secondsLeft - 1);
          return {
            ...offer,
            secondsLeft: next,
            status: next === 0 ? 'expired' : 'pending',
          };
        }),
      );
      setReservation((prev) => {
        if (!prev || prev.status !== 'active') return prev;
        const next = Math.max(0, prev.secondsLeft - 1);
        return {
          ...prev,
          secondsLeft: next,
          status: next === 0 ? 'expired' : 'active',
        };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const vendorCart =
    carts.find((c) => c.isManagedVendor) ?? carts[0];
  const activeCart =
    carts.find((c) => c.id === selectedCartId) ?? carts[0];
  const pendingOffers = offers.filter((o) => o.status === 'pending');
  const latestPendingOffer = pendingOffers[0] ?? offers[0] ?? createDefaultOffer();

  const handleContinueFromOnboarding = (role: UserRole) => {
    setSelectedRole(role);
    setScreen(role === 'buyer' ? 'buyer_map' : 'vendor_dashboard');
  };

  const handleSelectCart = (cartId: string) => {
    setSelectedCartId(cartId);
    setScreen('buyer_cart');
  };

  const handleReserve = (cart: Pushcart, item: FruitItem, qtyKg: number) => {
    setCarts((prev) =>
      prev.map((c) =>
        c.id !== cart.id
          ? c
          : {
              ...c,
              items: c.items.map((fi) =>
                fi.id === item.id
                  ? {...fi, stockKg: Math.max(0, fi.stockKg - qtyKg)}
                  : fi,
              ),
            },
      ),
    );

    const newReservation: Reservation = {
      id: `res-${Date.now()}`,
      cartId: cart.id,
      cartName: cart.name,
      walkMin: cart.walkMin,
      fruitId: item.id,
      fruitKey: item.key,
      fruitName: item.name,
      qtyKg,
      agreedPricePerKg: item.pricePerKg,
      otp: generateOtp(),
      secondsLeft: 14 * 60 + 52,
      totalSeconds: 15 * 60,
      status: 'active',
      createdAt: Date.now(),
    };
    setReservation(newReservation);
    setScreen('buyer_reservation');
    showToast(`Hold confirmed! Show OTP ${newReservation.otp} at ${cart.name}.`, 'success');
  };

  const handleSendOffer = (
    cart: Pushcart,
    item: FruitItem,
    qtyKg: number,
    offerPricePerKg: number,
  ) => {
    const newOffer: BargainOffer = {
      id: `offer-${Date.now()}`,
      cartId: cart.id,
      cartName: cart.name,
      fruitId: item.id,
      fruitKey: item.key,
      fruitName: item.name,
      qtyKg,
      listedPricePerKg: item.pricePerKg,
      offeredPricePerKg: offerPricePerKg,
      distanceKm: cart.distanceKm,
      secondsLeft: 4 * 60 + 30,
      totalSeconds: 5 * 60,
      status: 'pending',
      createdAt: Date.now(),
    };
    setOffers((prev) => [newOffer, ...prev.filter((o) => o.status === 'pending')]);
    showToast(
      `Offer sent: ${qtyKg} kg ${FRUIT_SHORT_NAMES[item.key][language]} at ₹${offerPricePerKg}/kg`,
      'warning',
      'Vendor Alert',
      'vendor_offer',
    );
  };

  const handleCancelHold = (reservationId: string) => {
    if (reservation && reservation.id === reservationId && reservation.status === 'active') {
      setCarts((prev) =>
        prev.map((c) =>
          c.id !== reservation.cartId
            ? c
            : {
                ...c,
                items: c.items.map((fi) =>
                  fi.id === reservation.fruitId
                    ? {...fi, stockKg: fi.stockKg + reservation.qtyKg}
                    : fi,
                ),
              },
        ),
      );
    }
    setReservation(null);
    setScreen('buyer_map');
    showToast('Hold cancelled and stock returned to the cart.', 'info');
  };

  const handleCycleLanguage = () => {
    setLanguage((prev) => (prev === 'te' ? 'en' : prev === 'en' ? 'hi' : 'te'));
  };

  const handleToggleVendorOpen = () => {
    setCarts((prev) =>
      prev.map((c) =>
        c.id === vendorCart.id ? {...c, isOpen: !c.isOpen} : c,
      ),
    );
    showToast(
      vendorCart.isOpen ? 'Your cart is now hidden from buyers.' : 'Your cart is live on the buyer map.',
      vendorCart.isOpen ? 'warning' : 'success',
    );
  };

  const handleToggleVendorFlash = () => {
    setCarts((prev) =>
      prev.map((c) =>
        c.id === vendorCart.id
          ? {
              ...c,
              isFlashDeal: !c.isFlashDeal,
              flashSecondsLeft: !c.isFlashDeal ? 28 * 60 + 40 : 0,
            }
          : c,
      ),
    );
  };

  const handleUpdateVendorStock = (fruitId: string, deltaKg: number) => {
    setCarts((prev) =>
      prev.map((c) =>
        c.id !== vendorCart.id
          ? c
          : {
              ...c,
              items: c.items.map((fi) =>
                fi.id === fruitId
                  ? {...fi, stockKg: Math.max(0, fi.stockKg + deltaKg)}
                  : fi,
              ),
            },
      ),
    );
  };

  const handleUpdateVendorPrice = (fruitId: string, nextPrice: number) => {
    setCarts((prev) =>
      prev.map((c) =>
        c.id !== vendorCart.id
          ? c
          : {
              ...c,
              items: c.items.map((fi) =>
                fi.id === fruitId
                  ? {
                      ...fi,
                      pricePerKg: Math.max(
                        fi.floorPricePerKg,
                        Math.min(fi.maxPricePerKg, nextPrice),
                      ),
                    }
                  : fi,
              ),
            },
      ),
    );
  };

  const handleVoiceApply = (
    fruitKey: FruitKey,
    stockKg: number,
    pricePerKg: number,
  ) => {
    setCarts((prev) =>
      prev.map((c) =>
        c.id !== vendorCart.id
          ? c
          : {
              ...c,
              items: c.items.map((fi) =>
                fi.key === fruitKey
                  ? {
                      ...fi,
                      stockKg: Math.max(0, stockKg),
                      pricePerKg: Math.max(
                        fi.floorPricePerKg,
                        Math.min(fi.maxPricePerKg, pricePerKg),
                      ),
                    }
                  : fi,
              ),
            },
      ),
    );
  };

  const handleAcceptOffer = (offerId: string) => {
    const offer = offers.find((o) => o.id === offerId);
    if (!offer) return;

    setOffers((prev) =>
      prev.map((o) => (o.id === offerId ? {...o, status: 'accepted'} : o)),
    );

    const targetCart = carts.find((c) => c.id === offer.cartId) ?? vendorCart;
    setCarts((prev) =>
      prev.map((c) =>
        c.id !== targetCart.id
          ? c
          : {
              ...c,
              items: c.items.map((fi) =>
                fi.id === offer.fruitId
                  ? {...fi, stockKg: Math.max(0, fi.stockKg - offer.qtyKg)}
                  : fi,
              ),
            },
      ),
    );

    const newReservation: Reservation = {
      id: `res-${Date.now()}`,
      cartId: targetCart.id,
      cartName: targetCart.name,
      walkMin: targetCart.walkMin,
      fruitId: offer.fruitId,
      fruitKey: offer.fruitKey,
      fruitName: offer.fruitName,
      qtyKg: offer.qtyKg,
      agreedPricePerKg: offer.offeredPricePerKg,
      otp: '4829',
      secondsLeft: 14 * 60 + 52,
      totalSeconds: 15 * 60,
      status: 'active',
      createdAt: Date.now(),
    };
    setReservation(newReservation);
    setScreen('buyer_reservation');
    showToast(
      `Offer accepted! Buyer pickup OTP ${newReservation.otp} is ready.`,
      'success',
    );
  };

  const handleRejectOffer = (offerId: string) => {
    setOffers((prev) =>
      prev.map((o) => (o.id === offerId ? {...o, status: 'rejected'} : o)),
    );
    setScreen('vendor_dashboard');
    showToast('Offer declined. Stock remains listed on the map.', 'info');
  };

  const handleOpenOfferAlert = () => {
    if (pendingOffers.length === 0) {
      setOffers([createDefaultOffer()]);
    }
    setScreen('vendor_offer');
  };

  return (
    <div className="min-h-screen bg-surface-ground text-on-surface relative">
      {/* Screen Router */}
      {screen === 'onboarding' && (
        <OnboardingScreen
          language={language}
          selectedRole={selectedRole}
          phone={phone}
          onLanguageChange={setLanguage}
          onRoleChange={setSelectedRole}
          onPhoneChange={setPhone}
          onContinue={handleContinueFromOnboarding}
        />
      )}

      {screen === 'buyer_map' && (
        <BuyerMapScreen
          language={language}
          carts={carts}
          onSelectCart={handleSelectCart}
        />
      )}

      {screen === 'buyer_cart' && (
        <BuyerCartDetailScreen
          language={language}
          cart={activeCart}
          onBack={() => setScreen('buyer_map')}
          onReserve={handleReserve}
          onSendOffer={handleSendOffer}
        />
      )}

      {screen === 'buyer_reservation' && reservation && (
        <BuyerReservationScreen
          language={language}
          reservation={reservation}
          cart={carts.find((c) => c.id === reservation.cartId)}
          onCancelHold={handleCancelHold}
          onBackToMap={() => setScreen('buyer_map')}
        />
      )}

      {screen === 'buyer_reservation' && !reservation && (
        <BuyerMapScreen
          language={language}
          carts={carts}
          onSelectCart={handleSelectCart}
        />
      )}

      {screen === 'vendor_dashboard' && (
        <VendorDashboardScreen
          language={language}
          cart={vendorCart}
          pendingOfferCount={pendingOffers.length}
          latestPendingOffer={pendingOffers[0]}
          onCycleLanguage={handleCycleLanguage}
          onToggleOpen={handleToggleVendorOpen}
          onToggleFlash={handleToggleVendorFlash}
          onUpdateStock={handleUpdateVendorStock}
          onUpdatePrice={handleUpdateVendorPrice}
          onVoiceApply={handleVoiceApply}
          onOpenOfferAlert={handleOpenOfferAlert}
        />
      )}

      {screen === 'vendor_offer' && (
        <VendorOfferAlertScreen
          language={language}
          offer={latestPendingOffer}
          onAccept={handleAcceptOffer}
          onReject={handleRejectOffer}
          onBackToDashboard={() => setScreen('vendor_dashboard')}
        />
      )}

      {/* Floating Feedback Toast */}
      {toast && (
        <div
          role="status"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-md pointer-events-auto"
        >
          <div
            className={`rounded-2xl px-4 py-3 shadow-lg border flex items-center justify-between gap-3 ${
              toast.tone === 'success'
                ? 'bg-on-fresh-leaf-green-container text-white border-primary'
                : toast.tone === 'warning'
                  ? 'bg-mango-amber-container text-on-mango-amber-container border-mango-amber'
                  : toast.tone === 'error'
                    ? 'bg-crisp-red-container text-on-crisp-red-container border-crisp-red'
                    : 'bg-on-surface text-white border-on-surface'
            }`}
          >
            <span className="text-sm font-semibold leading-snug">
              {toast.message}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {toast.actionLabel && toast.actionScreen && (
                <button
                  type="button"
                  onClick={() => {
                    const target = toast.actionScreen!;
                    setToast(null);
                    setScreen(target);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-white/95 text-on-surface text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToast(null)}
                className="p-1 opacity-80 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Compact Quick Switcher Dock (Hidden on Onboarding so screen matches Stitch 1:1) */}
      {screen !== 'onboarding' && (
        <nav
          aria-label="Switch SmartCart view"
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-1.5rem)] bg-surface-card/95 backdrop-blur-md border border-outline-subtle rounded-full shadow-lg p-1 flex items-center gap-0.5"
        >
          <button
            type="button"
            onClick={() => setScreen('buyer_map')}
            className={`min-h-10 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              screen === 'buyer_map' || screen === 'buyer_cart'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>Map</span>
          </button>

          {reservation && reservation.status === 'active' && (
            <button
              type="button"
              onClick={() => setScreen('buyer_reservation')}
              className={`min-h-10 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                screen === 'buyer_reservation'
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" />
              <span>OTP</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setScreen('vendor_dashboard')}
            className={`min-h-10 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              screen === 'vendor_dashboard'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>Vendor</span>
          </button>

          <button
            type="button"
            onClick={handleOpenOfferAlert}
            className={`min-h-10 px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
              screen === 'vendor_offer'
                ? 'bg-mango-amber text-on-mango-amber-container'
                : 'text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface'
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            <span>
              Alert{pendingOffers.length > 0 ? ` (${pendingOffers.length})` : ''}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setScreen('onboarding')}
            aria-label="Role selection"
            className="min-h-10 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors cursor-pointer"
          >
            <UserRound className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Role</span>
          </button>
        </nav>
      )}
    </div>
  );
}
