'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  BellRing,
  Check,
  Clock,
  Flame,
  Languages,
  Lock,
  LogOut,
  Mic,
  MicOff,
  Minus,
  Navigation,
  Plus,
  Radio,
  ShieldCheck,
  Store,
  X,
} from 'lucide-react';
import {clearAuthSession} from './RoleGuard';
import {
  acceptOffer,
  parseVoiceWithAi,
  pingVendorCart,
  rejectOffer,
  triggerFlashDrop,
  upsertListing,
  verifyReservationOtp,
  type AiVoiceParseResponse,
} from '@/lib/api';
import {AddStockModal} from './AddStockModal';
import {
  applyFlashDropToListings,
  generateDemoOtp,
  loadDemoState,
  saveDemoState,
  subscribeDemoState,
  type DemoOffer,
  type DemoReservation,
} from '@/lib/demoStore';
import {LANGUAGE_LABELS} from '@/lib/i18n';
import {createVendorLocationBroadcaster} from '@/lib/liveLocation';
import {DEFAULT_MAP_CENTER, MOCK_CARTS} from '@/lib/mockCarts';
import {getSupabaseClient} from '@/lib/supabase';
import type {FruitKey, Language, NearbyCart, NearbyListing} from '@/lib/types';
import {FruitThumb} from './FruitThumb';
import {ToastBanner, type ToastMessage} from './Toast';

const LiveCartMap = dynamic(() => import('./LiveCartMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-[220px] rounded-2xl border border-outline-subtle bg-surface-subtle flex items-center justify-center text-xs font-semibold text-on-surface-muted">
      Loading map…
    </div>
  ),
});

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
  onerror: ((e: {error: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const SESSION_KEY = 'smartcart_auth_session';
const OFFER_WINDOW_MS = 5 * 60 * 1000;
const SAMPLE_TANGLISH_PHRASES = [
  'arati pandlu 5 kilo, 40 rupees',
  'mamidi pandlu 8 kilo, 55 rupailu',
  'అరటిపళ్ళు 10 కిలోలు 38 రూపాయలు',
  'shimla apple 6 kg 110 rs',
];

function getAuthToken(): string | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return (JSON.parse(raw) as {token?: string | null}).token ?? null;
  } catch {
    return null;
  }
}

function playOfferChimeAndSpeak(offer: DemoOffer) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    }
  } catch {
    // ignore autoplay restriction
  }

  try {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(
        `New offer: ${offer.qtyKg} kilos ${offer.fruitName} at ${offer.offeredPricePerKg} rupees per kilo`,
      );
      utterance.lang = 'en-IN';
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  } catch {
    // ignore TTS errors
  }
}

function formatSec(msLeft: number): string {
  const s = Math.max(0, Math.floor(msLeft / 1000));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
}

