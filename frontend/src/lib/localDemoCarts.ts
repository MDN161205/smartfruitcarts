import {MOCK_CARTS, haversineMeters} from './mockCarts';
import type {NearbyCart} from './types';

/**
 * Generates realistic LOCAL preview pushcarts clustered strictly around a user's
 * current live GPS coordinates (inside 1 km, 2 km, and 5 km rings).
 * Purely client-side — buyer GPS is NEVER uploaded or shared with anyone.
 */
export function buildLocalPreviewCartsNear(origin: {lat: number; lng: number}): NearbyCart[] {
  // Offsets in degrees (~111 km per deg lat, scaled by cos(lat) for lng)
  const cosLat = Math.max(0.2, Math.cos((origin.lat * Math.PI) / 180));
  const offsets: Array<{
    northMeters: number;
    eastMeters: number;
    label: string;
    isFlash: boolean;
  }> = [
    {northMeters: 280, eastMeters: 160, label: 'Nearby Bus Stop', isFlash: true},
    {northMeters: -420, eastMeters: 310, label: 'Main Road Cross', isFlash: false},
    {northMeters: 740, eastMeters: -380, label: 'Market Lane', isFlash: true},
    {northMeters: -1180, eastMeters: -620, label: 'Park Gate', isFlash: false},
    {northMeters: 1520, eastMeters: 910, label: 'College Circle', isFlash: true},
    {northMeters: -2750, eastMeters: 1450, label: 'Outer Junction', isFlash: false},
  ];

  return offsets.map((off, idx) => {
    const template = MOCK_CARTS[idx % MOCK_CARTS.length];
    const lat = origin.lat + off.northMeters / 111320;
    const lng = origin.lng + off.eastMeters / (111320 * cosLat);
    const distanceMeters = haversineMeters(origin.lat, origin.lng, lat, lng);
    const minPricePerKg =
      template.listings.length > 0
        ? Math.min(...template.listings.map((l) => l.pricePerKg))
        : null;

    return {
      id: `local-near-${idx + 1}`,
      vendorId: `local-vendor-${idx + 1}`,
      name: template.name.replace(/ - .+$/, ` - ${off.label}`),
      locationLabel: off.label,
      latitude: lat,
      longitude: lng,
      isOpen: true,
      isFlashDeal: off.isFlash,
      flashExpiresAt: null,
      distanceMeters,
      minPricePerKg,
      listingCount: template.listings.length,
      listings: template.listings,
    };
  });
}
