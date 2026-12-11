import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('uygo_access_token') || '');
  const [refreshToken, setRefreshToken] = useState(() => localStorage.getItem('uygo_refresh_token') || '');
  const [loading, setLoading] = useState(true);

  const saveSession = useCallback((access, refresh, userData) => {
    if (access) {
      localStorage.setItem('uygo_access_token', access);
      setToken(access);
    }
    if (refresh) {
      localStorage.setItem('uygo_refresh_token', refresh);
      setRefreshToken(refresh);
    }
    if (userData) setUser(userData);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (token) {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch {
      // ignore
    }
    localStorage.removeItem('uygo_access_token');
    localStorage.removeItem('uygo_refresh_token');
    setToken('');
    setRefreshToken('');
    setUser(null);
  }, [token]);

  const tryRefresh = useCallback(async () => {
    if (!refreshToken) return null;
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      saveSession(data.accessToken, data.refreshToken, null);
      return data.accessToken;
    } catch {
      return null;
    }
  }, [refreshToken, saveSession]);

  const fetchMe = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      let res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 && refreshToken) {
        const newAccess = await tryRefresh();
        if (newAccess) {
          res = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${newAccess}` },
          });
        }
      }
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
      } else {
        await logout();
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [token, refreshToken, tryRefresh, logout]);

  useEffect(() => {
    fetchMe();
  }, [fetchMe]);

  const switchMode = async (nextMode) => {
    if (!token) return;
    const res = await fetch('/api/auth/switch-mode', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mode: nextMode }),
    });
    if (res.ok) {
      setUser((prev) => (prev ? { ...prev, active_mode: nextMode } : prev));
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, saveSession, logout, switchMode, fetchMe }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
