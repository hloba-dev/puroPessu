import type {Metadata} from 'next';
import type {ReactNode} from 'react';
import {fontFamilies, fontVariables} from '@/app/fonts';
import '@/app/globals.css';

export const metadata: Metadata = {
  title: {default: 'Puro — учёт часов', template: '%s — Puro'},
  robots: {index: false, follow: false}
};

// The worker area is its own root layout, like the admin panel: Russian UI, dark, no public header, never indexed.
export default function StaffRootLayout({children}: {children: ReactNode}) {
  return (
    <html lang="ru" className={`${fontVariables} theme-dark`} style={fontFamilies} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}
