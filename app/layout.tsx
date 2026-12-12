import type { Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './design-tokens.css';
import './style.css';
import './companion-dark.css';
import './adventurer-dark.css';
import './polish.css';
import './quest-workspace.css';
import './refero.css';
import './izzy-companion.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

const mono = JetBrains_Mono({
  subsets: ['latin'],
  weight: '400',
  display: 'swap',
  variable: '--font-mono',
});

export const metadata = {
  title: 'LIFE ASCENSION',
  description: 'Real actions. Real progress.',
  applicationName: 'LIFE ASCENSION',
  appleWebApp: {
    capable: true,
    title: 'LIFE ASCENSION',
    statusBarStyle: 'black-translucent' as const,
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#040506',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${inter.variable} ${mono.variable}`}><body>{children}</body></html>;
}
