import { useMemo, useState } from 'react';
import { AccountsAPI, CategoriesAPI, TransactionsAPI } from '../../api/client.js';
import { useData } from '../../hooks/useData.js';
import { formatKES, formatDate } from '../../lib/format.js';
import QuickAdd from './QuickAdd.jsx';

const BLANK_FILTERS = {
  type: '',
  accountId: '',
  categoryId: '',
  dateFrom: '',
  dateTo: '',
  search: '',
};

const typeSign = { income: '+', expense: '−', transfer: '⇄' };

export default function Transactions() {
  const meta = useData(
    () =>
      Promise.all([AccountsAPI.list(), CategoriesAPI.list()]).then(([a, c]) => ({
        accounts: a.accounts,
        categories: c.categories,
      })),
    [],
  );
  const [filters, setFilters] = useState(BLANK_FILTERS);
  const filterKey = JSON.stringify(filters);
  const txns = useData(() => {
    const clean = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    return TransactionsAPI.list({ ...clean, limit: 200 });
  }, [filterKey]);

  const accountName = useMemo(() => {
    const m = new Map((meta.data?.accounts || []).map((a) => [a.id, a.name]));
    return (id) => m.get(id) || '—';
  }, [meta.data]);
  const categoryName = useMemo(() => {
    const m = new Map((meta.data?.categories || []).map((c) => [c.id, c.name]));
    return (id) => (id ? m.get(id) || '—' : '');
  }, [meta.data]);

  async function del(t) {
    if (!window.confirm('Delete this transaction?')) return;
    await TransactionsAPI.remove(t.id);
    txns.reload();
  }

  const accounts = meta.data?.accounts || [];
  const categories = meta.data?.categories || [];
  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <div>
      <div className="page-head">
        <h1>Transactions</h1>
      </div>

      {accounts.length === 0 && meta.data ? (
        <p className="err-box">Add an account first, then you can log transactions.</p>
      ) : (
        meta.data && (
          <QuickAdd accounts={accounts} categories={categories} onCreated={txns.reload} />
        )
      )}

      <div className="filters">
        <select value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
          <option value="">All types</option>
          <option value="income">Income</option>
          <option value="expense">Expense</option>
          <option value="transfer">Transfer</option>
        </select>
        <select
          value={filters.accountId}
          onChange={(e) => setFilters({ ...filters, accountId: e.target.value })}
        >
          <option value="">All accounts</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <select
          value={filters.categoryId}
          onChange={(e) => setFilters({ ...filters, categoryId: e.target.value })}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={filters.dateFrom}
          onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
        />
        <input
          type="date"
          value={filters.dateTo}
          onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
        />
        <input
          placeholder="Search merchant/note"
          value={filters.search}
          onChange={(e) => setFilters({ ...filters, search: e.target.value })}
        />
        {hasFilters && (
          <button className="link-btn" onClick={() => setFilters(BLANK_FILTERS)}>
            Clear
          </button>
        )}
        <a
          className="btn-ghost export-btn"
          href={`/api/export/transactions.csv?${new URLSearchParams(
            Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
          ).toString()}`}
        >
          Export CSV
        </a>
      </div>

      {txns.loading && <p>Loading…</p>}
      {txns.error && <p className="err-box">{txns.error}</p>}

      <table className="txn-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Account</th>
            <th>Category</th>
            <th>Details</th>
            <th className="right">Amount</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {txns.data?.transactions.map((t) => (
            <tr key={t.id}>
              <td>{formatDate(t.date)}</td>
              <td>
                {accountName(t.accountId)}
                {t.type === 'transfer' && <span className="muted"> → {accountName(t.counterAccountId)}</span>}
              </td>
              <td>{t.isSplitParent ? <span className="pill pill-muted">split</span> : categoryName(t.categoryId)}</td>
              <td className="muted">{t.merchant || t.note || ''}</td>
              <td className={`right amount ${t.type}`}>
                {typeSign[t.type]} {formatKES(t.amount)}
              </td>
              <td className="right">
                <button className="link-btn danger" onClick={() => del(t)}>
                  ×
                </button>
              </td>
            </tr>
          ))}
          {txns.data && txns.data.transactions.length === 0 && (
            <tr>
              <td colSpan="6" className="muted center">
                No transactions{hasFilters ? ' match these filters' : ' yet'}.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {txns.data && txns.data.total > txns.data.transactions.length && (
        <p className="muted small">
          Showing {txns.data.transactions.length} of {txns.data.total}. Narrow with filters.
        </p>
      )}
    </div>
  );
}
