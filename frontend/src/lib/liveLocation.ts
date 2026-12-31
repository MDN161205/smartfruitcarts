import {getSupabaseClient} from './supabase';
import type {NearbyListing} from './types';

export const LIVE_LOCATION_CHANNEL = 'smartcart:live-locations';

/**
 * One-way payload broadcast ONLY from Vendor -> Buyer via Supabase Realtime Broadcast.
 * Buyers NEVER send or broadcast their location on this channel.
 */
export interface VendorLocationBroadcast {
  cartId: string;
  vendorId: string;
  name: string;
  locationLabel: string;
  lat: number;
  lng: number;
  accuracyMeters?: number | null;
  isOpen: boolean;
  isFlashDeal: boolean;
  listings: NearbyListing[];
  updatedAt: string;
}

export interface VendorOfflineBroadcast {
  cartId: string;
  updatedAt: string;
}

/**
 * Creates a reusable Supabase Realtime Broadcast publisher for the Vendor phone.
 * Safely degrades to a no-op if Supabase env keys aren't configured.
 */
export function createVendorLocationBroadcaster() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      isConnected: () => false,
      publish: async (_payload: VendorLocationBroadcast) => false,
      publishOffline: async (_payload: VendorOfflineBroadcast) => false,
      close: () => undefined,
    };
  }

  let ready = false;
  const channel = supabase.channel(LIVE_LOCATION_CHANNEL, {
    config: {broadcast: {self: true, ack: false}},
  });

  channel.subscribe((status) => {
    ready = status === 'SUBSCRIBED';
  });

  return {
    isConnected: () => ready,
    publish: async (payload: VendorLocationBroadcast): Promise<boolean> => {
      try {
        const res = await channel.send({
          type: 'broadcast',
          event: 'vendor_location',
          payload,
        });
        return res === 'ok';
      } catch {
        return false;
      }
    },
    publishOffline: async (payload: VendorOfflineBroadcast): Promise<boolean> => {
      try {
        const res = await channel.send({
          type: 'broadcast',
          event: 'vendor_offline',
          payload,
        });
        return res === 'ok';
      } catch {
        return false;
      }
    },
    close: () => {
      void supabase.removeChannel(channel);
    },
  };
}

/**
 * Buyer-only listener receiving live vendor pushcart coordinates & newly added fruits.
 * Buyer's own GPS is NEVER transmitted.
 */
export function subscribeVendorLocations(handlers: {
  onLocation: (payload: VendorLocationBroadcast) => void;
  onOffline: (payload: VendorOfflineBroadcast) => void;
}): () => void {
  const supabase = getSupabaseClient();
  if (!supabase) return () => undefined;

  const channel = supabase
    .channel(`${LIVE_LOCATION_CHANNEL}:buyer`)
    .on('broadcast', {event: 'vendor_location'}, (msg) => {
      if (msg?.payload) {
        handlers.onLocation(msg.payload as VendorLocationBroadcast);
      }
    })
    .on('broadcast', {event: 'vendor_offline'}, (msg) => {
      if (msg?.payload) {
        handlers.onOffline(msg.payload as VendorOfflineBroadcast);
      }
    })
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

/**
 * 100% free OpenStreetMap (OSRM foot) walking directions URL — zero API key or billing needed.
 */
export function buildOsmWalkingDirectionsUrl(
  from: {lat: number; lng: number} | null,
  to: {lat: number; lng: number},
): string {
  if (from) {
    return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${from.lat}%2C${from.lng}%3B${to.lat}%2C${to.lng}`;
  }
  return `https://www.openstreetmap.org/?mlat=${to.lat}&mlon=${to.lng}#map=17/${to.lat}/${to.lng}`;
}
