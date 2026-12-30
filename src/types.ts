export type Language = 'en' | 'te' | 'hi';

export type UserRole = 'buyer' | 'vendor';

export type Screen =
  | 'onboarding'
  | 'buyer_map'
  | 'buyer_cart'
  | 'buyer_reservation'
  | 'vendor_dashboard'
  | 'vendor_offer';

export type FruitKey =
  | 'banana'
  | 'mango'
  | 'apple'
  | 'orange'
  | 'pomegranate'
  | 'grapes';

export interface FruitItem {
  id: string;
  key: FruitKey;
  name: string;
  shortName: string;
  pricePerKg: number;
  originalPricePerKg?: number;
  floorPricePerKg: number;
  maxPricePerKg: number;
  stockKg: number;
  imageUrl?: string;
}

export interface Pushcart {
  id: string;
  name: string;
  locationLabel: string;
  distanceKm: number;
  walkMin: number;
  isOpen: boolean;
  isFlashDeal: boolean;
  flashSecondsLeft: number;
  featuredFruitKey: FruitKey;
  mapX: number; // SVG x coordinate (0..390)
  mapY: number; // SVG y coordinate (0..320)
  items: FruitItem[];
  isManagedVendor?: boolean;
}

export interface BargainOffer {
  id: string;
  cartId: string;
  cartName: string;
  fruitId: string;
  fruitKey: FruitKey;
  fruitName: string;
  qtyKg: number;
  listedPricePerKg: number;
  offeredPricePerKg: number;
  distanceKm: number;
  secondsLeft: number;
  totalSeconds: number;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
  createdAt: number;
}

export interface Reservation {
  id: string;
  cartId: string;
  cartName: string;
  walkMin: number;
  fruitId: string;
  fruitKey: FruitKey;
  fruitName: string;
  qtyKg: number;
  agreedPricePerKg: number;
  otp: string;
  secondsLeft: number;
  totalSeconds: number;
  status: 'active' | 'cancelled' | 'expired' | 'completed';
  createdAt: number;
}

export interface AppToast {
  id: string;
  message: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  actionLabel?: string;
  actionScreen?: Screen;
}
