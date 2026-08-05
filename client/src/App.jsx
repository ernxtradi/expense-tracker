import { useEffect, useState } from 'react';

// Phase 0 shell: confirms the client renders and can reach the API through the
// Vite proxy. Real routing/layout arrives in Phase 2.
export default function App() {
  const [health, setHealth] = useState({ state: 'loading' });

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((data) => setHealth({ state: 'ok', data }))
      .catch((err) => setHealth({ state: 'error', message: err.message }));
  }, []);

  return (
    <main className="shell">
      <h1>Finances</h1>
      <p className="tagline">Personal money tracker — M-Pesa, banks, cash.</p>

      <section className="card">
        <h2>API status</h2>
        {health.state === 'loading' && <p>Checking…</p>}
        {health.state === 'ok' && (
          <p className="ok">
            Connected — {health.data.service} @ {new Date(health.data.time).toLocaleTimeString()}
          </p>
        )}
        {health.state === 'error' && (
          <p className="err">
            Cannot reach API ({health.message}). Is the server running on port 4000?
          </p>
        )}
      </section>

      <p className="phase">Phase 0 scaffold. Foundation (auth, models, API) is next.</p>
    </main>
  );
}
