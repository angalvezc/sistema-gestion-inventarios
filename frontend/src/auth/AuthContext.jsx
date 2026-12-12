import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as client from '../api/client.js';

const AuthContext = createContext(null);

// status: 'loading' (recuperando sesión al recargar), 'authenticated' o 'anonymous'.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState(client.hasStoredSession() ? 'loading' : 'anonymous');

  const logout = useCallback(() => {
    client.logout(); // revoca el refresh token en el servidor (RF08)
    setUser(null);
    setStatus('anonymous');
  }, []);

  // Si el refresh token deja de servir en medio del uso, se vuelve al login.
  useEffect(() => {
    client.onExpired(() => {
      setUser(null);
      setStatus('anonymous');
    });
  }, []);

  // Al recargar la página el access token (en memoria) se pierde: se recupera
  // la sesión con el refresh token guardado en sessionStorage.
  useEffect(() => {
    if (!client.hasStoredSession()) return;
    client
      .refreshTokens()
      .then((data) => {
        setUser(data.user);
        setStatus('authenticated');
      })
      .catch(() => logout());
  }, [logout]);

  const login = useCallback(async (email, password) => {
    const data = await client.login(email, password);
    setUser(data.user);
    setStatus('authenticated');
    return data.user;
  }, []);

  const value = useMemo(() => ({ user, status, role: user?.role, login, logout }), [user, status, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
