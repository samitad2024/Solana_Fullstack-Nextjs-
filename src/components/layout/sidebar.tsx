'use client';

import { Suspense, use, useEffect } from 'react';
import { useFormStatus } from 'react-dom';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  Award,
  CheckSquare,
  FileSpreadsheet,
  Globe,
  History,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Settings,
  ShieldCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { User } from '@/domain/entities';
import { useI18n } from '@/components/i18n/i18n-provider';
import { LanguageSwitcher } from '@/components/i18n/language-switcher';
import { LinkPendingIcon } from '@/components/ui/link-pending-indicator';
import { translateRole } from '@/lib/i18n/helpers';
import { logoutAction } from '@/server/actions/auth-actions';

interface SidebarProps {
  user: User;
  pendingCount?: number;
  pendingCountPromise?: Promise<number>;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutGrid;
  superAdminOnly?: boolean;
  showPendingBadge?: boolean;
  match: (pathname: string, statusParam: string | null) => boolean;
}

function PendingBadgeValue({ count, active }: { count: number; active: boolean }) {
  if (count <= 0) return null;
  return (
    <span
      className={`inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${
        active ? 'bg-white text-[#4e37ec]' : 'bg-amber-400 text-slate-950'
      }`}
    >
      {count}
    </span>
  );
}

function AsyncPendingBadge({ promise, active }: { promise: Promise<number>; active: boolean }) {
  const count = use(promise);
  return <PendingBadgeValue count={count} active={active} />;
}

function SignOutSubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-label={label}
      className="group flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[12.5px] font-medium text-slate-300/90 transition-colors hover:bg-rose-500/10 hover:text-rose-300 disabled:opacity-60"
    >
      {pending ? (
        <Loader2 className="h-[15px] w-[15px] shrink-0 animate-spin text-rose-300" aria-hidden="true" />
      ) : (
        <LogOut
          className="h-[15px] w-[15px] shrink-0 text-slate-400 transition-colors group-hover:text-rose-400"
          aria-hidden="true"
        />
      )}
      <span className="truncate">{label}</span>
    </button>
  );
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  if (!first) return '?';
  const last = parts[parts.length - 1];
  if (parts.length === 1 || !last) return Array.from(first).slice(0, 2).join('').toUpperCase();
  return `${Array.from(first)[0] ?? ''}${Array.from(last)[0] ?? ''}`.toUpperCase();
}

export function Sidebar({
  user,
  pendingCount,
  pendingCountPromise,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { dict } = useI18n();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const statusParam = searchParams.get('status');
  const roleLabel = translateRole(dict, user.role);
  const settingsActive = pathname.startsWith('/settings/account');
  const initials = getInitials(user.fullName);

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
      showPendingBadge: true,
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
            const locked = Boolean(item.superAdminOnly && user.role !== 'SUPER_ADMIN');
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
                    <LinkPendingIcon spinnerClassName="h-[17px] w-[17px]">
                      <Icon
                        className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                          active ? 'text-white' : 'text-slate-400 group-hover:text-white'
                        }`}
                        aria-hidden="true"
                      />
                    </LinkPendingIcon>
                    <span>{item.label}</span>
                  </span>
                  {item.showPendingBadge &&
                    (pendingCountPromise ? (
                      <Suspense fallback={null}>
                        <AsyncPendingBadge promise={pendingCountPromise} active={active} />
                      </Suspense>
                    ) : pendingCount !== undefined ? (
                      <PendingBadgeValue count={pendingCount} active={active} />
                    ) : null)}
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
            <LinkPendingIcon spinnerClassName="h-[18px] w-[18px] text-[#5138ee]">
              <ShieldCheck className="h-[19px] w-[19px]" strokeWidth={2.2} aria-hidden="true" />
            </LinkPendingIcon>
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

      <nav
        aria-label={dict.nav.mainNavLabel}
        className="flex-1 space-y-7 overflow-y-auto px-3 py-6"
      >
        {renderGroup(dict.nav.groups.operations, operationsItems)}
        {renderGroup(dict.nav.groups.governance, governanceItems)}
      </nav>

      <div className="space-y-2.5 border-t border-white/[0.07] p-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="flex items-center gap-2 text-[12px] font-medium text-slate-400">
            <Globe className="h-3.5 w-3.5 shrink-0 text-slate-400/80" aria-hidden="true" />
            <span>{dict.common.language}</span>
          </span>
          <LanguageSwitcher variant="dark" size="compact" showIcon={false} />
        </div>

        <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.035]">
          <div className="flex items-center gap-2.5 p-2.5">
            <div
              aria-hidden="true"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold tracking-[0.02em] ${
                user.role === 'SUPER_ADMIN'
                  ? 'bg-gradient-to-br from-[#5138ee] to-[#745bf7] text-white shadow-[0_2px_8px_-2px_rgba(81,56,238,0.65)]'
                  : 'bg-indigo-500/20 text-indigo-200 ring-1 ring-inset ring-indigo-400/25'
              }`}
            >
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-semibold leading-tight text-white">
                {user.fullName}
              </p>
              <span
                className={`mt-1 inline-flex items-center rounded px-1.5 py-[1px] text-[9.5px] font-bold leading-tight tracking-[0.06em] ${
                  user.role === 'SUPER_ADMIN'
                    ? 'bg-white/[0.09] text-slate-200'
                    : 'bg-indigo-500/15 text-indigo-200 ring-1 ring-inset ring-indigo-400/25'
                }`}
              >
                {roleLabel}
              </span>
            </div>
          </div>

          <div className="space-y-0.5 border-t border-white/[0.07] p-1.5">
            <Link
              href="/settings/account"
              onClick={onCloseMobile}
              aria-current={settingsActive ? 'page' : undefined}
              className={`group flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[12.5px] font-medium transition-colors ${
                settingsActive
                  ? 'bg-[#5138ee] text-white shadow-[0_4px_12px_-4px_rgba(81,56,238,0.7)]'
                  : 'text-slate-300/90 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <LinkPendingIcon spinnerClassName="h-[15px] w-[15px]">
                <Settings
                  className={`h-[15px] w-[15px] shrink-0 transition-colors ${
                    settingsActive ? 'text-white' : 'text-slate-400 group-hover:text-white'
                  }`}
                  aria-hidden="true"
                />
              </LinkPendingIcon>
              <span className="truncate">{dict.nav.accountSettings}</span>
            </Link>

            <form action={logoutAction}>
              <SignOutSubmitButton label={dict.nav.signOut} />
            </form>
          </div>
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
