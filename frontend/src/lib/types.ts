export type Language = 'en' | 'te' | 'hi';

export type UserRole = 'BUYER' | 'VENDOR';

export type FruitKey =
  | 'banana'
  | 'mango'
  | 'apple'
  | 'orange'
  | 'pomegranate'
  | 'grapes';

export interface AuthUser {
  id: string;
  phone: string;
  role: UserRole;
  language: Language;
  displayName?: string | null;
  isVerified: boolean;
}

export interface NearbyListing {
  id: string;
  fruitKey: FruitKey;
  name: string;
  pricePerKg: number;
  originalPricePerKg: number | null;
  floorPricePerKg: number;
  maxPricePerKg: number;
  stockKg: number;
  imageUrl?: string | null;
}

export interface NearbyCart {
  id: string;
  vendorId: string;
  name: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  isOpen: boolean;
  isFlashDeal: boolean;
  flashExpiresAt: string | null;
  distanceMeters: number;
  minPricePerKg: number | null;
  listingCount: number;
  listings: NearbyListing[];
}
