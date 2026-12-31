import type {Metadata, Viewport} from 'next';
import {PwaRegister} from '@/components/PwaRegister';
import './globals.css';

export const metadata: Metadata = {
  title: 'SmartCart — Fresh Fruits from Nearby Carts',
  description:
    'Find nearby fresh fruit pushcarts on a live map, send 1-tap offers, reserve with a 15-minute pickup OTP, and manage cart stock by voice.',
  manifest: '/manifest.webmanifest',
  applicationName: 'SmartCart',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'SmartCart',
  },
  icons: {
    icon: [
      {url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png'},
      {url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png'},
    ],
    apple: [{url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png'}],
  },
};

export const viewport: Viewport = {
  themeColor: '#006E2D',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=Noto+Sans+Devanagari:wght@400;600;700&family=Noto+Sans+Telugu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-surface-ground text-on-surface antialiased min-h-screen">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
