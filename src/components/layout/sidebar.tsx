'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Award,
  CheckSquare,
  FileSpreadsheet,
  History,
  LayoutGrid,
  Lock,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { UserRole } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';

interface SidebarProps {
  role: UserRole;
  pendingCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutGrid;
  superAdminOnly?: boolean;
  badge?: number;
  match: (pathname: string, statusParam: string | null) => boolean;
}

function AddisSkylineAccent() {
  return (
    <svg
      viewBox="0 0 256 84"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none block h-20 w-full select-none opacity-45"
    >
      <path
        d="M0 84V62h14v-8h10v8h8v-19h14v19h6V46h8v-6h6v6h8v16h7v-26l4-3v-7l3-8 3 8v7l4 3v26h7V52h10v10h12V48h11v14h8v-18h12v18h8V38l10-6 10 6v24h7V50h12v12h9v-9h10v9h14v22H0Z"
        fill="#1e294a"
      />
      <rect x="81" y="10" width="2" height="10" fill="#2a3861" />
      <circle cx="82" cy="9" r="2.2" fill="#324170" />
      <path d="M160 39c0-7 6-12 12-12s12 5 12 12H160Z" fill="#253259" />
      <path d="M0 84V72h256v12H0Z" fill="#0f1528" fillOpacity="0.65" />
    </svg>
  );
}

export function Sidebar({ role, pendingCount, mobileOpen, onCloseMobile }: SidebarProps) {
  const { dict } = useI18n();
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
      label: dict.nav.items.dashboard,
      href: '/',
      icon: LayoutGrid,
      match: (p) => p === '/',
    },
    {
      label: dict.nav.items.activeStudents,
      href: '/students?status=ACTIVE',
      icon: Users,
      match: (p, s) => p.startsWith('/students') && s !== 'COC_READY',
    },
    {
      label: dict.nav.items.cocReady,
      href: '/students?status=COC_READY',
      icon: Award,
      match: (p, s) => p.startsWith('/students') && s === 'COC_READY',
    },
    {
      label: dict.nav.items.verificationQueue,
      href: '/verification',
      icon: CheckSquare,
      ...(pendingCount > 0 ? { badge: pendingCount } : {}),
      match: (p) => p.startsWith('/verification'),
    },
  ];

  const governanceItems: NavItem[] = [
    {
      label: dict.nav.items.financialReports,
      href: '/reports/financial',
      icon: FileSpreadsheet,
      superAdminOnly: true,
      match: (p) => p.startsWith('/reports/financial'),
    },
    {
      label: dict.nav.items.cocRoster,
      href: '/reports/coc-roster',
      icon: Award,
      superAdminOnly: true,
      match: (p) => p.startsWith('/reports/coc-roster'),
    },
    {
      label: dict.nav.items.auditTrail,
      href: '/audit',
      icon: History,
      superAdminOnly: true,
      match: (p) => p.startsWith('/audit'),
    },
    {
      label: dict.nav.items.usersAccess,
      href: '/settings/users',
      icon: UserCog,
      superAdminOnly: true,
      match: (p) => p.startsWith('/settings/users'),
    },
  ];

  function renderGroup(title: string, items: NavItem[]) {
    return (
      <div>
        <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400/75">
          {title}
        </p>
        <ul className="mt-2.5 space-y-1">
          {items.map((item) => {
            const locked = Boolean(item.superAdminOnly && role !== 'SUPER_ADMIN');
            const active = item.match(pathname, statusParam);
            const Icon = item.icon;

            if (locked) {
              return (
                <li key={item.href}>
                  <span
                    title={dict.common.superAdminOnly}
                    aria-disabled="true"
                    className="flex cursor-not-allowed items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium text-slate-500/80"
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500/75" aria-hidden="true" />
                  </span>
                </li>
              );
            }

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onCloseMobile}
                  aria-current={active ? 'page' : undefined}
                  className={`group flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all duration-150 ${
                    active
                      ? 'bg-gradient-to-r from-[#4e37ec] to-[#6348f5] text-white shadow-[0_8px_20px_-6px_rgba(81,56,238,0.65)]'
                      : 'text-slate-300/90 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon
                      className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                        active ? 'text-white' : 'text-slate-400 group-hover:text-white'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${
                        active ? 'bg-white text-[#4e37ec]' : 'bg-amber-400 text-slate-950'
                      }`}
                    >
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
    <div className="flex h-full flex-col bg-[#0f1528] text-slate-100">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-4">
        <Link href="/" onClick={onCloseMobile} className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#0f1528] shadow-sm">
            <ShieldCheck className="h-[19px] w-[19px]" strokeWidth={2.2} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold leading-tight text-white">
              {dict.meta.orgShort}
            </p>
            <p className="mt-0.5 truncate text-[10.5px] font-medium text-slate-400">
              {dict.meta.orgSubtitle}
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label={dict.nav.closeMenu}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.08] hover:text-white lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label={dict.nav.mainNavLabel} className="flex-1 space-y-7 overflow-y-auto px-3 py-6">
        {renderGroup(dict.nav.groups.operations, operationsItems)}
        {renderGroup(dict.nav.groups.governance, governanceItems)}
      </nav>

      <div className="relative overflow-hidden border-t border-white/[0.07]">
        <AddisSkylineAccent />
        <div className="relative z-10 px-4 pb-4 pt-2 text-[11px] leading-relaxed text-slate-400">
          <p className="font-semibold text-slate-200">{dict.meta.location}</p>
          <p className="mt-0.5 font-mono text-[10.5px] text-slate-400/90">
            {dict.meta.currencyLine}
          </p>
          <p className="font-mono text-[10.5px] text-slate-400/90">{dict.meta.timezoneLine}</p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="no-print sticky top-0 hidden h-screen w-[252px] shrink-0 lg:block">
        {navContent}
      </aside>
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-[#0f1528]/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-[264px] max-w-[82vw] shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
