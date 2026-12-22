import Link from 'next/link';
import { Award, CheckCircle2, Clock, Users, Wallet, AlertCircle } from 'lucide-react';
import { RevenueTrendsChart, type RevenuePoint } from '@/components/dashboard/revenue-trends-chart';
import { EmptyState } from '@/components/ui/empty-state';
import { StatCard } from '@/components/ui/stat-card';
import { StatusPill } from '@/components/ui/status-pill';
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

  const [stats, recentPayments] = await Promise.all([
    container.getSystemStats.execute(),
    container.getPayments.execute({ page: 1, pageSize: 8 }, session.user),
  ]);

  const monthlySeries: RevenuePoint[] = [];
  if (isSuperAdmin) {
    const rows = await prisma.$queryRaw<Array<{ month: string; total: string }>>`
      SELECT to_char(date_trunc('month', payment_date), 'YYYY-MM') AS month,
             COALESCE(SUM(paid_amount), 0)::text AS total
      FROM payments
      WHERE verification_status = 'VERIFIED'
      GROUP BY 1
      ORDER BY 1 ASC
      LIMIT 12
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

      <section className="card-minimal overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">Recent Payments</h2>
          <Link href="/verification" className="text-xs font-semibold text-slate-700 hover:underline">
            View queue
          </Link>
        </div>

        {recentPayments.data.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Wallet}
              title="No payments recorded yet"
              description="Register a trainee or record an installment payment to see activity here."
            />
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {recentPayments.data.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div>
                  {p.studentId ? (
                    <Link
                      href={`/students/${p.studentId}`}
                      className="font-semibold text-slate-900 hover:underline"
                    >
                      {p.studentName ?? 'Unknown Trainee'}
                    </Link>
                  ) : (
                    <span className="font-semibold text-slate-900">
                      {p.studentName ?? 'Purged Trainee'}
                    </span>
                  )}
                  <p className="font-mono text-[11px] text-slate-500">
                    {p.studentCode ?? '—'} · {p.paymentMethod} · {p.recordedByName ?? 'Operator'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold text-slate-900">
                    {formatETB(p.paidAmount)}
                  </span>
                  <StatusPill status={p.verificationStatus} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
