import type {FruitKey, NearbyCart, NearbyListing} from './types';

export const DEFAULT_MAP_CENTER = {
  lat: 17.385,
  lng: 78.4867,
};

export const VENDOR_PREVIEW_PING_KEY = 'smartcart_vendor_live_ping_v1';

interface MockSeedCart {
  id: string;
  vendorId: string;
  name: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  isOpen: boolean;
  isFlashDeal: boolean;
  listings: NearbyListing[];
}

export const MOCK_CARTS: MockSeedCart[] = [
  {
    id: 'mock-cart-1',
    vendorId: 'mock-vendor-1',
    name: 'Raju Fresh Fruits - Bus Stand',
    locationLabel: 'Bus Stand Road',
    latitude: 17.3871,
    longitude: 78.4869,
    isOpen: true,
    isFlashDeal: true,
    listings: [
      {id: 'm1-1', fruitKey: 'banana', name: 'Yelakki Banana', pricePerKg: 40, originalPricePerKg: 50, floorPricePerKg: 30, maxPricePerKg: 55, stockKg: 8},
      {id: 'm1-2', fruitKey: 'mango', name: 'Banganapalli Mango', pricePerKg: 60, originalPricePerKg: 75, floorPricePerKg: 45, maxPricePerKg: 85, stockKg: 5},
      {id: 'm1-3', fruitKey: 'apple', name: 'Shimla Apple', pricePerKg: 120, originalPricePerKg: null, floorPricePerKg: 95, maxPricePerKg: 145, stockKg: 4},
    ],
  },
  {
    id: 'mock-cart-2',
    vendorId: 'mock-vendor-2',
    name: 'Lakshmi Fruit Cart - Market Cross',
    locationLabel: 'Market Cross',
    latitude: 17.3822,
    longitude: 78.491,
    isOpen: true,
    isFlashDeal: true,
    listings: [
      {id: 'm2-1', fruitKey: 'mango', name: 'Banganapalli Mango', pricePerKg: 55, originalPricePerKg: 75, floorPricePerKg: 45, maxPricePerKg: 80, stockKg: 6},
      {id: 'm2-2', fruitKey: 'grapes', name: 'Thompson Grapes', pricePerKg: 70, originalPricePerKg: 85, floorPricePerKg: 55, maxPricePerKg: 90, stockKg: 4},
    ],
  },
  {
    id: 'mock-cart-3',
    vendorId: 'mock-vendor-3',
    name: 'Suresh Citrus Cart - Gandhi Park',
    locationLabel: 'Gandhi Park Gate',
    latitude: 17.3841,
    longitude: 78.4832,
    isOpen: true,
    isFlashDeal: false,
    listings: [
      {id: 'm3-1', fruitKey: 'orange', name: 'Nagpur Orange', pricePerKg: 50, originalPricePerKg: null, floorPricePerKg: 38, maxPricePerKg: 65, stockKg: 9},
      {id: 'm3-2', fruitKey: 'pomegranate', name: 'Ruby Pomegranate', pricePerKg: 105, originalPricePerKg: null, floorPricePerKg: 85, maxPricePerKg: 130, stockKg: 4},
    ],
  },
  {
    id: 'mock-cart-4',
    vendorId: 'mock-vendor-4',
    name: 'Padma Pushcart - Campus North Gate',
    locationLabel: 'University North Gate',
    latitude: 17.391,
    longitude: 78.4898,
    isOpen: true,
    isFlashDeal: true,
    listings: [
      {id: 'm4-1', fruitKey: 'banana', name: 'Yelakki Banana', pricePerKg: 36, originalPricePerKg: 48, floorPricePerKg: 28, maxPricePerKg: 52, stockKg: 12},
      {id: 'm4-2', fruitKey: 'apple', name: 'Shimla Apple', pricePerKg: 115, originalPricePerKg: 135, floorPricePerKg: 95, maxPricePerKg: 145, stockKg: 5},
    ],
  },
  {
    id: 'mock-cart-5',
    vendorId: 'mock-vendor-5',
    name: 'Venkatesh Mango Stall - Library Road',
    locationLabel: 'Central Library Corner',
    latitude: 17.3886,
    longitude: 78.4804,
    isOpen: true,
    isFlashDeal: false,
    listings: [
      {id: 'm5-1', fruitKey: 'mango', name: 'Banganapalli Mango', pricePerKg: 62, originalPricePerKg: null, floorPricePerKg: 48, maxPricePerKg: 85, stockKg: 10},
      {id: 'm5-2', fruitKey: 'pomegranate', name: 'Ruby Pomegranate', pricePerKg: 112, originalPricePerKg: 128, floorPricePerKg: 88, maxPricePerKg: 140, stockKg: 3},
    ],
  },
  {
    id: 'mock-cart-6',
    vendorId: 'mock-vendor-6',
    name: 'Shankar Seasonal Cart - Hostel Circle',
    locationLabel: 'Boys Hostel Circle',
    latitude: 17.3802,
    longitude: 78.482,
    isOpen: true,
    isFlashDeal: true,
    listings: [
      {id: 'm6-1', fruitKey: 'grapes', name: 'Thompson Grapes', pricePerKg: 65, originalPricePerKg: 80, floorPricePerKg: 50, maxPricePerKg: 90, stockKg: 7},
      {id: 'm6-2', fruitKey: 'orange', name: 'Nagpur Orange', pricePerKg: 46, originalPricePerKg: 60, floorPricePerKg: 36, maxPricePerKg: 65, stockKg: 8},
    ],
  },
  {
    id: 'mock-cart-7',
    vendorId: 'mock-vendor-7',
    name: 'Anitha Green Cart - Metro Exit B',
    locationLabel: 'Metro Station Exit B',
    latitude: 17.3935,
    longitude: 78.4841,
    isOpen: true,
    isFlashDeal: false,
    listings: [
      {id: 'm7-1', fruitKey: 'apple', name: 'Shimla Apple', pricePerKg: 118, originalPricePerKg: null, floorPricePerKg: 95, maxPricePerKg: 140, stockKg: 6},
      {id: 'm7-2', fruitKey: 'banana', name: 'Yelakki Banana', pricePerKg: 42, originalPricePerKg: null, floorPricePerKg: 30, maxPricePerKg: 55, stockKg: 9},
    ],
  },
  {
    id: 'mock-cart-8',
    vendorId: 'mock-vendor-8',
    name: 'Imran Fresh Fruits - Clock Tower',
    locationLabel: 'Old Clock Tower',
    latitude: 17.3792,
    longitude: 78.4945,
    isOpen: true,
    isFlashDeal: true,
    listings: [
      {id: 'm8-1', fruitKey: 'pomegranate', name: 'Ruby Pomegranate', pricePerKg: 98, originalPricePerKg: 120, floorPricePerKg: 85, maxPricePerKg: 135, stockKg: 5},
      {id: 'm8-2', fruitKey: 'mango', name: 'Banganapalli Mango', pricePerKg: 58, originalPricePerKg: 72, floorPricePerKg: 45, maxPricePerKg: 82, stockKg: 6},
    ],
  },
  {
    id: 'mock-cart-9',
    vendorId: 'mock-vendor-9',
    name: 'Kavitha Morning Cart - Hospital Lane',
    locationLabel: 'Town Hospital Lane',
    latitude: 17.386,
    longitude: 78.4978,
    isOpen: true,
    isFlashDeal: false,
    listings: [
      {id: 'm9-1', fruitKey: 'orange', name: 'Nagpur Orange', pricePerKg: 52, originalPricePerKg: null, floorPricePerKg: 40, maxPricePerKg: 68, stockKg: 7},
      {id: 'm9-2', fruitKey: 'banana', name: 'Yelakki Banana', pricePerKg: 40, originalPricePerKg: null, floorPricePerKg: 30, maxPricePerKg: 55, stockKg: 6},
    ],
  },
  {
    id: 'mock-cart-10',
    vendorId: 'mock-vendor-10',
    name: 'Mahesh Campus Cart - Sports Complex',
    locationLabel: 'Sports Complex Gate',
    latitude: 17.3968,
    longitude: 78.4932,
    isOpen: true,
    isFlashDeal: true,
    listings: [
      {id: 'm10-1', fruitKey: 'grapes', name: 'Thompson Grapes', pricePerKg: 68, originalPricePerKg: 85, floorPricePerKg: 55, maxPricePerKg: 92, stockKg: 5},
      {id: 'm10-2', fruitKey: 'apple', name: 'Shimla Apple', pricePerKg: 112, originalPricePerKg: 130, floorPricePerKg: 95, maxPricePerKg: 140, stockKg: 4},
    ],
  },
  {
    id: 'mock-cart-11',
    vendorId: 'mock-vendor-11',
    name: 'Ramesh Highway Cart - Ring Road',
    locationLabel: 'Outer Ring Road Junction',
    latitude: 17.4058,
    longitude: 78.4865,
    isOpen: true,
    isFlashDeal: false,
    listings: [
      {id: 'm11-1', fruitKey: 'banana', name: 'Yelakki Banana', pricePerKg: 38, originalPricePerKg: null, floorPricePerKg: 28, maxPricePerKg: 52, stockKg: 14},
    ],
  },
  {
    id: 'mock-cart-12',
    vendorId: 'mock-vendor-12',
    name: 'Farhan Wholesale Cart - Depot East',
    locationLabel: 'East Bus Depot',
    latitude: 17.372,
    longitude: 78.5065,
    isOpen: true,
    isFlashDeal: true,
    listings: [
      {id: 'm12-1', fruitKey: 'mango', name: 'Banganapalli Mango', pricePerKg: 54, originalPricePerKg: 70, floorPricePerKg: 42, maxPricePerKg: 80, stockKg: 18},
    ],
  },
];

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export function filterMockCartsNearby(options: {
  lat: number;
  lng: number;
  radiusMeters: number;
  flashOnly: boolean;
  fruit: FruitKey | 'all';
}): NearbyCart[] {
  let override: {
    lat: number;
    lng: number;
    isOpen: boolean;
    isFlashDeal: boolean;
  } | null = null;

  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(VENDOR_PREVIEW_PING_KEY);
      if (raw) {
        override = JSON.parse(raw);
      }
    } catch {
      override = null;
    }
  }

  return MOCK_CARTS.map((cart, index) => {
    const isManaged = index === 0 && override !== null;
    const lat = isManaged ? override!.lat : cart.latitude;
    const lng = isManaged ? override!.lng : cart.longitude;
    const isOpen = isManaged ? override!.isOpen : cart.isOpen;
    const isFlashDeal = isManaged ? override!.isFlashDeal : cart.isFlashDeal;
    const distanceMeters = haversineMeters(options.lat, options.lng, lat, lng);
    const minPricePerKg =
      cart.listings.length > 0
        ? Math.min(...cart.listings.map((l) => l.pricePerKg))
        : null;

    return {
      id: cart.id,
      vendorId: cart.vendorId,
      name: cart.name,
      locationLabel: cart.locationLabel,
      latitude: lat,
      longitude: lng,
      isOpen,
      isFlashDeal,
      flashExpiresAt: null,
      distanceMeters,
      minPricePerKg,
      listingCount: cart.listings.length,
      listings: [...cart.listings].sort((a, b) => a.pricePerKg - b.pricePerKg),
    };
  })
    .filter((cart) => cart.isOpen)
    .filter((cart) => cart.distanceMeters <= options.radiusMeters)
    .filter((cart) => !options.flashOnly || cart.isFlashDeal)
    .filter(
      (cart) =>
        options.fruit === 'all' ||
        cart.listings.some((l) => l.fruitKey === options.fruit),
    )
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}
