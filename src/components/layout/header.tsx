'use client';

import { Menu } from 'lucide-react';
import { useI18n } from '@/components/i18n/i18n-provider';

interface HeaderProps {
  onOpenMobileNav: () => void;
}

export function Header({ onOpenMobileNav }: HeaderProps) {
  const { dict } = useI18n();

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-[#e6eaf2] bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onOpenMobileNav}
        aria-label={dict.nav.openMenu}
        className="shrink-0 rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:hidden"
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="flex min-w-0 items-center gap-2">
        <span className="truncate text-[13px] font-medium text-slate-600">{dict.meta.orgFull}</span>
      </div>
    </header>
  );
}
