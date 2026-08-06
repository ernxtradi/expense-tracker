import { useState } from 'react';
import { AccountsAPI, CategoriesAPI, ImportsAPI } from '../../api/client.js';
import { useData } from '../../hooks/useData.js';
import { formatKES, formatDate } from '../../lib/format.js';

// Upload → review-before-commit → commit. Nothing is written to the ledger until
// the user confirms; duplicates (matched by M-Pesa/bank ref) are pre-excluded.
export default function Import() {
  const meta = useData(
    () =>
      Promise.all([AccountsAPI.list(), CategoriesAPI.list(), ImportsAPI.sources()]).then(
        ([a, c, s]) => ({ accounts: a.accounts, categories: c.categories, sources: s.sources }),
      ),
    [],
  );

  const [source, setSource] = useState('');
  const [accountId, setAccountId] = useState('');
  const [file, setFile] = useState(null);
  const [smsText, setSmsText] = useState('');
  const [batch, setBatch] = useState(null);
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const accounts = meta.data?.accounts || [];
  const categories = meta.data?.categories || [];
  const sources = meta.data?.sources || [];

  const isSms = sources.find((s) => s.key === source)?.text;

  async function upload(e) {
    e.preventDefault();
    setError('');
    setResult(null);
    if (!source || !accountId) return setError('Pick a source and account');
    setBusy(true);
    try {
      const { batch: b } = isSms
        ? await ImportsAPI.uploadSms({ text: smsText, accountId })
        : await ImportsAPI.upload({ file, source, accountId });
      setBatch(b);
      setRows(b.rows.map((r) => ({ ...r, categoryId: r.proposedCategoryId || '' })));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function commit() {
    setBusy(true);
    setError('');
    try {
      const decisions = rows.map((r) => ({
        rowId: r._id,
        include: r.include,
        categoryId: r.categoryId || null,
      }));
      const res = await ImportsAPI.commit(batch.id, decisions);
      setResult(res);
      setBatch(null);
      setRows([]);
      setFile(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function discard() {
    if (batch) ImportsAPI.discard(batch.id).catch(() => {});
    setBatch(null);
    setRows([]);
    setResult(null);
  }

  const includedCount = rows.filter((r) => r.include).length;

  return (
    <div>
      <div className="page-head">
        <h1>Import statement</h1>
      </div>

      {result && (
        <div className="total-banner">
          Imported <strong>{result.imported}</strong> transaction(s), skipped {result.skipped}.
        </div>
      )}

      {!batch && (
        <form className="import-form" onSubmit={upload}>
          <label>
            Source
            <select value={source} onChange={(e) => setSource(e.target.value)} required>
              <option value="">Choose…</option>
              {sources.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Into account
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
              <option value="">Choose…</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          {isSms ? (
            <label className="sms-field">
              Paste M-Pesa SMS (one message per line)
              <textarea
                rows="6"
                value={smsText}
                onChange={(e) => setSmsText(e.target.value)}
                placeholder="SGH1ABCDE Confirmed. Ksh1,000.00 sent to ... on 1/8/26 ..."
              />
            </label>
          ) : (
            <label>
              File (CSV or Excel)
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={(e) => setFile(e.target.files[0] || null)}
              />
            </label>
          )}
          <button className="btn-primary" type="submit" disabled={busy}>
            {busy ? 'Parsing…' : 'Upload & review'}
          </button>
          <p className="muted small">
            Nothing is saved until you review and confirm. Duplicates (by M-Pesa/bank reference)
            are detected and pre-excluded. PDF statements aren&apos;t supported yet — use the
            Excel/CSV export.
          </p>
        </form>
      )}

      {error && <p className="err-box">{error}</p>}

      {batch && (
        <div>
          <div className="review-head">
            <span>
              <strong>{rows.length}</strong> rows parsed · <strong>{includedCount}</strong> selected
              to import
            </span>
            <div>
              <button className="btn-ghost" onClick={discard}>
                Discard
              </button>
              <button className="btn-primary" onClick={commit} disabled={busy || includedCount === 0}>
                {busy ? 'Importing…' : `Import ${includedCount}`}
              </button>
            </div>
          </div>

          <table className="txn-table">
            <thead>
              <tr>
                <th>
                  <input
                    type="checkbox"
                    checked={rows.length > 0 && rows.every((r) => r.include)}
                    onChange={(e) => setRows(rows.map((r) => ({ ...r, include: e.target.checked })))}
                  />
                </th>
                <th>Date</th>
                <th>Details</th>
                <th className="right">Amount</th>
                <th>Category</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r._id} className={r.isDuplicate ? 'dup-row' : ''}>
                  <td>
                    <input
                      type="checkbox"
                      checked={r.include}
                      onChange={(e) => {
                        const next = [...rows];
                        next[i] = { ...r, include: e.target.checked };
                        setRows(next);
                      }}
                    />
                  </td>
                  <td>{formatDate(r.date)}</td>
                  <td>
                    {r.merchant || r.note}
                    {r.isDuplicate && <span className="pill pill-muted">duplicate</span>}
                  </td>
                  <td className={`right amount ${r.type}`}>
                    {r.type === 'income' ? '+' : '−'} {formatKES(r.amount)}
                  </td>
                  <td>
                    <select
                      value={r.categoryId}
                      onChange={(e) => {
                        const next = [...rows];
                        next[i] = { ...r, categoryId: e.target.value };
                        setRows(next);
                      }}
                    >
                      <option value="">—</option>
                      {categories
                        .filter((c) => c.type === r.type)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
