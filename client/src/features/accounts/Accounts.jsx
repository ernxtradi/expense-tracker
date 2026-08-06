import { useState } from 'react';
import { ACCOUNT_TYPES } from '@finances/shared';
import { AccountsAPI } from '../../api/client.js';
import { useData } from '../../hooks/useData.js';
import { formatKES, todayISO } from '../../lib/format.js';
import Modal from '../../components/Modal.jsx';

const EMPTY = { name: '', type: 'mpesa', institution: '', openingBalance: 0, openingBalanceDate: todayISO() };

export default function Accounts() {
  const { data, loading, error, reload } = useData(() => AccountsAPI.list());
  const [editing, setEditing] = useState(null); // account object or EMPTY
  const [formError, setFormError] = useState('');

  async function save(e) {
    e.preventDefault();
    setFormError('');
    const body = {
      name: editing.name,
      type: editing.type,
      institution: editing.institution,
      openingBalance: Number(editing.openingBalance) || 0,
      openingBalanceDate: editing.openingBalanceDate,
    };
    try {
      if (editing.id) await AccountsAPI.update(editing.id, body);
      else await AccountsAPI.create(body);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    }
  }

  async function remove(acc) {
    if (!window.confirm(`Delete "${acc.name}"?`)) return;
    try {
      await AccountsAPI.remove(acc.id);
      reload();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function toggleArchive(acc) {
    await AccountsAPI.update(acc.id, { isArchived: !acc.isArchived });
    reload();
  }

  return (
    <div>
      <div className="page-head">
        <h1>Accounts</h1>
        <button className="btn-primary" onClick={() => setEditing({ ...EMPTY })}>
          + Add account
        </button>
      </div>

      {data && (
        <div className="total-banner">
          Total cash position: <strong>{formatKES(data.totalCash)}</strong>
        </div>
      )}

      {loading && <p>Loading…</p>}
      {error && <p className="err-box">{error}</p>}

      <div className="card-grid">
        {data?.accounts.map((acc) => (
          <div key={acc.id} className={`account-card ${acc.isArchived ? 'archived' : ''}`}>
            <div className="account-top">
              <span className={`pill pill-${acc.type}`}>{acc.type}</span>
              {acc.isArchived && <span className="pill pill-muted">archived</span>}
            </div>
            <h3>{acc.name}</h3>
            {acc.institution && <div className="muted small">{acc.institution}</div>}
            <div className={`balance ${acc.balance < 0 ? 'neg' : ''}`}>{formatKES(acc.balance)}</div>
            <div className="row-actions">
              <button className="link-btn" onClick={() => setEditing(acc)}>
                Edit
              </button>
              <button className="link-btn" onClick={() => toggleArchive(acc)}>
                {acc.isArchived ? 'Unarchive' : 'Archive'}
              </button>
              <button className="link-btn danger" onClick={() => remove(acc)}>
                Delete
              </button>
            </div>
          </div>
        ))}
        {data && data.accounts.length === 0 && (
          <p className="muted">No accounts yet. Add M-Pesa, a bank, or cash to get started.</p>
        )}
      </div>

      {editing && (
        <Modal title={editing.id ? 'Edit account' : 'Add account'} onClose={() => setEditing(null)}>
          <form onSubmit={save} className="form">
            <label>
              Name
              <input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                required
                placeholder="e.g. Safaricom M-Pesa"
              />
            </label>
            <label>
              Type
              <select value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value })}>
                {ACCOUNT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Institution (optional)
              <input
                value={editing.institution || ''}
                onChange={(e) => setEditing({ ...editing, institution: e.target.value })}
                placeholder="e.g. Equity, KCB"
              />
            </label>
            <div className="form-row">
              <label>
                Opening balance
                <input
                  type="number"
                  step="0.01"
                  value={editing.openingBalance}
                  onChange={(e) => setEditing({ ...editing, openingBalance: e.target.value })}
                />
              </label>
              <label>
                As of
                <input
                  type="date"
                  value={(editing.openingBalanceDate || todayISO()).slice(0, 10)}
                  onChange={(e) => setEditing({ ...editing, openingBalanceDate: e.target.value })}
                />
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