export function VendorDashboardClient() {
  const router = useRouter();
  const [language, setLanguage] = useState<Language>('te');
  const [coords, setCoords] = useState(DEFAULT_MAP_CENTER);
  const [isOpen, setIsOpen] = useState(true);
  const [isFlashDeal, setIsFlashDeal] = useState(true);
  const [listings, setListings] = useState<NearbyListing[]>(() => loadDemoState().vendorListings);
  const [pendingOffers, setPendingOffers] = useState<DemoOffer[]>([]);
  const [activeOfferModal, setActiveOfferModal] = useState<DemoOffer | null>(null);
  const [offerMsLeft, setOfferMsLeft] = useState(OFFER_WINDOW_MS);
  const [activeReservation, setActiveReservation] = useState<DemoReservation | null>(null);
  const [otpInput, setOtpInput] = useState('');

  // GPS Ping & Supabase Realtime Broadcast state (one-way Vendor -> Buyer ONLY)
  const [gpsEnabled, setGpsEnabled] = useState(false);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [broadcastCount, setBroadcastCount] = useState(0);
  const [pingStatus, setPingStatus] = useState(
    'Add today’s fruits, then tap Go Live to share your cart location with nearby buyers.',
  );
  const watchIdRef = useRef<number | null>(null);
  const broadcasterRef = useRef<ReturnType<typeof createVendorLocationBroadcaster> | null>(null);

  // Voice & AI Preview state
  const [listening, setListening] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [showQuickPhrases, setShowQuickPhrases] = useState(false);
  const [aiPreview, setAiPreview] = useState<AiVoiceParseResponse | null>(null);
  const [previewQty, setPreviewQty] = useState(5);
  const [previewPrice, setPreviewPrice] = useState(40);
  const [previewFruit, setPreviewFruit] = useState<FruitKey>('banana');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [showAddStockModal, setShowAddStockModal] = useState(false);
  const [editingStockId, setEditingStockId] = useState<string | null>(null);
  const [editingStockValue, setEditingStockValue] = useState('');
  const lastAlertedOfferRef = useRef<string | null>(null);

  const voiceLocale: 'te-IN' | 'en-IN' | 'hi-IN' =
    language === 'te' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';

  const showToast = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    setToast({id: `${Date.now()}`, text, tone});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [toast]);

  const syncFromDemo = useCallback(() => {
    const state = loadDemoState();
    setListings(state.vendorListings);
    setIsOpen(state.vendorCartOpen);
    setIsFlashDeal(state.vendorCartFlash);
    setCoords(state.vendorCoords);
    setActiveReservation(state.activeReservation);

    const pending = state.offers.filter(
      (o) => o.status === 'PENDING' && new Date(o.expiresAt).getTime() > Date.now(),
    );
    setPendingOffers(pending);

    const newest = pending[0];
    if (newest && newest.id !== lastAlertedOfferRef.current) {
      lastAlertedOfferRef.current = newest.id;
      setActiveOfferModal(newest);
      playOfferChimeAndSpeak(newest);
    }
  }, []);

  useEffect(() => {
    syncFromDemo();
    const unsubDemo = subscribeDemoState(syncFromDemo);

    const supabase = getSupabaseClient();
    const channel = supabase
      ? supabase
          .channel('vendor-offers-live')
          .on(
            'postgres_changes',
            {event: 'INSERT', schema: 'public', table: 'bargain_offers'},
            () => {
              showToast('New live bargain offer received via Supabase Realtime!', 'warning');
              syncFromDemo();
            },
          )
          .subscribe()
      : null;

    broadcasterRef.current = createVendorLocationBroadcaster();

    return () => {
      unsubDemo();
      broadcasterRef.current?.close();
      broadcasterRef.current = null;
      if (supabase && channel) void supabase.removeChannel(channel);
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [showToast, syncFromDemo]);

  useEffect(() => {
    if (!activeOfferModal) return;
    const tick = () => setOfferMsLeft(new Date(activeOfferModal.expiresAt).getTime() - Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [activeOfferModal]);

  const persistVendorChanges = (patch: Partial<ReturnType<typeof loadDemoState>>) => {
    saveDemoState({...loadDemoState(), ...patch});
  };

  const cycleLanguage = () => {
    setLanguage((prev) => (prev === 'te' ? 'en' : prev === 'en' ? 'hi' : 'te'));
  };

  // --- Morning Activation & One-Way Live Location Broadcast (Vendor -> Buyer ONLY) ---
  const sendPing = useCallback(
    async (next: {
      lat: number;
      lng: number;
      isOpen: boolean;
      isFlashDeal: boolean;
      listingsOverride?: NearbyListing[];
      accuracy?: number | null;
    }) => {
      const activeListings = next.listingsOverride ?? listings;
      const current = loadDemoState();
      saveDemoState({
        ...current,
        vendorCoords: {lat: next.lat, lng: next.lng},
        vendorCartOpen: next.isOpen,
        vendorCartFlash: next.isFlashDeal,
        vendorListings: activeListings,
      });

      const updatedAt = new Date().toISOString();
      let sentViaRealtime = false;

      if (next.isOpen) {
        sentViaRealtime =
          (await broadcasterRef.current?.publish({
            cartId: MOCK_CARTS[0].id,
            vendorId: MOCK_CARTS[0].vendorId,
            name: MOCK_CARTS[0].name,
            locationLabel: MOCK_CARTS[0].locationLabel,
            lat: next.lat,
            lng: next.lng,
            accuracyMeters: next.accuracy ?? accuracyMeters,
            isOpen: true,
            isFlashDeal: next.isFlashDeal,
            listings: activeListings,
            updatedAt,
          })) ?? false;
      } else {
        sentViaRealtime =
          (await broadcasterRef.current?.publishOffline({
            cartId: MOCK_CARTS[0].id,
            updatedAt,
          })) ?? false;
      }

      setBroadcastCount((c) => c + 1);

      const token = getAuthToken();
      if (token) {
        try {
          await pingVendorCart(
            {lat: next.lat, lng: next.lng, isOpen: next.isOpen, isFlashDeal: next.isFlashDeal},
            token,
          );
          setPingStatus(
            next.isOpen
              ? `LIVE: PostGIS + ${sentViaRealtime ? 'Supabase Realtime' : 'local'} (${next.lat.toFixed(5)}, ${next.lng.toFixed(5)})`
              : 'Cart closed — location hidden from buyers.',
          );
          return;
        } catch {
          // Fall through to Realtime / local message
        }
      }

      setPingStatus(
        next.isOpen
          ? `LIVE via ${sentViaRealtime ? 'Supabase Realtime Broadcast' : 'local preview'} (${next.lat.toFixed(5)}, ${next.lng.toFixed(5)}).`
          : 'Cart closed — location hidden from buyers.',
      );
    },
    [accuracyMeters, listings],
  );

  const handleToggleGpsPing = () => {
    if (gpsEnabled) {
      if (watchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setGpsEnabled(false);
      setIsOpen(false);
      void sendPing({...coords, isOpen: false, isFlashDeal});
      showToast('Cart closed & live location sharing stopped.', 'info');
      return;
    }

    setIsOpen(true);
    setGpsEnabled(true);

    if (!('geolocation' in navigator)) {
      void sendPing({...coords, isOpen: true, isFlashDeal});
      setPingStatus('Geolocation unavailable — broadcasting current spot pin (use Simulate Move to test).');
      showToast('Cart is live! Using current spot pin.', 'success');
      return;
    }

    setPingStatus('Capturing your live GPS position & broadcasting to nearby buyers…');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const realCoords = {lat: pos.coords.latitude, lng: pos.coords.longitude};
        const acc = Math.round(pos.coords.accuracy);
        setCoords(realCoords);
        setAccuracyMeters(acc);
        void sendPing({...realCoords, isOpen: true, isFlashDeal, accuracy: acc});
        showToast('Cart is live at your real GPS spot! Nearby buyers can see you.', 'success');
      },
      () => {
        void sendPing({...coords, isOpen: true, isFlashDeal});
        showToast('GPS denied — broadcasting current pin. Allow location for exact street spot.', 'warning');
      },
      {enableHighAccuracy: true, timeout: 8000},
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const nextCoords = {lat: pos.coords.latitude, lng: pos.coords.longitude};
        const acc = Math.round(pos.coords.accuracy);
        setCoords(nextCoords);
        setAccuracyMeters(acc);
        void sendPing({...nextCoords, isOpen: true, isFlashDeal, accuracy: acc});
      },
      (err) => {
        setPingStatus(`GPS warning: ${err.message}. Keep broadcasting with Simulate Move.`);
      },
      {enableHighAccuracy: true, maximumAge: 5000, timeout: 10000},
    );
  };

  // --- Viva Demo Switch / Evening Flash Mode ---
  const handleSimulateFlashDrop = async () => {
    const token = getAuthToken();
    if (token) {
      try {
        await triggerFlashDrop(token, 'mine', 15);
      } catch {
        // Fall through to local preview drop so live viva never fails
      }
    }

    const {next, droppedCount} = applyFlashDropToListings(listings, 15);
    setListings(next);
    setIsFlashDeal(true);
    const current = loadDemoState();
    saveDemoState({
      ...current,
      vendorListings: next,
      vendorCartFlash: true,
      flashDropCount: current.flashDropCount + 1,
    });
    showToast(
      `7:30 PM Flash Drop applied: ${droppedCount} items dropped −15% (floor protected).`,
      'warning',
    );
  };

  // --- Stock & Floor-Protected Price Slider (syncs DB + Realtime Broadcast) ---
  const syncListingToDbIfAuthed = useCallback(async (item: NearbyListing) => {
    const token = getAuthToken();
    if (!token) return;
    try {
      await upsertListing(
        {
          fruitKey: item.fruitKey,
          name: item.name,
          pricePerKg: item.pricePerKg,
          floorPricePerKg: item.floorPricePerKg,
          maxPricePerKg: item.maxPricePerKg,
          stockKg: item.stockKg,
        },
        token,
      );
    } catch {
      // Keep local update responsive if API/token is in preview mode
    }
  }, []);

  const handleSetExactStock = (id: string, nextStockKg: number) => {
    const safeStock = Math.max(0, Number(nextStockKg.toFixed(1)));
    const next = listings.map((item) =>
      item.id === id ? {...item, stockKg: safeStock} : item,
    );
    const updatedItem = next.find((i) => i.id === id);
    setListings(next);
    persistVendorChanges({vendorListings: next});
    if (updatedItem) void syncListingToDbIfAuthed(updatedItem);
    if (gpsEnabled && isOpen) {
      void sendPing({...coords, isOpen: true, isFlashDeal, listingsOverride: next});
    }
  };

  const handleUpdateStock = (id: string, deltaKg: number) => {
    const current = listings.find((i) => i.id === id);
    if (!current) return;
    handleSetExactStock(id, current.stockKg + deltaKg);
  };

  const handleSaveFromAddModal = async (payload: {
    fruitKey: FruitKey;
    name: string;
    stockKg: number;
    mode: 'add' | 'set';
    pricePerKg: number;
    floorPricePerKg: number;
  }) => {
    const existing = listings.find((l) => l.fruitKey === payload.fruitKey);
    const nextStock =
      payload.mode === 'add'
        ? Number(((existing?.stockKg ?? 0) + payload.stockKg).toFixed(1))
        : Number(payload.stockKg.toFixed(1));
    const maxPrice = Math.max(
      existing?.maxPricePerKg ?? 0,
      payload.pricePerKg + 25,
      payload.floorPricePerKg + 30,
    );

    const savedItem: NearbyListing = existing
      ? {
          ...existing,
          name: payload.name,
          stockKg: nextStock,
          pricePerKg: payload.pricePerKg,
          floorPricePerKg: payload.floorPricePerKg,
          maxPricePerKg: maxPrice,
        }
      : {
          id: `vendor-${Date.now()}`,
          fruitKey: payload.fruitKey,
          name: payload.name,
          stockKg: nextStock,
          pricePerKg: payload.pricePerKg,
          originalPricePerKg: null,
          floorPricePerKg: payload.floorPricePerKg,
          maxPricePerKg: maxPrice,
        };

    const next = existing
      ? listings.map((l) => (l.id === existing.id ? savedItem : l))
      : [...listings, savedItem];

    setListings(next);
    persistVendorChanges({vendorListings: next});
    await syncListingToDbIfAuthed(savedItem);
    if (gpsEnabled && isOpen) {
      void sendPing({...coords, isOpen: true, isFlashDeal, listingsOverride: next});
    }
    showToast(
      `Updated ${savedItem.name}: ${savedItem.stockKg} kg remaining at ₹${savedItem.pricePerKg}/kg`,
      'success',
    );
  };

  const handleUpdatePrice = (id: string, rawPrice: number) => {
    const next = listings.map((item) =>
      item.id === id
        ? {
            ...item,
            pricePerKg: Math.max(item.floorPricePerKg, Math.min(item.maxPricePerKg, rawPrice)),
          }
        : item,
    );
    setListings(next);
    persistVendorChanges({vendorListings: next});
    if (gpsEnabled && isOpen) {
      void sendPing({...coords, isOpen: true, isFlashDeal, listingsOverride: next});
    }
  };

  // --- Voice Mic -> Gemini 3.5 Flash Lite /api/ai/parse-voice ---
  const runVoiceParse = async (transcript: string) => {
    setVoiceBusy(true);
    try {
      const parsed = await parseVoiceWithAi(transcript, voiceLocale);
      setAiPreview(parsed);
      setPreviewFruit(parsed.fruit_name);
      setPreviewQty(parsed.quantity_kg ?? 5);
      setPreviewPrice(parsed.price_per_kg ?? 40);
      showToast(
        parsed.needs_review
          ? 'Partial audio detected — confirm values below.'
          : `Parsed (${parsed.source}): ${parsed.fruit_display_name}, ${parsed.quantity_kg} kg, ₹${parsed.price_per_kg}/kg`,
        parsed.needs_review ? 'warning' : 'success',
      );
    } catch {
      setAiPreview({
        fruit_name: 'banana',
        fruit_display_name: 'Banana',
        quantity_kg: 5,
        price_per_kg: 40,
        needs_review: true,
        confidence: 'low',
        source: 'fallback',
        raw_transcript: transcript,
        warning: 'Could not reach AI parser — adjust values in 1–2 taps.',
      });
      setPreviewFruit('banana');
      setPreviewQty(5);
      setPreviewPrice(40);
    } finally {
      setVoiceBusy(false);
    }
  };

  const handleMicTap = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition ?? win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setShowQuickPhrases(true);
      showToast('Mic unavailable — tap a quick phrase below.', 'info');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = voiceLocale;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        const transcript = e.results[0]?.[0]?.transcript ?? '';
        setListening(false);
        if (transcript) void runVoiceParse(transcript);
      };
      rec.onerror = (e) => {
        setListening(false);
        setShowQuickPhrases(true);
        showToast(`Mic error (${e.error}) — tap a quick phrase below.`, 'warning');
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      setShowQuickPhrases(true);
      rec.start();
    } catch {
      setListening(false);
      showToast('Unable to start microphone.', 'error');
    }
  };

  const handleApplyVoicePreview = () => {
    const existing = listings.find((l) => l.fruitKey === previewFruit);
    let next: NearbyListing[];
    if (existing) {
      const safePrice = Math.max(
        existing.floorPricePerKg,
        Math.min(existing.maxPricePerKg, previewPrice),
      );
      next = listings.map((l) =>
        l.id === existing.id ? {...l, stockKg: previewQty, pricePerKg: safePrice} : l,
      );
    } else {
      const floor = Math.max(20, Math.round(previewPrice * 0.75));
      next = [
        ...listings,
        {
          id: `voice-${Date.now()}`,
          fruitKey: previewFruit,
          name: previewFruit.charAt(0).toUpperCase() + previewFruit.slice(1),
          pricePerKg: Math.max(floor, previewPrice),
          originalPricePerKg: null,
          floorPricePerKg: floor,
          maxPricePerKg: Math.max(previewPrice + 30, 120),
          stockKg: previewQty,
        },
      ];
    }
    setListings(next);
    persistVendorChanges({vendorListings: next});
    if (gpsEnabled && isOpen) {
      void sendPing({...coords, isOpen: true, isFlashDeal, listingsOverride: next});
    }
    setAiPreview(null);
    showToast(`Stock updated: ${previewFruit} ${previewQty} kg at ₹${previewPrice}/kg!`, 'success');
  };

  // --- Accept / Reject Offer Modal ---
  const handleAcceptOffer = async (offer: DemoOffer) => {
    try {
      const token = getAuthToken();
      if (token && !offer.id.startsWith('demo-')) {
        await acceptOffer(offer.id, token);
      } else {
        const state = loadDemoState();
        const updatedListings = state.vendorListings.map((l) =>
          l.id === offer.listingId ? {...l, stockKg: Math.max(0, l.stockKg - offer.qtyKg)} : l,
        );
        const reservation: DemoReservation = {
          id: `demo-res-${Date.now()}`,
          cartId: offer.cartId,
          cartName: offer.cartName,
          locationLabel: 'Live Vendor Pin',
          latitude: coords.lat,
          longitude: coords.lng,
          listingId: offer.listingId,
          fruitKey: offer.fruitKey,
          fruitName: offer.fruitName,
          qtyKg: offer.qtyKg,
          agreedPricePerKg: offer.offeredPricePerKg,
          totalAmount: Math.round(offer.qtyKg * offer.offeredPricePerKg),
          pickupOtp: generateDemoOtp(),
          status: 'ACTIVE',
          expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          createdAt: new Date().toISOString(),
        };
        saveDemoState({
          ...state,
          vendorListings: updatedListings,
          offers: state.offers.map((o) => (o.id === offer.id ? {...o, status: 'ACCEPTED'} : o)),
          activeReservation: reservation,
        });
        setListings(updatedListings);
        setActiveReservation(reservation);
      }
      setActiveOfferModal(null);
      setPendingOffers((prev) => prev.filter((o) => o.id !== offer.id));
      showToast('Offer ACCEPTED! 15-minute pickup OTP issued to buyer.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to accept offer.', 'error');
    }
  };

  const handleRejectOffer = async (offer: DemoOffer) => {
    try {
      const token = getAuthToken();
      if (token && !offer.id.startsWith('demo-')) {
        await rejectOffer(offer.id, token);
      } else {
        const state = loadDemoState();
        saveDemoState({
          ...state,
          offers: state.offers.map((o) => (o.id === offer.id ? {...o, status: 'REJECTED'} : o)),
        });
      }
      setActiveOfferModal(null);
      setPendingOffers((prev) => prev.filter((o) => o.id !== offer.id));
      showToast('Offer declined. Stock remains listed on the map.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to reject offer.', 'error');
    }
  };

  const handleTriggerDemoOffer = () => {
    const first = listings[0];
    if (!first) return;
    const demoOffer: DemoOffer = {
      id: `demo-offer-${Date.now()}`,
      cartId: MOCK_CARTS[0].id,
      cartName: MOCK_CARTS[0].name,
      listingId: first.id,
      fruitKey: first.fruitKey,
      fruitName: first.name,
      qtyKg: 5,
      listedPricePerKg: first.pricePerKg,
      offeredPricePerKg: Math.max(first.floorPricePerKg, Math.round(first.pricePerKg * 0.875)),
      status: 'PENDING',
      expiresAt: new Date(Date.now() + OFFER_WINDOW_MS).toISOString(),
      createdAt: new Date().toISOString(),
    };
    const state = loadDemoState();
    saveDemoState({...state, offers: [demoOffer, ...state.offers]});
    setPendingOffers((prev) => [demoOffer, ...prev]);
    setActiveOfferModal(demoOffer);
    playOfferChimeAndSpeak(demoOffer);
  };

  const handleVerifyOtp = async () => {
    if (!activeReservation || !/^\d{4}$/.test(otpInput)) {
      showToast('Enter the 4-digit Pickup OTP shown by the buyer.', 'error');
      return;
    }
    try {
      const token = getAuthToken();
      if (token && !activeReservation.id.startsWith('demo-')) {
        await verifyReservationOtp(activeReservation.id, otpInput, token);
      } else if (otpInput !== activeReservation.pickupOtp) {
        showToast('Incorrect OTP — ask the buyer to check their 4-digit code.', 'error');
        return;
      } else {
        saveDemoState({
          ...loadDemoState(),
          activeReservation: {...activeReservation, status: 'COMPLETED'},
        });
      }
      setActiveReservation({...activeReservation, status: 'COMPLETED'});
      setOtpInput('');
      showToast('OTP verified! Order completed.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'OTP verification failed.', 'error');
    }
  };

  const vendorPinCart: NearbyCart = {
    id: MOCK_CARTS[0].id,
    vendorId: MOCK_CARTS[0].vendorId,
    name: MOCK_CARTS[0].name,
    locationLabel: 'Live Vendor Pin',
    latitude: coords.lat,
    longitude: coords.lng,
    isOpen,
    isFlashDeal,
    flashExpiresAt: null,
    distanceMeters: 0,
    minPricePerKg: listings.length > 0 ? Math.min(...listings.map((l) => l.pricePerKg)) : null,
    listingCount: listings.length,
    listings,
  };

  const offerProgressPct = Math.max(0, Math.min(100, (offerMsLeft / OFFER_WINDOW_MS) * 100));

  return (
    <div className="min-h-screen bg-surface-ground pb-24">
      <ToastBanner toast={toast} onDismiss={() => setToast(null)} />

      {/* Minimal Top Status Bar (Matches Screen 5 Reference) */}
      <header className="bg-surface-card border-b border-outline-subtle px-4 py-3 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              aria-pressed={isOpen}
              onClick={() => {
                const next = !isOpen;
                setIsOpen(next);
                void sendPing({...coords, isOpen: next, isFlashDeal});
              }}
              className={`min-h-11 px-3 rounded-full border inline-flex items-center gap-2.5 transition-colors cursor-pointer ${
                isOpen
                  ? 'bg-fresh-leaf-green-container border-primary text-on-fresh-leaf-green-container'
                  : 'bg-surface-subtle border-outline text-on-surface-muted'
              }`}
            >
              <span className="text-sm font-extrabold whitespace-nowrap">
                {isOpen ? 'Cart Open' : 'Cart Closed'}
              </span>
              <span
                className={`w-10 h-6 rounded-full p-0.5 flex items-center transition-colors ${
                  isOpen ? 'bg-primary justify-end' : 'bg-outline justify-start'
                }`}
                aria-hidden="true"
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-sm" />
              </span>
            </button>

            <div className="flex items-center gap-2">
              {pendingOffers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveOfferModal(pendingOffers[0])}
                  className="min-h-11 px-3 rounded-full bg-mango-amber text-on-mango-amber-container text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>{pendingOffers.length}</span>
                </button>
              )}
              <button
                type="button"
                onClick={cycleLanguage}
                className="min-h-11 px-3.5 rounded-full bg-surface-card border border-outline-subtle text-on-surface text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-subtle cursor-pointer whitespace-nowrap"
              >
                <Languages className="w-4 h-4 text-primary" />
                <span>{LANGUAGE_LABELS[language]}</span>
              </button>
            </div>
          </div>

          {/* Morning Activation Banner (Add Fruits -> Go Live & Share Cart GPS) */}
          <button
            type="button"
            onClick={handleToggleGpsPing}
            className={`w-full min-h-12 px-4 rounded-xl border font-headline text-sm font-extrabold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              gpsEnabled
                ? 'bg-primary text-white border-primary shadow-sm'
                : 'bg-fresh-leaf-green-tint border-primary/50 text-primary hover:bg-fresh-leaf-green-container'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Radio className={`w-4 h-4 ${gpsEnabled ? 'animate-pulse' : ''}`} />
              {gpsEnabled
                ? `LIVE — Sharing GPS to Buyers (${broadcastCount} pings)`
                : 'Morning Go Live — Open Cart & Share Location'}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold shrink-0 ${
                gpsEnabled ? 'bg-white text-primary' : 'bg-primary text-white'
              }`}
            >
              {gpsEnabled ? 'STOP' : 'GO LIVE'}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={isFlashDeal}
            onClick={() => {
              const nextFlash = !isFlashDeal;
              setIsFlashDeal(nextFlash);
              void sendPing({...coords, isOpen, isFlashDeal: nextFlash});
            }}
            className={`w-full min-h-11 px-4 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              isFlashDeal
                ? 'bg-flash-deal-coral-container border-flash-deal-coral/60 text-on-flash-deal-coral-container'
                : 'bg-surface-subtle border-outline-subtle text-on-surface-muted'
            }`}
          >
            <span className="inline-flex items-center gap-2 text-sm font-extrabold">
              <Flame
                className={`w-4 h-4 ${
                  isFlashDeal ? 'text-flash-deal-coral fill-flash-deal-coral' : 'text-on-surface-muted'
                }`}
              />
              Evening Flash Mode
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${
                isFlashDeal
                  ? 'bg-white border-flash-deal-coral text-on-flash-deal-coral-container'
                  : 'bg-white border-outline text-on-surface-muted'
              }`}
            >
              {isFlashDeal ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 pt-4 space-y-5 lg:grid lg:grid-cols-12 lg:gap-6 lg:space-y-0">
        {/* Left Column: Giant Voice Mic + Preview Card */}
        <div className="lg:col-span-5 space-y-4">
          <section className="bg-surface-card border border-outline-subtle rounded-3xl p-6 shadow-sm flex flex-col items-center text-center gap-3.5">
            <button
              type="button"
              onClick={handleMicTap}
              aria-pressed={listening}
              aria-label="Tap and speak stock"
              className={`w-24 h-24 rounded-full text-white shadow-xl flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                listening
                  ? 'bg-flash-deal-coral ring-8 ring-flash-deal-coral-container'
                  : 'bg-primary ring-8 ring-fresh-leaf-green-container hover:bg-fresh-leaf-green'
              }`}
            >
              {listening ? <MicOff className="w-10 h-10" /> : <Mic className="w-10 h-10" />}
            </button>

            <div>
              <h1 className="font-headline text-[18px] font-extrabold text-on-surface">
                {listening
                  ? 'Listening… Tap to stop'
                  : voiceBusy
                    ? 'Parsing with Gemini Flash…'
                    : 'Tap & Speak Stock'}
              </h1>
              <p className="text-xs font-medium text-on-surface-muted mt-0.5">
                (e.g., అరటిపళ్ళు 10 kg, ₹40)
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowQuickPhrases((p) => !p)}
              className="text-xs font-bold text-primary hover:underline cursor-pointer"
            >
              {showQuickPhrases ? 'Hide Tanglish/Telugu samples' : 'Try a sample voice command'}
            </button>

            {showQuickPhrases && (
              <div className="flex flex-wrap justify-center gap-1.5">
                {SAMPLE_TANGLISH_PHRASES.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => void runVoiceParse(phrase)}
                    className="min-h-9 px-3 rounded-full bg-surface-ground border border-outline-subtle text-xs font-semibold text-on-surface hover:border-primary cursor-pointer"
                  >
                    “{phrase}”
                  </button>
                ))}
              </div>
            )}

            {/* Human-in-the-Loop AI Preview Card */}
            {aiPreview && (
              <div className="w-full text-left rounded-2xl bg-fresh-leaf-green-tint border-2 border-primary p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase text-primary">
                    Voice Preview ({aiPreview.source})
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white border border-primary/30 text-[10px] font-extrabold text-primary">
                    {aiPreview.needs_review ? 'CHECK VALUES' : 'READY'}
                  </span>
                </div>
                <p className="text-xs italic text-on-surface-muted">“{aiPreview.raw_transcript}”</p>
                {aiPreview.warning && (
                  <p className="text-xs font-semibold text-on-mango-amber-container bg-mango-amber-container rounded-lg px-2.5 py-1.5">
                    {aiPreview.warning}
                  </p>
                )}
                <select
                  aria-label="Fruit name"
                  value={previewFruit}
                  onChange={(e) => setPreviewFruit(e.target.value as FruitKey)}
                  className="w-full min-h-11 px-3 rounded-xl bg-white border border-outline font-bold text-sm"
                >
                  {(['banana', 'mango', 'apple', 'orange', 'pomegranate', 'grapes'] as FruitKey[]).map(
                    (f) => (
                      <option key={f} value={f}>
                        {f.charAt(0).toUpperCase() + f.slice(1)}
                      </option>
                    ),
                  )}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-xs font-bold text-on-surface-muted space-y-1 block">
                    <span>Qty (kg)</span>
                    <input
                      type="number"
                      min={0.5}
                      step={0.5}
                      value={previewQty}
                      onChange={(e) => setPreviewQty(Number(e.target.value) || 0)}
                      className="w-full min-h-11 px-3 rounded-xl bg-white border border-outline text-sm font-extrabold tabular-nums"
                    />
                  </label>
                  <label className="text-xs font-bold text-on-surface-muted space-y-1 block">
                    <span>Price (₹/kg)</span>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={previewPrice}
                      onChange={(e) => setPreviewPrice(Number(e.target.value) || 0)}
                      className="w-full min-h-11 px-3 rounded-xl bg-white border border-outline text-sm font-extrabold text-primary tabular-nums"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAiPreview(null)}
                    className="min-h-11 rounded-xl bg-white border border-outline text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyVoicePreview}
                    className="min-h-11 rounded-xl bg-primary text-white text-xs font-extrabold cursor-pointer"
                  >
                    Save to Cart
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Compact Live Controls: Viva Flash Drop + Offer Test + OTP Verify + GPS Ping */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => void handleSimulateFlashDrop()}
              className="min-h-12 px-3 rounded-xl bg-flash-deal-coral text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Flame className="w-4 h-4 shrink-0" />
              <span>7:30 PM Drop</span>
            </button>
            <button
              type="button"
              onClick={handleTriggerDemoOffer}
              className="min-h-12 px-3 rounded-xl bg-mango-amber-container border border-mango-amber text-on-mango-amber-container text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BellRing className="w-4 h-4 shrink-0" />
              <span>Test Offer Alert</span>
            </button>
          </div>

          <section className="bg-surface-card border border-outline-subtle rounded-2xl p-4 shadow-sm space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <h2 className="font-headline text-sm font-extrabold text-on-surface">
                Verify Buyer Pickup OTP
              </h2>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4-digit OTP"
                className="flex-1 min-h-11 px-3 rounded-xl bg-surface-ground border border-outline font-headline text-base font-extrabold tracking-[0.25em] text-center tabular-nums"
              />
              <button
                type="button"
                onClick={() => void handleVerifyOtp()}
                className="min-h-11 px-4 rounded-xl bg-primary text-white text-xs font-extrabold cursor-pointer"
              >
                Verify
              </button>
            </div>
          </section>

          <section className="bg-surface-card border border-outline-subtle rounded-2xl p-4 shadow-sm space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Radio className={`w-4 h-4 text-primary ${gpsEnabled ? 'animate-pulse' : ''}`} />
                <div>
                  <h2 className="font-headline text-sm font-extrabold text-on-surface">
                    Live GPS Ping
                  </h2>
                  <p className="text-[11px] text-on-surface-muted tabular-nums">
                    {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
                    {accuracyMeters != null ? ` (±${accuracyMeters}m)` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleGpsPing}
                className={`min-h-10 px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                  gpsEnabled ? 'bg-primary text-white' : 'bg-surface-subtle text-on-surface'
                }`}
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{gpsEnabled ? 'ON' : 'Start'}</span>
              </button>
            </div>
            <p className="text-[11px] text-on-surface-muted">{pingStatus}</p>
            <button
              type="button"
              onClick={() => {
                const next = {
                  lat: Number((coords.lat + 0.0011).toFixed(6)),
                  lng: Number((coords.lng + 0.0008).toFixed(6)),
                };
                setCoords(next);
                void sendPing({...next, isOpen, isFlashDeal});
              }}
              className="w-full min-h-10 rounded-xl bg-surface-ground border border-outline-subtle text-xs font-semibold hover:border-primary cursor-pointer"
            >
              Simulate Move (+120m)
            </button>
            <LiveCartMap
              center={DEFAULT_MAP_CENTER}
              radiusMeters={2000}
              carts={[vendorPinCart]}
              selectedCartId={vendorPinCart.id}
              onSelectCart={() => undefined}
              heightClassName="h-[200px]"
            />
          </section>
        </div>

        {/* Right Column: 2-Column Visual Fruit Stock Grid (Matches Screen 5 Reference) */}
        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div>
              <h2 className="font-headline text-[18px] font-extrabold text-on-surface leading-tight">
                Today&apos;s Cart Stock
              </h2>
              <span className="text-[11px] font-semibold text-on-surface-muted tabular-nums">
                {listings.length} Items · Tap kg to type exact quantity
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowAddStockModal(true)}
              className="min-h-10 px-3.5 rounded-full bg-primary text-white text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-fresh-leaf-green shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Stock</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {listings.map((item) => {
              const pct =
                ((item.pricePerKg - item.floorPricePerKg) /
                  Math.max(1, item.maxPricePerKg - item.floorPricePerKg)) *
                100;
              const shortLabel = item.name.split(' ').slice(-1)[0];

              return (
                <article
                  key={item.id}
                  className="bg-surface-card border border-outline-subtle rounded-2xl p-3 shadow-sm flex flex-col gap-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <FruitThumb
                      fruitKey={item.fruitKey}
                      alt={item.name}
                      className="w-11 h-11 rounded-xl shrink-0"
                    />
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-on-surface truncate">{shortLabel}</h3>
                      <span className="font-price text-[17px] font-extrabold text-primary tabular-nums block leading-tight">
                        ₹{item.pricePerKg}/kg
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-1 bg-surface-subtle p-1 rounded-xl">
                    <button
                      type="button"
                      aria-label={`Decrease ${shortLabel} kg`}
                      disabled={item.stockKg <= 0}
                      onClick={() => handleUpdateStock(item.id, -1)}
                      className="w-10 h-10 rounded-lg bg-white border border-outline-subtle flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    {editingStockId === item.id ? (
                      <input
                        type="number"
                        min={0}
                        max={500}
                        step={0.5}
                        autoFocus
                        value={editingStockValue}
                        aria-label={`Exact kg for ${shortLabel}`}
                        onChange={(e) => setEditingStockValue(e.target.value)}
                        onBlur={() => {
                          const parsed = Number(editingStockValue);
                          if (Number.isFinite(parsed) && parsed >= 0) {
                            handleSetExactStock(item.id, parsed);
                          }
                          setEditingStockId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const parsed = Number(editingStockValue);
                            if (Number.isFinite(parsed) && parsed >= 0) {
                              handleSetExactStock(item.id, parsed);
                            }
                            setEditingStockId(null);
                          } else if (e.key === 'Escape') {
                            setEditingStockId(null);
                          }
                        }}
                        className="w-14 h-9 rounded-lg bg-white border-2 border-primary text-center font-headline text-sm font-extrabold text-primary tabular-nums focus:outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        title="Tap to type exact remaining kg"
                        onClick={() => {
                          setEditingStockId(item.id);
                          setEditingStockValue(String(item.stockKg));
                        }}
                        className="font-headline text-sm font-extrabold text-on-surface tabular-nums px-1.5 py-1 rounded-lg hover:bg-white cursor-pointer"
                      >
                        {item.stockKg}kg
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Increase ${shortLabel} kg`}
                      onClick={() => handleUpdateStock(item.id, 1)}
                      className="w-10 h-10 rounded-lg bg-fresh-leaf-green-container border border-primary text-primary flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quick restock & sold-out buttons */}
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => handleUpdateStock(item.id, 5)}
                      className="min-h-7 rounded-lg bg-fresh-leaf-green-tint border border-fresh-leaf-green-container text-[10px] font-extrabold text-primary hover:bg-fresh-leaf-green-container cursor-pointer tabular-nums"
                    >
                      +5 kg
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUpdateStock(item.id, 10)}
                      className="min-h-7 rounded-lg bg-fresh-leaf-green-tint border border-fresh-leaf-green-container text-[10px] font-extrabold text-primary hover:bg-fresh-leaf-green-container cursor-pointer tabular-nums"
                    >
                      +10 kg
                    </button>
                    <button
                      type="button"
                      disabled={item.stockKg === 0}
                      onClick={() => handleSetExactStock(item.id, 0)}
                      className="min-h-7 rounded-lg bg-surface-subtle text-[10px] font-bold text-crisp-red hover:bg-crisp-red-container disabled:opacity-40 cursor-pointer"
                    >
                      Sold Out
                    </button>
                  </div>

                  <div className="space-y-1.5 pt-0.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-on-surface-muted inline-flex items-center gap-0.5 tabular-nums">
                        <Lock className="w-3 h-3" />
                        Floor ₹{item.floorPricePerKg}
                      </span>
                      <span className="text-on-flash-deal-coral-container">Drop</span>
                    </div>
                    <input
                      type="range"
                      min={item.floorPricePerKg}
                      max={item.maxPricePerKg}
                      value={item.pricePerKg}
                      onChange={(e) => handleUpdatePrice(item.id, Number(e.target.value))}
                      aria-label={`${item.name} price slider`}
                      className="price-slider"
                      style={{
                        background: `linear-gradient(to right, #006E2D 0%, #006E2D ${pct}%, #E2E8F0 ${pct}%, #E2E8F0 100%)`,
                      }}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </main>

      {/* Vendor-Only Navigation Dock (No Buyer views or links) */}
      <nav
        aria-label="Vendor navigation"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100%-1.5rem)] bg-surface-card/95 backdrop-blur-md border border-outline-subtle rounded-full shadow-lg p-1 flex items-center gap-0.5"
      >
        <Link
          href="/vendor"
          className="min-h-10 px-3.5 rounded-full bg-primary text-on-primary text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Store className="w-3.5 h-3.5" />
          <span>Dashboard</span>
        </Link>
        <button
          type="button"
          onClick={handleTriggerDemoOffer}
          className="min-h-10 px-3 rounded-full text-on-surface-muted hover:bg-surface-subtle text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <BellRing className="w-3.5 h-3.5" />
          <span>Offers{pendingOffers.length > 0 ? ` (${pendingOffers.length})` : ''}</span>
        </button>
        <Link
          href="/voice-test"
          className="min-h-10 px-3 rounded-full text-on-surface-muted hover:bg-surface-subtle text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap"
        >
          <Mic className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Voice</span>
        </Link>
        <button
          type="button"
          onClick={() => {
            if (watchIdRef.current !== null && 'geolocation' in navigator) {
              navigator.geolocation.clearWatch(watchIdRef.current);
              watchIdRef.current = null;
            }
            clearAuthSession();
            router.replace('/');
          }}
          className="min-h-10 px-3 rounded-full text-on-surface-muted hover:bg-crisp-red-container hover:text-crisp-red text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </nav>

      {/* Add / Restock Fruit Modal */}
      {showAddStockModal && (
        <AddStockModal
          existingListings={listings}
          onClose={() => setShowAddStockModal(false)}
          onSave={handleSaveFromAddModal}
        />
      )}

      {/* Full-Screen Incoming Bargain Alert Modal (Matches Screen 6 Reference) */}
      {activeOfferModal && (
        <div
          className="fixed inset-0 z-50 bg-surface-ground flex flex-col justify-between p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Incoming bargain offer"
        >
          <div className="max-w-md w-full mx-auto flex-1 flex flex-col justify-between gap-4 py-2">
            {/* Top Amber Offer Banner */}
            <div className="w-full rounded-2xl bg-mango-amber-container border border-mango-amber px-4 py-3 flex items-center gap-2.5 text-on-mango-amber-container shadow-xs">
              <BellRing className="w-5 h-5 shrink-0" />
              <span className="font-headline text-[16px] font-extrabold">
                New Offer · 0.6 km away
              </span>
            </div>

            {/* Center Offer Card */}
            <div className="bg-surface-card border border-outline-subtle rounded-3xl p-6 shadow-md text-center space-y-4 my-auto">
              <div className="w-24 h-24 mx-auto rounded-2xl bg-surface-ground border border-outline-subtle p-1.5 flex items-center justify-center overflow-hidden">
                <FruitThumb
                  fruitKey={activeOfferModal.fruitKey}
                  alt={activeOfferModal.fruitName}
                  className="w-full h-full rounded-xl"
                />
              </div>

              <div className="space-y-1">
                <h2 className="font-headline text-[30px] font-extrabold text-on-surface leading-tight">
                  {activeOfferModal.qtyKg} kg {activeOfferModal.fruitName.split(' ').slice(-1)[0]}
                </h2>
                <p className="text-[16px] font-bold text-on-surface">
                  Buyer offers{' '}
                  <span className="text-primary">₹{activeOfferModal.offeredPricePerKg}/kg</span>
                </p>
                <p className="text-xs font-medium text-on-surface-muted tabular-nums">
                  (Listed: ₹{activeOfferModal.listedPricePerKg}/kg)
                </p>
              </div>

              <div className="border-t border-outline-subtle pt-4 flex items-center justify-between">
                <span className="text-sm font-semibold text-on-surface-muted">
                  Total Payout at Cart
                </span>
                <span className="font-price text-[28px] font-extrabold text-primary tabular-nums">
                  ₹{Math.round(activeOfferModal.qtyKg * activeOfferModal.offeredPricePerKg)}
                </span>
              </div>
            </div>

            {/* Expiry Countdown Bar + REJECT / ACCEPT */}
            <div className="space-y-4">
              <div className="rounded-2xl bg-flash-deal-coral-container/60 border border-mango-amber/60 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-on-flash-deal-coral-container">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-flash-deal-coral" />
                    Offer expires in
                  </span>
                  <span className="text-sm font-extrabold tabular-nums">
                    {formatSec(offerMsLeft)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-flash-deal-coral transition-all duration-700"
                    style={{width: `${offerProgressPct}%`}}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => void handleRejectOffer(activeOfferModal)}
                  className="min-h-14 rounded-2xl bg-crisp-red text-white font-headline text-[16px] font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <X className="w-5 h-5" />
                  <span>REJECT</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleAcceptOffer(activeOfferModal)}
                  className="min-h-14 rounded-2xl bg-primary text-white font-headline text-[16px] font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <Check className="w-5 h-5" />
                  <span>ACCEPT</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
