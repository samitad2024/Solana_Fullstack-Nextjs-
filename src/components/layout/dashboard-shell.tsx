'use client';

import { Suspense, useState } from 'react';
import type { User } from '@/domain/entities';
import { Header } from './header';
import { Sidebar } from './sidebar';

export function DashboardShell({
  user,
  pendingCount,
  children,
}: {
  user: User;
  pendingCount: number;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-slate-900 focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <Suspense fallback={<div className="hidden w-64 shrink-0 bg-slate-900 lg:block" />}>
        <Sidebar
          role={user.role}
          pendingCount={pendingCount}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col">
        <Header user={user} onOpenMobileNav={() => setMobileOpen(true)} />
        <main id="main-content" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 lg:px-6">
          {children}
        </main>
        <footer className="no-print border-t border-slate-200 bg-white px-4 py-3 text-center text-[11px] text-slate-500">
          Solana Machinery Rentals &amp; License Center · Bole Sub-City, Addis Ababa · Currency: ETB
          · Timezone: Africa/Addis_Ababa (UTC+3)
        </footer>
      </div>
    </div>
  );
}

