import { useState, useEffect } from 'react';
import { LOAN_SOURCES, LOAN_DIRECTIONS, LOAN_INTEREST_TYPES } from '@finances/shared';
import { AccountsAPI, LoansAPI } from '../../api/client.js';
import { useData } from '../../hooks/useData.js';
import { formatKES, formatDate, todayISO } from '../../lib/format.js';
import Modal from '../../components/Modal.jsx';

const EMPTY = {
  direction: 'owed-by-me',
  counterparty: '',
  source: 'personal',
  principal: '',
  interestRate: 0,
  interestType: 'reducing',
  startDate: todayISO(),
  dueDate: '',
  accountId: '',
  note: '',
};

function RepayModal({ loan, accounts, onClose, onDone }) {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [accountId, setAccountId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      await LoansAPI.addRepayment(loan.id, {
        amount: Number(amount),
        date,
        accountId: accountId || undefined,
        note: note || undefined,
      });
      onDone();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Modal title={`Repayment — ${loan.counterparty}`} onClose={onClose}>
      <p className="muted">
        Outstanding: <strong>{formatKES(loan.outstandingBalance)}</strong>
      </p>
      <form onSubmit={submit} className="form">
        <div className="form-row">
          <label>
            Amount
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
          </label>
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <label>
          Log against account (optional — records the cash movement)
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Don&apos;t record a transaction</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Note
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        {loan.repayments?.length > 0 && (
          <div className="repay-history">
            <h4>History</h4>
            {loan.repayments.map((r, i) => (
              <div key={i} className="repay-row">
                <span>{formatDate(r.date)}</span>
                <span>{formatKES(r.amount)}</span>
                <span className="muted">{r.note || ''}</span>
              </div>
            ))}
          </div>
        )}
        {error && <p className="err-box">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Close
          </button>
          <button type="submit" className="btn-primary">
            Add repayment
          </button>
        </div>
      </form>
    </Modal>
  );
}

function ScheduleModal({ loan, onClose, onDone }) {
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    LoansAPI.get(loan.id).then(setDetail).catch((e) => setError(e.message));
  }, [loan.id]);

  async function generate(e) {
    e.preventDefault();
    setError('');
    const form = new FormData(e.target);
    try {
      const updated = await LoansAPI.regenerateSchedule(loan.id, {
        termMonths: Number(form.get('termMonths')),
        interestRate: Number(form.get('interestRate')),
        interestType: form.get('interestType'),
      });
      setDetail(updated);
      onDone();
    } catch (err) {
      setError(err.message);
    }
  }

  const schedule = detail?.schedule || [];
  const totals = detail?.scheduleTotals;

  return (
    <Modal title={`Schedule — ${loan.counterparty}`} onClose={onClose} wide>
      {error && <p className="err-box">{error}</p>}
      <form onSubmit={generate} className="schedule-gen">
        <label>
          Term (months)
          <input name="termMonths" type="number" defaultValue={loan.termMonths || 12} min="1" />
        </label>
        <label>
          Interest % p.a.
          <input name="interestRate" type="number" step="0.1" defaultValue={loan.interestRate || 0} />
        </label>
        <label>
          Type
          <select name="interestType" defaultValue={loan.interestType || 'reducing'}>
            <option value="reducing">reducing</option>
            <option value="flat">flat</option>
          </select>
        </label>
        <button className="btn-primary" type="submit">
          {schedule.length ? 'Regenerate' : 'Generate'}
        </button>
      </form>

      {totals && (
        <p className="muted">
          Principal {formatKES(totals.principal)} · Interest {formatKES(totals.interest)} · Total{' '}
          <strong>{formatKES(totals.total)}</strong>
        </p>
      )}

      {schedule.length > 0 ? (
        <div className="schedule-scroll">
          <table className="txn-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Due</th>
                <th className="right">Principal</th>
                <th className="right">Interest</th>
                <th className="right">Payment</th>
                <th>Paid</th>
              </tr>
            </thead>
            <tbody>
              {schedule.map((s, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{formatDate(s.dueDate)}</td>
                  <td className="right">{formatKES(s.principalPortion)}</td>
                  <td className="right">{formatKES(s.interestPortion)}</td>
                  <td className="right">{formatKES(s.amount)}</td>
                  <td>{s.paid ? '✓' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">
          No schedule yet. Set a term and interest above to generate an amortization plan.
        </p>
      )}
    </Modal>
  );
}

export default function Loans() {
  const meta = useData(() => AccountsAPI.list().then((a) => a.accounts), []);
  const { data, loading, error, reload } = useData(() => LoansAPI.list());
  const [editing, setEditing] = useState(null);
  const [repaying, setRepaying] = useState(null);
  const [scheduling, setScheduling] = useState(null);
  const [formError, setFormError] = useState('');
  const accounts = meta.data || [];

  const byMe = (data?.loans || []).filter((l) => l.direction === 'owed-by-me');
  const toMe = (data?.loans || []).filter((l) => l.direction === 'owed-to-me');

  async function save(e) {
    e.preventDefault();
    setFormError('');
    const body = {
      direction: editing.direction,
      counterparty: editing.counterparty,
      source: editing.source,
      principal: Number(editing.principal),
      interestRate: Number(editing.interestRate) || 0,
      interestType: editing.interestType,
      startDate: editing.startDate,
      dueDate: editing.dueDate || undefined,
      accountId: editing.accountId || undefined,
      note: editing.note || undefined,
    };
    try {
      if (editing.id) await LoansAPI.update(editing.id, body);
      else await LoansAPI.create(body);
      setEditing(null);
      reload();
    } catch (err) {
      setFormError(err.message);
    }
  }
  async function del(loan) {
    if (!window.confirm(`Delete loan with ${loan.counterparty}?`)) return;
    await LoansAPI.remove(loan.id);
    reload();
  }

  function LoanTable({ title, loans }) {
    return (
      <div className="loan-section">
        <h2>{title}</h2>
        <table className="txn-table">
          <thead>
            <tr>
              <th>Counterparty</th>
              <th>Source</th>
              <th className="right">Principal</th>
              <th className="right">Outstanding</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loans.map((l) => (
              <tr key={l.id}>
                <td>{l.counterparty}</td>
                <td className="muted">{l.source}</td>
                <td className="right">{formatKES(l.principal)}</td>
                <td className="right">{formatKES(l.outstandingBalance)}</td>
                <td>
                  <span className={`pill pill-status-${l.status}`}>{l.status}</span>
                </td>
                <td className="right nowrap">
                  {l.status !== 'paid' && (
                    <button className="link-btn" onClick={() => setRepaying(l)}>
                      Repay
                    </button>
                  )}
                  <button className="link-btn" onClick={() => setScheduling(l)}>
                    Schedule
                  </button>
                  <button className="link-btn" onClick={() => setEditing({ ...l, startDate: l.startDate?.slice(0, 10), dueDate: l.dueDate?.slice(0, 10) || '' })}>
                    Edit
                  </button>
                  <button className="link-btn danger" onClick={() => del(l)}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
            {loans.length === 0 && (
              <tr>
                <td colSpan="6" className="muted center">
                  None.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div>
      <div className="page-head">
        <h1>Loans</h1>
        <button className="btn-primary" onClick={() => setEditing({ ...EMPTY })}>
          + Add loan
        </button>
      </div>

      {loading && <p>Loading…</p>}
      {error && <p className="err-box">{error}</p>}

      <LoanTable title="I owe" loans={byMe} />
      <LoanTable title="Owed to me" loans={toMe} />

      {repaying && (
        <RepayModal
          loan={repaying}
          accounts={accounts}
          onClose={() => setRepaying(null)}
          onDone={() => {
            setRepaying(null);
            reload();
          }}
        />
      )}

      {scheduling && (
        <ScheduleModal loan={scheduling} onClose={() => setScheduling(null)} onDone={reload} />
      )}

      {editing && (
        <Modal title={editing.id ? 'Edit loan' : 'Add loan'} onClose={() => setEditing(null)}>
          <form onSubmit={save} className="form">
            <div className="form-row">
              <label>
                Direction
                <select
                  value={editing.direction}
                  onChange={(e) => setEditing({ ...editing, direction: e.target.value })}
                >
                  {LOAN_DIRECTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d === 'owed-by-me' ? 'I owe' : 'Owed to me'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Source
                <select value={editing.source} onChange={(e) => setEditing({ ...editing, source: e.target.value })}>
                  {LOAN_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Counterparty (lender / borrower)
              <input
                value={editing.counterparty}
                onChange={(e) => setEditing({ ...editing, counterparty: e.target.value })}
                required
                placeholder="e.g. KCB, Brian"
              />
            </label>
            <div className="form-row">
              <label>
                Principal
                <input
                  type="number"
                  step="0.01"
                  value={editing.principal}
                  onChange={(e) => setEditing({ ...editing, principal: e.target.value })}
                  required
                  disabled={!!editing.id}
                />
              </label>
              <label>
                Interest rate (% p.a., optional)
                <input
                  type="number"
                  step="0.1"
                  value={editing.interestRate}
                  onChange={(e) => setEditing({ ...editing, interestRate: e.target.value })}
                />
              </label>
            </div>
            <div className="form-row">
              <label>
                Interest type
                <select
                  value={editing.interestType}
                  onChange={(e) => setEditing({ ...editing, interestType: e.target.value })}
                >
                  {LOAN_INTEREST_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Start date
                <input
                  type="date"
                  value={editing.startDate}
                  onChange={(e) => setEditing({ ...editing, startDate: e.target.value })}
                />
              </label>
            </div>
            {editing.id && (
              <p className="muted small">Principal can&apos;t change after creation — delete and re-add if needed.</p>
            )}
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
