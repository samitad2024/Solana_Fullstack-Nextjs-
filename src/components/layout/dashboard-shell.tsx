'use client';

import { Suspense, useState } from 'react';
import type { User } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { Header } from './header';
import { Sidebar } from './sidebar';

export function DashboardShell({
  user,
  pendingCount,
  pendingCountPromise,
  children,
}: {
  user: User;
  pendingCount?: number;
  pendingCountPromise?: Promise<number>;
  children: React.ReactNode;
}) {
  const { dict } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-[#f4f6fb]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#0f1528] focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        {dict.common.skipToContent}
      </a>

      <Suspense
        fallback={<div className="hidden h-screen w-[252px] shrink-0 bg-[#0f1528] lg:block" />}
      >
        <Sidebar
          user={user}
          {...(pendingCount !== undefined ? { pendingCount } : {})}
          {...(pendingCountPromise !== undefined ? { pendingCountPromise } : {})}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col">
        <Header onOpenMobileNav={() => setMobileOpen(true)} />
        <main
          id="main-content"
          className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-7"
        >
          {children}
        </main>
        <footer className="no-print border-t border-[#e6eaf2] bg-white/80 px-4 py-3 text-center text-[11px] text-slate-500">
          {dict.meta.footerLine}
        </footer>
      </div>
    </div>
  );
}
