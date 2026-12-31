'use client';

import L from 'leaflet';
import {useEffect, useRef} from 'react';
import type {NearbyCart} from '@/lib/types';

interface LiveCartMapProps {
  center: {lat: number; lng: number};
  radiusMeters: number;
  carts: NearbyCart[];
  selectedCartId: string | null;
  onSelectCart: (cartId: string) => void;
  /** Strictly local-only buyer GPS position (never shared with sellers). */
  buyerPosition?: {lat: number; lng: number} | null;
  /** Draw a free on-device walking navigation line from buyerPosition to selected cart. */
  showRouteLine?: boolean;
  heightClassName?: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function buildCartMarkerIcon(cart: NearbyCart, isSelected: boolean) {
  const priceLabel = cart.minPricePerKg != null ? `₹${cart.minPricePerKg}/kg` : 'Open';
  const stackClass = isSelected
    ? 'smartcart-pin-stack smartcart-pin-stack--selected'
    : 'smartcart-pin-stack';
  const pillClass = cart.isFlashDeal
    ? 'smartcart-price-pill smartcart-price-pill--flash'
    : 'smartcart-price-pill';
  const dotClass = cart.isFlashDeal
    ? 'smartcart-pin-dot smartcart-pin-dot--flash'
    : 'smartcart-pin-dot';
  const prefix = cart.isFlashDeal ? '🔥 ' : '';
  const iconSvg = cart.isFlashDeal
    ? `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`
    : `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>`;

  return L.divIcon({
    className: 'smartcart-pin-wrapper',
    html: `<div class="${stackClass}"><span class="${pillClass}">${prefix}${escapeHtml(priceLabel)}</span><div class="${dotClass}">${iconSvg}</div></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -48],
  });
}

function buildPopupHtml(cart: NearbyCart): string {
  const walkMin = Math.max(1, Math.round(cart.distanceMeters / 80));
  const distText =
    cart.distanceMeters >= 1000
      ? `${(cart.distanceMeters / 1000).toFixed(2)} km`
      : `${Math.round(cart.distanceMeters)} m`;

  const listingsHtml =
    cart.listings.length === 0
      ? '<p style="font-size:12px;color:#475569;margin:6px 0 0;">No active stock listed</p>'
      : `<div style="display:flex;flex-direction:column;gap:4px;margin-top:8px;">${cart.listings
          .slice(0, 4)
          .map(
            (item) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;font-size:12px;">
                <span style="color:#0F172A;font-weight:600;">${escapeHtml(item.name)}</span>
                <span style="color:#006E2D;font-weight:800;white-space:nowrap;">₹${item.pricePerKg}/kg · ${item.stockKg}kg</span>
              </div>`,
          )
          .join('')}</div>`;

  const flashPill = cart.isFlashDeal
    ? '<span style="display:inline-block;padding:2px 7px;border-radius:9999px;background:#FFEDD5;color:#9A3412;font-size:10px;font-weight:700;margin-left:6px;">FLASH</span>'
    : '';

  return `
    <div style="min-width:210px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
        <strong style="font-size:13px;color:#0F172A;line-height:1.25;">${escapeHtml(cart.name)}</strong>
        ${flashPill}
      </div>
      <div style="font-size:11px;color:#475569;margin-top:3px;">
        ${escapeHtml(cart.locationLabel)} · <strong>${distText}</strong> (~${walkMin} min walk)
      </div>
      ${listingsHtml}
    </div>
  `;
}

export default function LiveCartMap({
  center,
  radiusMeters,
  carts,
  selectedCartId,
  onSelectCart,
  buyerPosition = null,
  showRouteLine = false,
  heightClassName = 'h-[420px]',
}: LiveCartMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const overlayLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());
  const prevViewRef = useRef<string>('');

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom: 14,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    overlayLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      overlayLayerRef.current = null;
      routeLayerRef.current = null;
      markerMapRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update search radius circle & private local-only buyer GPS marker
  useEffect(() => {
    const map = mapRef.current;
    const overlay = overlayLayerRef.current;
    if (!map || !overlay) return;

    overlay.clearLayers();

    const origin = buyerPosition ?? center;

    L.circle([origin.lat, origin.lng], {
      radius: radiusMeters,
      color: '#006E2D',
      weight: 1.5,
      dashArray: '6 6',
      fillColor: '#16A34A',
      fillOpacity: 0.06,
    }).addTo(overlay);

    if (buyerPosition) {
      const userIcon = L.divIcon({
        className: 'smartcart-pin-wrapper',
        html: '<div class="smartcart-user-dot" aria-label="Your private location"></div>',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      L.marker([buyerPosition.lat, buyerPosition.lng], {icon: userIcon, zIndexOffset: 600})
        .bindPopup('<strong>You are here</strong><br/><span style="font-size:11px;color:#475569;">Private — only visible on your phone</span>')
        .addTo(overlay);
    }

    const viewKey = `${origin.lat.toFixed(4)}:${origin.lng.toFixed(4)}:${radiusMeters}`;
    if (prevViewRef.current !== viewKey) {
      prevViewRef.current = viewKey;
      map.setView(
        [origin.lat, origin.lng],
        radiusMeters <= 1000 ? 15 : radiusMeters <= 2000 ? 14 : 13,
        {animate: true},
      );
    }
  }, [buyerPosition, center, radiusMeters]);

  // Smoothly update / create custom fruit-cart markers without destroying popups unnecessarily
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;

    const activeIds = new Set(carts.map((c) => c.id));
    for (const [id, marker] of markerMapRef.current.entries()) {
      if (!activeIds.has(id)) {
        layer.removeLayer(marker);
        markerMapRef.current.delete(id);
      }
    }

    for (const cart of carts) {
      const isSelected = cart.id === selectedCartId;
      const existing = markerMapRef.current.get(cart.id);

      if (existing) {
        existing.setLatLng([cart.latitude, cart.longitude]);
        existing.setIcon(buildCartMarkerIcon(cart, isSelected));
        existing.setPopupContent(buildPopupHtml(cart));
        existing.setZIndexOffset(isSelected ? 400 : cart.isFlashDeal ? 200 : 100);
      } else {
        const marker = L.marker([cart.latitude, cart.longitude], {
          icon: buildCartMarkerIcon(cart, isSelected),
          zIndexOffset: isSelected ? 400 : cart.isFlashDeal ? 200 : 100,
        })
          .bindPopup(buildPopupHtml(cart))
          .on('click', () => onSelectCart(cart.id));

        marker.addTo(layer);
        markerMapRef.current.set(cart.id, marker);
      }
    }
  }, [carts, selectedCartId, onSelectCart]);

  // Draw local-only dashed navigation route line from buyer's private GPS dot to selected cart
  useEffect(() => {
    const routeLayer = routeLayerRef.current;
    const map = mapRef.current;
    if (!routeLayer || !map) return;

    routeLayer.clearLayers();
    if (!showRouteLine || !buyerPosition || !selectedCartId) return;

    const target = carts.find((c) => c.id === selectedCartId);
    if (!target) return;
    // Guard: never draw a cross-city/state line or zoom out beyond the selected search radius
    if (target.distanceMeters > Math.max(radiusMeters, 5000)) return;

    const line = L.polyline(
      [
        [buyerPosition.lat, buyerPosition.lng],
        [target.latitude, target.longitude],
      ],
      {
        color: '#2563EB',
        weight: 4,
        dashArray: '8 8',
        opacity: 0.85,
      },
    ).addTo(routeLayer);

    map.fitBounds(line.getBounds().pad(0.28), {animate: true, maxZoom: 16});
  }, [buyerPosition, carts, radiusMeters, selectedCartId, showRouteLine]);

  return (
    <div
      ref={containerRef}
      className={`smartcart-leaflet-map w-full ${heightClassName} rounded-2xl overflow-hidden border border-outline-subtle bg-surface-subtle`}
      aria-label="Live pushcart map"
    />
  );
}
