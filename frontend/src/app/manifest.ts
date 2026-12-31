import type {MetadataRoute} from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'SmartCart — Hyperlocal Pushcart Fruits',
    short_name: 'SmartCart',
    description:
      'Find nearby fresh fruit pushcarts on a live map, send 1-tap offers, reserve with a 15-minute pickup OTP, and manage cart stock by voice.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F8FAFC',
    theme_color: '#006E2D',
    lang: 'en-IN',
    categories: ['food', 'shopping', 'lifestyle'],
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Buyer Map',
        short_name: 'Buy',
        url: '/buyer',
        icons: [{src: '/icons/icon-192.png', sizes: '192x192'}],
      },
      {
        name: 'Vendor Cart',
        short_name: 'Sell',
        url: '/vendor',
        icons: [{src: '/icons/icon-192.png', sizes: '192x192'}],
      },
      {
        name: 'Voice Test',
        short_name: 'Voice',
        url: '/voice-test',
        icons: [{src: '/icons/icon-192.png', sizes: '192x192'}],
      },
    ],
  };
}
