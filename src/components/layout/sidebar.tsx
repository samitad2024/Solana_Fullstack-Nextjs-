'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Award,
  CheckSquare,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { UserRole } from '@/domain/entities';

interface SidebarProps {
  role: UserRole;
  pendingCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  superAdminOnly?: boolean;
  badge?: number;
  match: (pathname: string, statusParam: string | null) => boolean;
}

export function Sidebar({ role, pendingCount, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get('status');

  useEffect(() => {
    if (!mobileOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onCloseMobile();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, onCloseMobile]);

  const operationsItems: NavItem[] = [
    {
      label: 'Dashboard',
      href: '/',
      icon: LayoutDashboard,
      match: (p) => p === '/',
    },
    {
      label: 'Active Students',
      href: '/students?status=ACTIVE',
      icon: Users,
      match: (p, s) => p.startsWith('/students') && s !== 'COC_READY',
    },
    {
      label: 'COC Ready',
      href: '/students?status=COC_READY',
      icon: Award,
      match: (p, s) => p.startsWith('/students') && s === 'COC_READY',
    },
    {
      label: 'Verification Queue',
      href: '/verification',
      icon: CheckSquare,
      ...(pendingCount > 0 ? { badge: pendingCount } : {}),
      match: (p) => p.startsWith('/verification'),
    },
  ];

  const governanceItems: NavItem[] = [
    {
      label: 'Financial Reports',
      href: '/reports/financial',
      icon: FileSpreadsheet,
      superAdminOnly: true,
      match: (p) => p.startsWith('/reports/financial'),
    },
    {
      label: 'COC Roster',
      href: '/reports/coc-roster',
      icon: Award,
      superAdminOnly: true,
      match: (p) => p.startsWith('/reports/coc-roster'),
    },
    {
      label: 'Audit Trail',
      href: '/audit',
      icon: History,
      superAdminOnly: true,
      match: (p) => p.startsWith('/audit'),
    },
    {
      label: 'Users & Access',
      href: '/settings/users',
      icon: UserCog,
      superAdminOnly: true,
      match: (p) => p.startsWith('/settings/users'),
    },
  ];

  function renderGroup(title: string, items: NavItem[]) {
    return (
      <div>
        <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {title}
        </p>
        <ul className="mt-2 space-y-1">
          {items.map((item) => {
            const locked = Boolean(item.superAdminOnly && role !== 'SUPER_ADMIN');
            const active = item.match(pathname, statusParam);
            const Icon = item.icon;

            if (locked) {
              return (
                <li key={item.href}>
                  <span
                    title="Restricted to Super Administrator"
                    aria-disabled="true"
                    className="flex cursor-not-allowed items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-slate-500"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                  </span>
                </li>
              );
            }

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onCloseMobile}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition ${active
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                    }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span className="rounded-full bg-amber-500 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-950">
                      {item.badge}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  const navContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-4">
        <Link href="/" onClick={onCloseMobile} className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-slate-900">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-bold leading-tight text-white">Solana Machinery</p>
            <p className="text-[10px] text-slate-400">Rentals &amp; License Center</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {renderGroup('OPERATIONS', operationsItems)}
        {renderGroup('GOVERNANCE & RECORDS', governanceItems)}
      </nav>

      <div className="border-t border-slate-800 px-4 py-3 text-[11px] text-slate-400">
        <p className="font-semibold text-slate-300">Bole Sub-City, Addis Ababa</p>
        <p className="mt-0.5 font-mono">Currency: ETB</p>
        <p className="font-mono">Timezone: Africa/Addis_Ababa (UTC+3)</p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print hidden w-64 shrink-0 lg:block">{navContent}</aside>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
}

