import { useState } from 'react';
import { FREQUENCIES } from '@finances/shared';
import { AccountsAPI, CategoriesAPI, BillsAPI, DarajaAPI } from '../../api/client.js';
import { useData } from '../../hooks/useData.js';
import { formatKES, formatDate, todayISO } from '../../lib/format.js';
import Modal from '../../components/Modal.jsx';
import StkPayModal from '../daraja/StkPayModal.jsx';

const EMPTY = {
  name: '',
  amount: '',
  dueDate: todayISO(),
  frequency: 'monthly',
  accountId: '',
  categoryId: '',
  reminderDaysBefore: 3,
};

export default function Bills() {
  const meta = useData(
    () =>
      Promise.all([AccountsAPI.list(), CategoriesAPI.list('expense'), DarajaAPI.status()]).then(
        ([a, c, d]) => ({ accounts: a.accounts, categories: c.categories, mpesa: d.configured }),
      ),
    [],
  );
  const { data, loading, error, reload } = useData(() => BillsAPI.list());
  const [editing, setEditing] = useState(null);
  const [stkBill, setStkBill] = useState(null);
  const [formError, setFormError] = useState('');

  const accounts = meta.data?.accounts || [];
  const categories = meta.data?.categories || [];
  const mpesaConfigured = meta.data?.mpesa;
  const accName = (id) => accounts.find((a) => a.id === id)?.name || '—';

  async function save(e) {
    e.preventDefault();
    setFormError('');
    const body = {
      name: editing.name,
      amount: Number(editing.amount),
      dueDate: editing.dueDate,
      frequency: editing.frequency,
      accountId: editing.accountId || undefined,
      categoryId: editing.categoryId || undefined,
      reminderDaysBefore: Number(editing.reminderDaysBefore) || 0,
    };
    try {
      if (editing.id) await BillsAPI.update(editing.id, body);
      else await BillsAPI.create(body);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function pay(bill) {
    try {
      await BillsAPI.pay(bill.id);
      reload();
    } catch (err) {
      window.alert(err.message);
    }
  }
  async function del(bill) {
    if (!window.confirm(`Delete "${bill.name}"?`)) return;
    await BillsAPI.remove(bill.id);
    reload();
  }

  return (
    <div>
      <div className="page-head">
        <h1>Bills</h1>
        <button className="btn-primary" onClick={() => setEditing({ ...EMPTY })}>
          + Add bill
        </button>
      </div>

      {loading && <p>Loading…</p>}
      {error && <p className="err-box">{error}</p>}

      <table className="txn-table">
        <thead>
          <tr>
            <th>Bill</th>
            <th>Due</th>
            <th>Frequency</th>
            <th>Account</th>
            <th className="right">Amount</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data?.bills.map((b) => (
            <tr key={b.id}>
              <td>{b.name}</td>
              <td>{formatDate(b.dueDate)}</td>
              <td className="muted">{b.frequency}</td>
              <td>{accName(b.accountId)}</td>
              <td className="right">{formatKES(b.amount)}</td>
              <td>
                <span className={`pill pill-status-${b.status}`}>{b.status}</span>
              </td>
              <td className="right nowrap">
                {b.status !== 'paid' && (
                  <button className="link-btn" onClick={() => pay(b)}>
                    Record paid
                  </button>
                )}
                {b.status !== 'paid' && mpesaConfigured && b.accountId && (
                  <button className="link-btn" onClick={() => setStkBill(b)}>
                    M-Pesa
                  </button>
                )}
                <button className="link-btn" onClick={() => setEditing({ ...b, dueDate: b.dueDate?.slice(0, 10) })}>
                  Edit
                </button>
                <button className="link-btn danger" onClick={() => del(b)}>
                  ×
                </button>
              </td>
            </tr>
          ))}
          {data && data.bills.length === 0 && (
            <tr>
              <td colSpan="7" className="muted center">
                No bills yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {stkBill && (
        <StkPayModal
          amount={stkBill.amount}
          accountId={stkBill.accountId}
          billId={stkBill.id}
          reference={stkBill.name}
          description={`Bill: ${stkBill.name}`}
          onClose={() => setStkBill(null)}
          onSuccess={() => {
            setStkBill(null);
            reload();
          }}
        />
      )}

      {editing && (
        <Modal title={editing.id ? 'Edit bill' : 'Add bill'} onClose={() => setEditing(null)}>
          <form onSubmit={save} className="form">
            <label>
              Name
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required />
            </label>
            <div className="form-row">
              <label>
                Amount
                <input
                  type="number"
                  step="0.01"
                  value={editing.amount}
                  onChange={(e) => setEditing({ ...editing, amount: e.target.value })}
                  required
                />
              </label>
              <label>
                Due date
                <input
                  type="date"
                  value={editing.dueDate}
                  onChange={(e) => setEditing({ ...editing, dueDate: e.target.value })}
                  required
                />
              </label>
            </div>
            <div className="form-row">
              <label>
                Frequency
                <select
                  value={editing.frequency}
                  onChange={(e) => setEditing({ ...editing, frequency: e.target.value })}
                >
                  {FREQUENCIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reminder (days before)
                <input
                  type="number"
                  value={editing.reminderDaysBefore}
                  onChange={(e) => setEditing({ ...editing, reminderDaysBefore: e.target.value })}
                />
              </label>
            </div>
            <div className="form-row">
              <label>
                Pay from
                <select
                  value={editing.accountId || ''}
                  onChange={(e) => setEditing({ ...editing, accountId: e.target.value })}
                >
                  <option value="">—</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Category
                <select
                  value={editing.categoryId || ''}
                  onChange={(e) => setEditing({ ...editing, categoryId: e.target.value })}
                >
                  <option value="">—</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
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
