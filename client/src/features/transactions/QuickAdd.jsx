import { useMemo, useState } from 'react';
import { TransactionsAPI } from '../../api/client.js';
import { todayISO } from '../../lib/format.js';

const TYPES = ['expense', 'income', 'transfer'];

// Friction-minimized entry: the common path (amount, account, category) is one
// row; date/merchant/note/splits live behind "More". Splits and transfers are
// mutually exclusive.
export default function QuickAdd({ accounts, categories, onCreated }) {
  const [type, setType] = useState('expense');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts[0]?.id || '');
  const [counterAccountId, setCounterAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [useSplits, setUseSplits] = useState(false);
  const [splits, setSplits] = useState([{ amount: '', categoryId: '' }]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const catOptions = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type],
  );

  const splitTotal = splits.reduce((s, r) => s + (Number(r.amount) || 0), 0);

  function reset() {
    setAmount('');
    setMerchant('');
    setNote('');
    setCategoryId('');
    setUseSplits(false);
    setSplits([{ amount: '', categoryId: '' }]);
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!accountId) return setError('Pick an account');

    const body = {
      accountId,
      type,
      amount: Number(amount),
      date,
      merchant: merchant || undefined,
      note: note || undefined,
    };

    if (type === 'transfer') {
      if (!counterAccountId) return setError('Pick a destination account');
      body.counterAccountId = counterAccountId;
    } else if (useSplits) {
      if (Math.abs(splitTotal - Number(amount)) > 0.001) {
        return setError(`Splits total ${splitTotal.toFixed(2)}, must equal ${Number(amount).toFixed(2)}`);
      }
      body.splits = splits.map((r) => ({
        amount: Number(r.amount),
        categoryId: r.categoryId || null,
        note: r.note,
      }));
    } else {
      body.categoryId = categoryId || null;
    }

    setBusy(true);
    try {
      await TransactionsAPI.create(body);
      reset();
      onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="quick-add" onSubmit={submit}>
      <div className="qa-main">
        <div className="type-toggle">
          {TYPES.map((t) => (
            <button
              type="button"
              key={t}
              className={type === t ? 'active' : ''}
              onClick={() => {
                setType(t);
                setCategoryId('');
                if (t === 'transfer') setUseSplits(false);
              }}
            >
              {t}
            </button>
          ))}
        </div>

        <input
          className="qa-amount"
          type="number"
          step="0.01"
          inputMode="decimal"
          placeholder="Amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />

        <select value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
          <option value="">Account…</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>

        {type === 'transfer' ? (
          <select value={counterAccountId} onChange={(e) => setCounterAccountId(e.target.value)} required>
            <option value="">To account…</option>
            {accounts
              .filter((a) => a.id !== accountId)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        ) : (
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={useSplits}
          >
            <option value="">{useSplits ? 'Split' : 'Category…'}</option>
            {catOptions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}

        <button className="btn-primary" type="submit" disabled={busy}>
          {busy ? '…' : 'Add'}
        </button>
        <button type="button" className="btn-ghost" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Less' : 'More'}
        </button>
      </div>

      {expanded && (
        <div className="qa-more">
          <label>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            Merchant / who
            <input value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="e.g. Naivas" />
          </label>
          <label>
            Note
            <input value={note} onChange={(e) => setNote(e.target.value)} />
          </label>

          {type !== 'transfer' && (
            <label className="checkbox">
              <input
                type="checkbox"
                checked={useSplits}
                onChange={(e) => setUseSplits(e.target.checked)}
              />
              Split across categories
            </label>
          )}

          {useSplits && (
            <div className="splits">
              {splits.map((row, i) => (
                <div className="split-row" key={i}>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Amount"
                    value={row.amount}
                    onChange={(e) => {
                      const next = [...splits];
                      next[i] = { ...row, amount: e.target.value };
                      setSplits(next);
                    }}
                  />
                  <select
                    value={row.categoryId}
                    onChange={(e) => {
                      const next = [...splits];
                      next[i] = { ...row, categoryId: e.target.value };
                      setSplits(next);
                    }}
                  >
                    <option value="">Category…</option>
                    {catOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {splits.length > 1 && (
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setSplits(splits.filter((_, j) => j !== i))}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <div className="split-foot">
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setSplits([...splits, { amount: '', categoryId: '' }])}
                >
                  + Add split
                </button>
                <span className={Math.abs(splitTotal - Number(amount)) > 0.001 ? 'err' : 'ok'}>
                  Split total: {splitTotal.toFixed(2)} / {(Number(amount) || 0).toFixed(2)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {error && <p className="err-box">{error}</p>}
    </form>
  );
}
