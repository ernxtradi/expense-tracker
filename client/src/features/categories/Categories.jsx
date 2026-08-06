import { useState } from 'react';
import { CategoriesAPI, RulesAPI } from '../../api/client.js';
import { useData } from '../../hooks/useData.js';

function CategoryColumn({ title, type, items, onAdd, onDelete }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('#8d99ae');

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    await onAdd({ name: name.trim(), type, color });
    setName('');
  }

  return (
    <div className="cat-col">
      <h2>{title}</h2>
      <ul className="cat-list">
        {items.map((c) => (
          <li key={c.id}>
            <span className="swatch" style={{ background: c.color || '#8d99ae' }} />
            <span className="cat-name">{c.name}</span>
            {c.isDefault && <span className="pill pill-muted">default</span>}
            <button className="link-btn danger" onClick={() => onDelete(c)}>
              ×
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="muted">None yet</li>}
      </ul>
      <form onSubmit={submit} className="cat-add">
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`New ${type} category`} />
        <button className="btn-primary" type="submit">
          Add
        </button>
      </form>
    </div>
  );
}

function RulesSection({ categories }) {
  const { data, reload } = useData(() => RulesAPI.list());
  const [pattern, setPattern] = useState('');
  const [matchType, setMatchType] = useState('contains');
  const [categoryId, setCategoryId] = useState('');
  const [applyMsg, setApplyMsg] = useState('');
  const rules = data?.rules || [];
  const catName = (id) => categories.find((c) => c.id === id)?.name || '—';

  async function add(e) {
    e.preventDefault();
    if (!pattern.trim() || !categoryId) return;
    await RulesAPI.create({ pattern: pattern.trim(), matchType, categoryId });
    setPattern('');
    setCategoryId('');
    reload();
  }
  async function apply() {
    const res = await RulesAPI.apply();
    setApplyMsg(`Categorized ${res.updated} of ${res.scanned} uncategorized transactions.`);
  }

  return (
    <div className="rules-section">
      <div className="page-head">
        <h2>Auto-categorization rules</h2>
        <button className="btn-ghost" onClick={apply}>
          Apply to existing
        </button>
      </div>
      {applyMsg && <p className="total-banner">{applyMsg}</p>}
      <p className="muted small">
        When a transaction&apos;s merchant/note matches, it&apos;s auto-assigned this category
        (on import and via &quot;Apply&quot;). Built-in keywords (KPLC, airtime, Naivas…) also apply.
      </p>

      <ul className="cat-list">
        {rules.map((r) => (
          <li key={r.id}>
            <code>{r.matchType === 'regex' ? `/${r.pattern}/` : r.pattern}</code>
            <span className="cat-name">→ {catName(r.categoryId)}</span>
            <button className="link-btn danger" onClick={() => RulesAPI.remove(r.id).then(reload)}>
              ×
            </button>
          </li>
        ))}
        {rules.length === 0 && <li className="muted">No custom rules yet.</li>}
      </ul>

      <form onSubmit={add} className="rule-add">
        <select value={matchType} onChange={(e) => setMatchType(e.target.value)}>
          <option value="contains">contains</option>
          <option value="regex">regex</option>
        </select>
        <input value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="text to match (e.g. zuku)" />
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          <option value="">Category…</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.type})
            </option>
          ))}
        </select>
        <button className="btn-primary" type="submit">
          Add rule
        </button>
      </form>
    </div>
  );
}

export default function Categories() {
  const { data, loading, error, reload } = useData(() => CategoriesAPI.list());
  const categories = data?.categories || [];

  async function add(body) {
    await CategoriesAPI.create(body);
    reload();
  }
  async function del(c) {
    try {
      await CategoriesAPI.remove(c.id);
      reload();
    } catch (err) {
      window.alert(err.message);
    }
  }

  return (
    <div>
      <div className="page-head">
        <h1>Categories</h1>
      </div>
      {loading && <p>Loading…</p>}
      {error && <p className="err-box">{error}</p>}
      <div className="cat-cols">
        <CategoryColumn
          title="Expense"
          type="expense"
          items={categories.filter((c) => c.type === 'expense')}
          onAdd={add}
          onDelete={del}
        />
        <CategoryColumn
          title="Income"
          type="income"
          items={categories.filter((c) => c.type === 'income')}
          onAdd={add}
          onDelete={del}
        />
      </div>
      {categories.length > 0 && <RulesSection categories={categories} />}
    </div>
  );
}
