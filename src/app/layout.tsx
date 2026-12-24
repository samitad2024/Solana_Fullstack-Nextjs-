import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono, Noto_Sans_Ethiopic } from 'next/font/google';
import { Toaster } from 'sonner';
import { I18nProvider } from '@/components/i18n/i18n-provider';
import { getLocale } from '@/lib/i18n/server';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: '--font-plus-jakarta',
  subsets: ['latin'],
  display: 'swap',
});

const notoSansEthiopic = Noto_Sans_Ethiopic({
  variable: '--font-noto-ethiopic',
  subsets: ['ethiopic'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  variable: '--font-jetbrains-mono',
  subsets: ['latin'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Solana Machinery Rentals & License Center',
  description:
    'Training-centre back-office system for heavy-machinery operator registration, payment verification, and COC examination readiness.',
};

async function LocaleProviderBoundary({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <I18nProvider initialLocale={locale}>
      {children}
      <Toaster position="top-right" richColors closeButton />
    </I18nProvider>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${notoSansEthiopic.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-slate-50 text-slate-900">
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#f4f6fb]">
              <div
                aria-label="Loading"
                className="h-7 w-7 animate-spin rounded-full border-2 border-[#e6eaf2] border-t-[#5138ee]"
              />
            </div>
          }
        >
          <LocaleProviderBoundary>{children}</LocaleProviderBoundary>
        </Suspense>
      </body>
    </html>
  );
}
