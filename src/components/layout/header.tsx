'use client';

import Link from 'next/link';
import { LogOut, Menu, Settings } from 'lucide-react';
import type { User } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { translateRole } from '@/lib/i18n/helpers';
import { logoutAction } from '@/server/actions/auth-actions';

interface HeaderProps {
  user: User;
  onOpenMobileNav: () => void;
}

export function Header({ user, onOpenMobileNav }: HeaderProps) {
  const { dict } = useI18n();
  const roleLabel = translateRole(dict, user.role);

  return (
    <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-[#e6eaf2] bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label={dict.nav.openMenu}
          className="rounded-xl p-2 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="hidden min-w-0 md:flex md:items-center md:gap-2">
          <span className="truncate text-[13px] font-medium text-slate-600">
            {dict.meta.orgFull}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5">
        <LanguageSwitcher />

        <span
          title={user.fullName}
          className={`hidden items-center rounded-full px-3 py-1 text-[10.5px] font-bold tracking-[0.06em] sm:inline-flex ${
            user.role === 'SUPER_ADMIN'
              ? 'bg-[#0f1528] text-white'
              : 'border border-indigo-200 bg-indigo-50 text-indigo-800'
          }`}
        >
          {roleLabel}
        </span>

        <Link
          href="/settings/account"
          aria-label={dict.nav.accountSettings}
          title={dict.nav.accountSettings}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-transparent text-slate-500 transition hover:border-[#e6eaf2] hover:bg-slate-50 hover:text-slate-900"
        >
          <Settings className="h-[18px] w-[18px]" aria-hidden="true" />
        </Link>

        <form action={logoutAction}>
          <button
            type="submit"
            aria-label={dict.nav.signOut}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#e6eaf2] bg-white px-3 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
          >
            <LogOut className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span className="hidden sm:inline">{dict.nav.signOut}</span>
          </button>
        </form>
      </div>
    </header>
  );
}
