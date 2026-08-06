import { useState } from 'react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { ReportsAPI } from '../../api/client.js';
import { useData } from '../../hooks/useData.js';
import { usePalette } from '../../hooks/usePalette.js';
import { formatKES, formatDate, formatMonthLabel, toLocalISODate } from '../../lib/format.js';

// Period ranges as LOCAL date-only strings (toISOString() would shift them
// across the UTC boundary into neighbouring months).
function periodRange(period) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  if (period === 'lastMonth') {
    return {
      from: toLocalISODate(new Date(y, m - 1, 1)),
      to: toLocalISODate(new Date(y, m, 0)),
      label: 'Last month',
    };
  }
  if (period === 'year') {
    return { from: toLocalISODate(new Date(y, 0, 1)), to: toLocalISODate(new Date(y, 11, 31)), label: 'This year' };
  }
  return { from: toLocalISODate(new Date(y, m, 1)), to: toLocalISODate(new Date(y, m + 1, 0)), label: 'This month' };
}

const PERIODS = [
  ['month', 'This month'],
  ['lastMonth', 'Last month'],
  ['year', 'This year'],
];

function Stat({ label, value, tone }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className={`stat-value ${tone || ''}`}>{value}</div>
    </div>
  );
}

const compactKES = (n) => {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(0)}k`;
  return `${n}`;
};

export default function Dashboard() {
  const pal = usePalette();
  const [period, setPeriod] = useState('month');
  const { from, to } = periodRange(period);
  const { data, loading, error } = useData(() => ReportsAPI.dashboard({ from, to }), [from, to]);

  if (loading) return <p>Loading…</p>;
  if (error) return <p className="err-box">{error}</p>;
  if (!data) return null;

  const cats = data.expenseByCategory.filter((c) => c.total > 0);
  const hasTrend = data.trend.some((p) => p.income > 0 || p.expense > 0);

  return (
    <div>
      <div className="page-head">
        <h1>Dashboard</h1>
        <div className="type-toggle">
          {PERIODS.map(([key, label]) => (
            <button key={key} className={period === key ? 'active' : ''} onClick={() => setPeriod(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {data.reminders?.length > 0 && (
        <div className="reminders-banner">
          <strong>Reminders</strong>
          <ul>
            {data.reminders.map((r) => (
              <li key={r.id} className={r.status === 'overdue' ? 'neg' : ''}>
                {r.status === 'overdue'
                  ? `Overdue: ${r.name} (${formatKES(r.amount)}) — was due ${formatDate(r.dueDate)}`
                  : `${r.name} (${formatKES(r.amount)}) due ${r.daysUntil <= 0 ? 'today' : `in ${r.daysUntil}d`}`}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="stat-row">
        <Stat label="Cash position" value={formatKES(data.totalCash)} tone={data.totalCash < 0 ? 'neg' : ''} />
        <Stat label="Income" value={formatKES(data.income)} tone="pos" />
        <Stat label="Expense" value={formatKES(data.expense)} tone="neg" />
        <Stat label="Net" value={formatKES(data.net, { sign: true })} tone={data.net < 0 ? 'neg' : 'pos'} />
      </div>

      <div className="stat-row">
        <Stat label="I owe" value={formatKES(data.loans.owedByMe)} tone="neg" />
        <Stat label="Owed to me" value={formatKES(data.loans.owedToMe)} tone="pos" />
        <Stat label="Active loans" value={data.loans.count} />
      </div>

      <div className="dash-grid">
        <div className="panel">
          <h2>Income vs expense (6 mo.)</h2>
          {hasTrend ? (
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={data.trend} margin={{ top: 8, right: 12, bottom: 4, left: 4 }}>
                <CartesianGrid stroke={pal.grid} vertical={false} />
                <XAxis
                  dataKey="month"
                  tickFormatter={formatMonthLabel}
                  stroke={pal.axis}
                  tick={{ fontSize: 12 }}
                />
                <YAxis tickFormatter={compactKES} stroke={pal.axis} tick={{ fontSize: 12 }} width={44} />
                <Tooltip
                  formatter={(v, name) => [formatKES(v), name]}
                  labelFormatter={formatMonthLabel}
                  contentStyle={{ background: pal.surface, border: `1px solid ${pal.grid}` }}
                />
                <Legend />
                <Line type="monotone" dataKey="income" stroke={pal.income} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="expense" stroke={pal.expense} strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="muted center pad">No income or expenses recorded yet.</p>
          )}
        </div>

        <div className="panel">
          <h2>Spending by category</h2>
          {cats.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie
                  data={cats}
                  dataKey="total"
                  nameKey="name"
                  innerRadius={55}
                  outerRadius={95}
                  paddingAngle={2}
                >
                  {cats.map((c) => (
                    <Cell key={c.categoryId || c.name} fill={c.color || pal.fallback} stroke={pal.surface} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v, name) => [formatKES(v), name]}
                  contentStyle={{ background: pal.surface, border: `1px solid ${pal.grid}` }}
                />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="muted center pad">No spending this month.</p>
          )}
        </div>

        <div className="panel">
          <h2>Accounts</h2>
          <ul className="mini-list">
            {data.accounts
              .filter((a) => !a.isArchived)
              .map((a) => (
                <li key={a.id}>
                  <span>{a.name}</span>
                  <span className={a.balance < 0 ? 'neg' : ''}>{formatKES(a.balance)}</span>
                </li>
              ))}
            {data.accounts.length === 0 && <li className="muted">No accounts yet.</li>}
          </ul>
        </div>

        <div className="panel">
          <h2>Upcoming bills</h2>
          <ul className="mini-list">
            {data.upcomingBills.map((b) => (
              <li key={b.id}>
                <span>
                  {b.name} <span className="muted small">· {formatDate(b.dueDate)}</span>
                </span>
                <span className={b.status === 'overdue' ? 'neg' : ''}>{formatKES(b.amount)}</span>
              </li>
            ))}
            {data.upcomingBills.length === 0 && <li className="muted">Nothing due. 🎉</li>}
          </ul>
        </div>
      </div>
    </div>
  );
}
