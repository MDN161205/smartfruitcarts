import type {AuthUser, FruitKey, Language, NearbyCart, UserRole} from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export interface RequestOtpResponse {
  ok: boolean;
  phone: string;
  channel?: 'email' | 'demo';
  maskedEmail?: string;
  expiresInSeconds: number;
  demoOtpHint?: string;
}

export interface VerifyOtpResponse {
  token: string;
  user: AuthUser;
}

export interface NearbyCartsResponse {
  count: number;
  center: {lat: number; lng: number};
  radiusMeters: number;
  carts: NearbyCart[];
}

export interface PingCartResponse {
  ok: boolean;
  pingedAt: string;
  cart: {
    id: string;
    name: string;
    latitude: number;
    longitude: number;
    isOpen: boolean;
    isFlashDeal: boolean;
    updatedAt: string;
  };
}

export interface AiVoiceParseResponse {
  fruit_name: FruitKey;
  fruit_display_name: string;
  quantity_kg: number | null;
  price_per_kg: number | null;
  needs_review: boolean;
  confidence: 'high' | 'partial' | 'low';
  source: 'gemini' | 'fallback';
  raw_transcript: string;
  warning?: string;
}

export interface FlashDropResponse {
  ok: boolean;
  cartsUpdated: number;
  listingsDropped: number;
  dropPercent: number;
  flashExpiresAt: string;
}

async function requestJson<T>(
  path: string,
  options: {method?: string; body?: unknown; token?: string} = {},
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body !== undefined ? {'Content-Type': 'application/json'} : {}),
      ...(options.token ? {Authorization: `Bearer ${options.token}`} : {}),
    },
    ...(options.body !== undefined ? {body: JSON.stringify(options.body)} : {}),
    cache: 'no-store',
  });

  const data = (await res.json().catch(() => ({}))) as {error?: string; message?: string} & T;
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export function requestOtp(
  phone: string,
  role: UserRole,
  language: Language,
  email?: string,
) {
  return requestJson<RequestOtpResponse>('/api/auth/request-otp', {
    method: 'POST',
    body: {
      phone,
      role,
      language,
      ...(email?.trim() ? {email: email.trim()} : {}),
    },
  });
}

export function verifyOtp(
  phone: string,
  otp: string,
  role: UserRole,
  language: Language,
  email?: string,
) {
  return requestJson<VerifyOtpResponse>('/api/auth/verify-otp', {
    method: 'POST',
    body: {
      phone,
      otp,
      role,
      language,
      ...(email?.trim() ? {email: email.trim()} : {}),
    },
  });
}

export function fetchNearbyCarts(params: {
  lat: number;
  lng: number;
  radiusMeters?: number;
  flashOnly?: boolean;
  fruit?: FruitKey | 'all';
}): Promise<NearbyCartsResponse> {
  const search = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
    radiusMeters: String(params.radiusMeters ?? 2000),
    flashOnly: String(Boolean(params.flashOnly)),
  });
  if (params.fruit && params.fruit !== 'all') {
    search.set('fruit', params.fruit);
  }
  return requestJson<NearbyCartsResponse>(`/api/carts/nearby?${search.toString()}`);
}

export function fetchCartById(
  cartId: string,
  coords: {lat: number; lng: number} = {lat: 17.385, lng: 78.4867},
): Promise<{cart: NearbyCart}> {
  const search = new URLSearchParams({
    lat: String(coords.lat),
    lng: String(coords.lng),
  });
  return requestJson<{cart: NearbyCart}>(`/api/carts/${cartId}?${search.toString()}`);
}

export function pingVendorCart(
  payload: {
    cartId?: string;
    lat: number;
    lng: number;
    isOpen?: boolean;
    isFlashDeal?: boolean;
  },
  token: string,
) {
  return requestJson<PingCartResponse>('/api/carts/ping', {
    method: 'POST',
    body: payload,
    token,
  });
}

export function triggerFlashDrop(token: string, scope: 'mine' | 'all' = 'mine', dropPercent = 15) {
  return requestJson<FlashDropResponse>('/api/carts/flash-drop', {
    method: 'POST',
    body: {scope, dropPercent},
    token,
  });
}

export function parseVoiceWithAi(
  transcript: string,
  locale: 'te-IN' | 'en-IN' | 'hi-IN' = 'te-IN',
) {
  return requestJson<AiVoiceParseResponse>('/api/ai/parse-voice', {
    method: 'POST',
    body: {transcript, locale},
  });
}

export function createOffer(
  payload: {listingId: string; qtyKg: number; offeredPricePerKg: number},
  token: string,
) {
  return requestJson('/api/offers', {method: 'POST', body: payload, token});
}

export function acceptOffer(offerId: string, token: string) {
  return requestJson(`/api/offers/${offerId}/accept`, {method: 'POST', token});
}

export function rejectOffer(offerId: string, token: string) {
  return requestJson(`/api/offers/${offerId}/reject`, {method: 'POST', token});
}

export function createReservation(payload: {listingId: string; qtyKg: number}, token: string) {
  return requestJson('/api/reservations', {method: 'POST', body: payload, token});
}

export function verifyReservationOtp(reservationId: string, pickupOtp: string, token: string) {
  return requestJson(`/api/reservations/${reservationId}/verify`, {
    method: 'POST',
    body: {pickupOtp},
    token,
  });
}

export function cancelReservation(reservationId: string, token: string) {
  return requestJson(`/api/reservations/${reservationId}/cancel`, {
    method: 'POST',
    token,
  });
}

export function upsertListing(
  payload: {
    fruitKey: FruitKey;
    name: string;
    pricePerKg: number;
    floorPricePerKg: number;
    maxPricePerKg: number;
    stockKg: number;
  },
  token: string,
) {
  return requestJson('/api/listings', {method: 'POST', body: payload, token});
}
