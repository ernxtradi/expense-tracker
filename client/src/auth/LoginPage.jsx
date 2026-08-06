import { useState } from 'react';
import { browserSupportsWebAuthn } from '@simplewebauthn/browser';
import { useAuth } from './AuthContext.jsx';

// Passkey register + login. WebAuthn errors (user cancels, no authenticator,
// wrong RP) surface inline so setup problems are obvious.
export default function LoginPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [deviceName, setDeviceName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const supported = browserSupportsWebAuthn();

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'register') {
        await register({ email, displayName, deviceName: deviceName || 'This device' });
      } else {
        await login({ email });
      }
    } catch (err) {
      setError(err.message || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <h1 className="brand">Finances</h1>
        <p className="muted">Sign in with your passkey.</p>

        {!supported && (
          <p className="err-box">
            This browser doesn&apos;t support passkeys. Use a modern browser over HTTPS
            (or localhost in dev).
          </p>
        )}

        <form onSubmit={submit}>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username webauthn"
              placeholder="you@example.com"
            />
          </label>

          {mode === 'register' && (
            <>
              <label>
                Name
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  placeholder="Your name"
                />
              </label>
              <label>
                Device name (optional)
                <input
                  type="text"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                  placeholder="e.g. My phone"
                />
              </label>
            </>
          )}

          {error && <p className="err-box">{error}</p>}

          <button type="submit" className="btn-primary" disabled={busy || !supported}>
            {busy ? 'Working…' : mode === 'register' ? 'Create passkey' : 'Sign in'}
          </button>
        </form>

        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setError('');
            setMode(mode === 'login' ? 'register' : 'login');
          }}
        >
          {mode === 'login' ? 'First time here? Set up an account' : 'Have an account? Sign in'}
        </button>

        {mode === 'register' && (
          <p className="muted small">
            The first account becomes the owner. Additional sign-ups need
            <code> ALLOW_REGISTRATION=true</code>.
          </p>
        )}
      </div>
    </div>
  );
}
