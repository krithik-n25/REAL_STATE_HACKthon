import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import * as api from '../api/api.js';

// Who is logged in, in THIS tab. The token lives in sessionStorage (CONTRACT rule 9),
// so two tabs can be two different users.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // App load: a saved token → ask the backend who it belongs to. Bad/expired token → silently log out.
  useEffect(() => {
    let cancelled = false;
    if (!api.getToken()) {
      setLoading(false);
      return undefined;
    }
    api.getMe()
      .then((u) => { if (!cancelled) setUser(u); })
      .catch(() => {
        if (cancelled) return;
        api.logout();
        setUser(null);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const login = useCallback(async (email, password, role) => {
    const data = await api.login(email, password, role);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    api.logout();
    setUser(null);
    navigate('/');
    toast('Logged out', { id: 'logged-out' });
  }, [navigate]);

  const value = useMemo(
    () => ({ user, role: user?.role || 'guest', loading, login, logout }),
    [user, loading, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
