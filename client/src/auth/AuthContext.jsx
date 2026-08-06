import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { startRegistration, startAuthentication } from '@simplewebauthn/browser';
import { AuthAPI } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session on load.
  useEffect(() => {
    AuthAPI.me()
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const register = useCallback(async ({ email, displayName, deviceName }) => {
    const options = await AuthAPI.registerOptions({ email, displayName });
    const response = await startRegistration({ optionsJSON: options });
    const { user: u } = await AuthAPI.registerVerify({ email, response, deviceName });
    setUser(u);
    return u;
  }, []);

  const login = useCallback(async ({ email }) => {
    const options = await AuthAPI.loginOptions({ email });
    const response = await startAuthentication({ optionsJSON: options });
    const { user: u } = await AuthAPI.loginVerify({ email: options.email || email, response });
    setUser(u);
    return u;
  }, []);

  const logout = useCallback(async () => {
    await AuthAPI.logout();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, register, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
