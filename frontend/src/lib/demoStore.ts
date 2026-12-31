import {MOCK_CARTS} from './mockCarts';
import type {FruitKey, NearbyListing} from './types';

export const DEMO_STATE_KEY = 'smartcart_full_demo_v2';
const CHANNEL_NAME = 'smartcart_realtime_channel';

export interface DemoOffer {
  id: string;
  cartId: string;
  cartName: string;
  listingId: string;
  fruitKey: FruitKey;
  fruitName: string;
  qtyKg: number;
  listedPricePerKg: number;
  offeredPricePerKg: number;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
}

export interface DemoReservation {
  id: string;
  cartId: string;
  cartName: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  listingId: string;
  fruitKey: FruitKey;
  fruitName: string;
  qtyKg: number;
  agreedPricePerKg: number;
  totalAmount: number;
  pickupOtp: string;
  status: 'ACTIVE' | 'CANCELLED' | 'EXPIRED' | 'COMPLETED';
  expiresAt: string;
  createdAt: string;
}

export interface DemoState {
  vendorListings: NearbyListing[];
  vendorCartFlash: boolean;
  vendorCartOpen: boolean;
  vendorCoords: {lat: number; lng: number};
  offers: DemoOffer[];
  activeReservation: DemoReservation | null;
  flashDropCount: number;
}

function getDefaultDemoState(): DemoState {
  const defaultSix: NearbyListing[] = [
    {id: 'm1-1', fruitKey: 'banana', name: 'Yelakki Banana', pricePerKg: 40, originalPricePerKg: 50, floorPricePerKg: 30, maxPricePerKg: 55, stockKg: 8},
    {id: 'm1-2', fruitKey: 'mango', name: 'Banganapalli Mango', pricePerKg: 60, originalPricePerKg: 75, floorPricePerKg: 45, maxPricePerKg: 85, stockKg: 5},
    {id: 'm1-3', fruitKey: 'apple', name: 'Shimla Apple', pricePerKg: 120, originalPricePerKg: null, floorPricePerKg: 95, maxPricePerKg: 145, stockKg: 4},
    {id: 'm1-4', fruitKey: 'orange', name: 'Nagpur Orange', pricePerKg: 50, originalPricePerKg: null, floorPricePerKg: 38, maxPricePerKg: 70, stockKg: 6},
    {id: 'm1-5', fruitKey: 'pomegranate', name: 'Ruby Pomegranate', pricePerKg: 110, originalPricePerKg: 130, floorPricePerKg: 85, maxPricePerKg: 140, stockKg: 3},
    {id: 'm1-6', fruitKey: 'grapes', name: 'Thompson Grapes', pricePerKg: 70, originalPricePerKg: null, floorPricePerKg: 55, maxPricePerKg: 95, stockKg: 4},
  ];
  return {
    vendorListings: defaultSix,
    vendorCartFlash: MOCK_CARTS[0].isFlashDeal,
    vendorCartOpen: true,
    vendorCoords: {
      lat: MOCK_CARTS[0].latitude,
      lng: MOCK_CARTS[0].longitude,
    },
    offers: [],
    activeReservation: null,
    flashDropCount: 0,
  };
}

export function loadDemoState(): DemoState {
  if (typeof window === 'undefined') return getDefaultDemoState();
  try {
    const raw = localStorage.getItem(DEMO_STATE_KEY);
    if (!raw) return getDefaultDemoState();
    const parsed = JSON.parse(raw) as Partial<DemoState>;
    return {
      ...getDefaultDemoState(),
      ...parsed,
      vendorListings:
        Array.isArray(parsed.vendorListings) && parsed.vendorListings.length > 0
          ? parsed.vendorListings
          : getDefaultDemoState().vendorListings,
      offers: Array.isArray(parsed.offers) ? parsed.offers : [],
    };
  } catch {
    return getDefaultDemoState();
  }
}

export function saveDemoState(next: DemoState): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(DEMO_STATE_KEY, JSON.stringify(next));
    if ('BroadcastChannel' in window) {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({type: 'STATE_UPDATED', ts: Date.now()});
      ch.close();
    }
  } catch {
    // ignore storage errors
  }
}

export function subscribeDemoState(onUpdate: (state: DemoState) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const handleStorage = (e: StorageEvent) => {
    if (e.key === DEMO_STATE_KEY) {
      onUpdate(loadDemoState());
    }
  };
  window.addEventListener('storage', handleStorage);

  let ch: BroadcastChannel | null = null;
  if ('BroadcastChannel' in window) {
    ch = new BroadcastChannel(CHANNEL_NAME);
    ch.onmessage = () => onUpdate(loadDemoState());
  }

  return () => {
    window.removeEventListener('storage', handleStorage);
    ch?.close();
  };
}

export function generateDemoOtp(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function applyFlashDropToListings(
  listings: NearbyListing[],
  dropPercent: number = 15,
): {next: NearbyListing[]; droppedCount: number} {
  let droppedCount = 0;
  const next = listings.map((item) => {
    if (item.stockKg <= 0 || item.pricePerKg <= item.floorPricePerKg) return item;
    const discounted = Math.round(item.pricePerKg * (1 - dropPercent / 100));
    const clamped = Math.max(item.floorPricePerKg, discounted);
    if (clamped < item.pricePerKg) {
      droppedCount += 1;
      return {
        ...item,
        originalPricePerKg: item.originalPricePerKg ?? item.pricePerKg,
        pricePerKg: clamped,
      };
    }
    return item;
  });
  return {next, droppedCount};
}
