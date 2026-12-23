import Link from 'next/link';
import { Award, CheckCircle2, Clock, Users, Wallet, AlertCircle } from 'lucide-react';
import { RevenueTrendsChart, type RevenuePoint } from '@/components/dashboard/revenue-trends-chart';
import { StatCard } from '@/components/ui/stat-card';
import { createContainer } from '@/infrastructure/container';
import { prisma } from '@/infrastructure/prisma/client';
import { formatETB } from '@/lib/format/money';
import { getSession } from '@/server/auth/get-session';

export const instant = false;

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) return null;

  const isSuperAdmin = session.user.role === 'SUPER_ADMIN';
  const container = createContainer();

  const stats = await container.getSystemStats.execute();

  const monthlySeries: RevenuePoint[] = [];
  if (isSuperAdmin) {
    const rows = await prisma.$queryRaw<Array<{ month: string; total: string }>>`
      SELECT month, total
      FROM (
        SELECT to_char(date_trunc('month', payment_date), 'YYYY-MM') AS month,
               COALESCE(SUM(paid_amount), 0)::text AS total
        FROM payments
        WHERE verification_status = 'VERIFIED'
        GROUP BY 1
        ORDER BY 1 DESC
        LIMIT 12
      ) recent
      ORDER BY month ASC
    `;
    for (const r of rows) {
      monthlySeries.push({ month: r.month, amount: Number(r.total) });
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Operations Dashboard</h1>
          <p className="text-xs text-slate-500">
            Real-time trainee roster and payment verification overview
          </p>
        </div>
        <Link
          href="/students?register=1"
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          Register trainee
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Trainees"
          value={stats.totalStudents}
          icon={Users}
          accentClass="text-slate-700"
        />
        <StatCard
          label="Active Roster"
          value={stats.activeStudents}
          icon={CheckCircle2}
          accentClass="text-blue-600"
        />
        <StatCard
          label="COC Ready"
          value={stats.cocReadyStudents}
          icon={Award}
          accentClass="text-violet-600"
        />
        <Link href="/verification" className="block">
          <StatCard
            label="Pending Approvals"
            value={stats.pendingApprovalsCount}
            {...(isSuperAdmin ? { subtext: formatETB(stats.pendingApprovalsAmount) } : {})}
            icon={Clock}
            accentClass="text-amber-600"
          />
        </Link>
      </div>

      {isSuperAdmin && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <StatCard
            label="Total Verified Collected"
            value={formatETB(stats.totalVerifiedCollected)}
            icon={Wallet}
            accentClass="text-emerald-600"
          />
          <StatCard
            label="Total Outstanding Balance"
            value={formatETB(stats.totalOutstandingBalance)}
            icon={AlertCircle}
            accentClass="text-red-600"
          />
        </div>
      )}

      {isSuperAdmin && monthlySeries.length > 0 && <RevenueTrendsChart data={monthlySeries} />}
    </div>
  );
}
