'use client';

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatETB } from '@/lib/format/money';

export interface RevenuePoint {
  month: string;
  amount: number;
}

export function RevenueTrendsChart({ data }: { data: RevenuePoint[] }) {
  return (
    <div className="card-minimal p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Verified Revenue Trends</h2>
          <p className="text-xs text-slate-500">Monthly verified collections (ETB)</p>
        </div>
      </div>

      <div className="h-64 w-full" role="img" aria-label="Verified revenue trends chart in ETB">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} />
            <YAxis
              tick={{ fontSize: 11, fill: '#64748b' }}
              tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
            />
            <Tooltip
              formatter={(value: unknown) => [formatETB(String(value ?? 0)), 'Verified']}
            />
            <Area
              type="monotone"
              dataKey="amount"
              stroke="#0f172a"
              fill="#e2e8f0"
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <table className="sr-only">
        <caption>Verified revenue by month</caption>
        <thead>
          <tr>
            <th>Month</th>
            <th>Verified Amount</th>
          </tr>
        </thead>
        <tbody>
          {data.map((row) => (
            <tr key={row.month}>
              <td>{row.month}</td>
              <td>{formatETB(row.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

