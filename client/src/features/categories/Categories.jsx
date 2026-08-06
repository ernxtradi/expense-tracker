import { useState } from 'react';
import { CategoriesAPI } from '../../api/client.js';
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
    </div>
  );
}
