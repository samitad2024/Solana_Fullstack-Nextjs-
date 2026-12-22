'use client';

import Link from 'next/link';
import { LogOut, Menu, Settings } from 'lucide-react';
import type { User } from '@/domain/entities';
import { logoutAction } from '@/server/actions/auth-actions';

interface HeaderProps {
  user: User;
  onOpenMobileNav: () => void;
}

export function Header({ user, onOpenMobileNav }: HeaderProps) {
  const roleLabel = user.role === 'SUPER_ADMIN' ? 'SUPER ADMIN' : 'SUB ADMIN';

  return (
    <header className="no-print flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label="Open navigation menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <span className="text-xs font-medium text-slate-500 hidden sm:inline">
          Solana Machinery Rentals &amp; License Center
        </span>
      </div>

      <div className="flex items-center gap-3">
        <div className="text-right">
          <p className="text-xs font-semibold text-slate-900">{user.fullName}</p>
          <p className="font-mono text-[10px] text-slate-500">@{user.username}</p>
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wide ${user.role === 'SUPER_ADMIN'
              ? 'bg-slate-900 text-white'
              : 'bg-blue-50 text-blue-800 border border-blue-200'
            }`}
        >
          {roleLabel}
        </span>
        <Link
          href="/settings/account"
          aria-label="Account settings"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
        </Link>
        <form action={logoutAction}>
          <button
            type="submit"
            aria-label="Sign out"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </form>
      </div>
    </header>
  );
}

