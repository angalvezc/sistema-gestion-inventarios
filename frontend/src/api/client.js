// ÚNICO punto del frontend que hace peticiones HTTP. Todas van a /api/v1 en el
// mismo origen, que server.js (o el Ingress en Kubernetes) entrega al API Gateway.
// Nunca se llama a un microservicio directamente (RNF01, RNF05).

const BASE = '/api/v1';
const REFRESH_KEY = 'logitech.refreshToken';

// El access token vive solo en memoria; el refresh token en sessionStorage
// (se borra al cerrar la pestaña).
let accessToken = null;
let refreshPromise = null;
let onSessionExpired = () => {};

export class ApiError extends Error {
  constructor(status, body) {
    super(body?.message || `Error ${status}`);
    this.status = status;
    this.code = body?.code || 'HTTP_ERROR';
    this.details = body?.details || null;
  }
}

export function setSession(tokens) {
  accessToken = tokens?.accessToken || null;
  if (tokens?.refreshToken) sessionStorage.setItem(REFRESH_KEY, tokens.refreshToken);
}

export function clearSession() {
  accessToken = null;
  sessionStorage.removeItem(REFRESH_KEY);
}

// RF08: cierre de sesión. Se borra la sesión local de inmediato y se avisa al
// servidor para que revoque el refresh token (si falla la red, la sesión local
// igual queda cerrada y el token vence solo).
export async function logout() {
  const refreshToken = sessionStorage.getItem(REFRESH_KEY);
  clearSession();
  if (!refreshToken) return;
  try {
    await fetch(`${BASE}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
  } catch {
    // Sin conexión: no bloquea el cierre de sesión.
  }
}

export function hasStoredSession() {
  return Boolean(sessionStorage.getItem(REFRESH_KEY));
}

export function onExpired(callback) {
  onSessionExpired = callback;
}

async function parse(res) {
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

// Renueva los tokens con el refresh token (rotación: el anterior queda revocado).
// Si varias peticiones reciben 401 a la vez, comparten una sola renovación.
export function refreshTokens() {
  if (!refreshPromise) {
    const refreshToken = sessionStorage.getItem(REFRESH_KEY);
    refreshPromise = (async () => {
      if (!refreshToken) throw new ApiError(401, { message: 'Sin sesión' });
      const res = await fetch(`${BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      const body = await parse(res);
      if (!res.ok) throw new ApiError(res.status, body);
      setSession(body);
      return body;
    })().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function request(path, { method = 'GET', body, query, retry = true } = {}) {
  const url = new URL(`${BASE}${path}`, window.location.origin);
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, value);
    });
  }
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

  let res;
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError(0, { code: 'NETWORK_ERROR', message: 'No hay conexión con el servidor' });
  }

  // Access token vencido: se renueva una vez y se reintenta la petición.
  if (res.status === 401 && retry && hasStoredSession()) {
    try {
      await refreshTokens();
    } catch {
      clearSession();
      onSessionExpired();
      throw new ApiError(401, { code: 'SESSION_EXPIRED', message: 'Tu sesión expiró. Vuelve a iniciar sesión.' });
    }
    return request(path, { method, body, query, retry: false });
  }

  const data = await parse(res);
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  get: (path, query) => request(path, { query }),
  post: (path, body) => request(path, { method: 'POST', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  del: (path) => request(path, { method: 'DELETE' }),
};

export async function login(email, password) {
  const data = await request('/auth/login', { method: 'POST', body: { email, password }, retry: false });
  setSession(data);
  return data;
}

// Recuperación de contraseña (públicas): pedir el enlace y fijar la contraseña nueva.
export function forgotPassword(email) {
  return request('/auth/forgot-password', { method: 'POST', body: { email }, retry: false });
}

export function resetPassword(token, newPassword) {
  return request('/auth/reset-password', { method: 'POST', body: { token, newPassword }, retry: false });
}

// Cambio de contraseña con sesión iniciada. El servidor cierra las demás sesiones
// y entrega tokens nuevos para esta, que se guardan de una vez.
export async function changePassword(currentPassword, newPassword) {
  const data = await request('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
  setSession(data);
  return data;
}
