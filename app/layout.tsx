import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'DayTrader Desk — Browser Extension Builder',
  description:
    '1-Click Chrome Browser Extension and 11-skill day trading workbench inspired by Jakeschincariol/day-trader-skill.',
  openGraph: {
    title: 'DayTrader Desk — Browser Extension Builder',
    description:
      '1-Click Chrome Browser Extension and 11-skill day trading workbench inspired by Jakeschincariol/day-trader-skill.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'DayTrader Desk — Browser Extension Builder',
    description:
      '1-Click Chrome Browser Extension and 11-skill day trading workbench inspired by Jakeschincariol/day-trader-skill.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        className="min-h-screen bg-slate-50 text-slate-900 font-sans antialiased selection:bg-sky-100 selection:text-slate-900"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
