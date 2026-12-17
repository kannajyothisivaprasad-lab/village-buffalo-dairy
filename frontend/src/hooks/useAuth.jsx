import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import api, { clearAuthTokens, setAuthTokens } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [dairy, setDairy] = useState(null);
  const [registrationOpen, setRegistrationOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    setLoading(true);
    try {
      const statusRes = await api.get('/auth/registration-status');
      setRegistrationOpen(Boolean(statusRes.data?.data?.registrationOpen));
    } catch {
      setRegistrationOpen(false);
    }

    try {
      const meRes = await api.get('/auth/me');
      const data = meRes.data?.data;
      setUser(data?.user || null);
      setDairy(data?.dairy || null);
      if (data?.csrfToken) {
        setAuthTokens({ csrfToken: data.csrfToken });
      }
    } catch {
      setUser(null);
      setDairy(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const registerManager = async (payload) => {
    const res = await api.post('/auth/register', payload);
    const data = res.data?.data;
    setRegistrationOpen(false);
    setUser(null);
    setDairy(null);
    return res.data;
  };

  const loginManager = async (payload) => {
    const res = await api.post('/auth/login', payload);
    const data = res.data?.data;
    setAuthTokens({
      token: data?.token,
      csrfToken: data?.csrfToken,
      rememberMe: Boolean(payload.rememberMe),
    });
    setUser(data?.user || null);
    setDairy(data?.dairy || null);
    setRegistrationOpen(false);
    return data;
  };

  const logoutManager = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // clear local state even if network call fails
    } finally {
      clearAuthTokens();
      setUser(null);
      setDairy(null);
    }
  };

  const updateSessionData = ({ user: nextUser, dairy: nextDairy }) => {
    if (nextUser) setUser(nextUser);
    if (nextDairy) setDairy(nextDairy);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        dairy,
        loading,
        registrationOpen,
        isAuthenticated: Boolean(user),
        refreshAuth,
        registerManager,
        loginManager,
        logoutManager,
        updateSessionData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
