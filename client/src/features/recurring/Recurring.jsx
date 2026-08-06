import { useState } from 'react';
import { FREQUENCIES } from '@finances/shared';
import { AccountsAPI, CategoriesAPI, RecurringAPI } from '../../api/client.js';
import { useData } from '../../hooks/useData.js';
import { formatKES, formatDate, todayISO } from '../../lib/format.js';
import Modal from '../../components/Modal.jsx';

const EMPTY = { name: '', accountId: '', categoryId: '', amount: '', frequency: 'monthly', nextRunDate: todayISO() };

// Recurring income templates. The server materializes real income transactions
// when each template comes due (on dashboard load or the daily tick).
export default function Recurring() {
  const meta = useData(
    () =>
      Promise.all([AccountsAPI.list(), CategoriesAPI.list('income')]).then(([a, c]) => ({
        accounts: a.accounts,
        categories: c.categories,
      })),
    [],
  );
  const { data, loading, error, reload } = useData(() => RecurringAPI.list());
  const [editing, setEditing] = useState(null);
  const [formError, setFormError] = useState('');

  const accounts = meta.data?.accounts || [];
  const categories = meta.data?.categories || [];
  const accName = (id) => accounts.find((a) => a.id === id)?.name || '—';

  async function save(e) {
    e.preventDefault();
    setFormError('');
    const body = {
      name: editing.name,
      accountId: editing.accountId,
      categoryId: editing.categoryId || undefined,
      amount: Number(editing.amount),
      frequency: editing.frequency,
      nextRunDate: editing.nextRunDate,
    };
    try {
      if (editing.id) await RecurringAPI.update(editing.id, body);
      else await RecurringAPI.create(body);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    }
  }
  async function toggle(t) {
    await RecurringAPI.update(t.id, { active: !t.active });
    reload();
  }
  async function del(t) {
    if (!window.confirm(`Delete "${t.name}"?`)) return;
    await RecurringAPI.remove(t.id);
    reload();
  }

  return (
    <div>
      <div className="page-head">
        <h1>Recurring income</h1>
        <button className="btn-primary" onClick={() => setEditing({ ...EMPTY })}>
          + Add
        </button>
      </div>
      <p className="muted">Salary and other regular income is auto-added on its schedule.</p>

      {loading && <p>Loading…</p>}
      {error && <p className="err-box">{error}</p>}

      <table className="txn-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Into</th>
            <th>Frequency</th>
            <th>Next run</th>
            <th className="right">Amount</th>
            <th>Active</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data?.templates.map((t) => (
            <tr key={t.id}>
              <td>{t.name}</td>
              <td>{accName(t.accountId)}</td>
              <td className="muted">{t.frequency}</td>
              <td>{formatDate(t.nextRunDate)}</td>
              <td className="right">{formatKES(t.amount)}</td>
              <td>
                <span className={`pill ${t.active ? 'pill-status-active' : 'pill-muted'}`}>
                  {t.active ? 'on' : 'off'}
                </span>
              </td>
              <td className="right nowrap">
                <button className="link-btn" onClick={() => toggle(t)}>
                  {t.active ? 'Pause' : 'Resume'}
                </button>
                <button className="link-btn" onClick={() => setEditing({ ...t, nextRunDate: t.nextRunDate?.slice(0, 10) })}>
                  Edit
                </button>
                <button className="link-btn danger" onClick={() => del(t)}>
                  ×
                </button>
              </td>
            </tr>
          ))}
          {data && data.templates.length === 0 && (
            <tr>
              <td colSpan="7" className="muted center">
                No recurring income set up.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {editing && (
        <Modal title={editing.id ? 'Edit recurring income' : 'Add recurring income'} onClose={() => setEditing(null)}>
          <form onSubmit={save} className="form">
            <label>
              Name
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required placeholder="e.g. Salary" />
            </label>
            <div className="form-row">
              <label>
                Amount
                <input type="number" step="0.01" value={editing.amount} onChange={(e) => setEditing({ ...editing, amount: e.target.value })} required />
              </label>
              <label>
                Frequency
                <select value={editing.frequency} onChange={(e) => setEditing({ ...editing, frequency: e.target.value })}>
                  {FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="form-row">
              <label>
                Into account
                <select value={editing.accountId} onChange={(e) => setEditing({ ...editing, accountId: e.target.value })} required>
                  <option value="">Choose…</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Category
                <select value={editing.categoryId || ''} onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}>
                  <option value="">—</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              First / next payment date
              <input type="date" value={editing.nextRunDate} onChange={(e) => setEditing({ ...editing, nextRunDate: e.target.value })} required />
            </label>
            {formError && <p className="err-box">{formError}</p>}
            <div className="form-actions">
              <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
