import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

const AUTH_ENDPOINTS = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/send-sms',
  '/auth/verify-sms',
];

const AUTH_ERROR_UZ = {
  'Email ёки парол нотўғри': 'Email ёки парол нотўғри',
  'Аккаунт блокланган': 'Аккаунт блокланган',
  'Invalid credentials': 'Email ёки парол нотўғри',
  'Account suspended': 'Аккаунт блокланган',
  'Refresh token required': 'Сессия тугади. Қайта киринг',
  'Invalid refresh token': 'Сессия тугади. Қайта киринг',
};

let getStore = () => null;
export const setStoreGetter = (fn) => { getStore = fn; };

/** Axios interceptor already returns `response.data`; login/me bodies are `{ success, data }`. */
export function unwrapApiData(payload) {
  if (!payload || typeof payload !== 'object') return payload;
  if (payload.user || payload.accessToken || payload.tenant) return payload;
  if (payload.data && typeof payload.data === 'object') return payload.data;
  return payload;
}

export function getApiErrorMessage(error, fallback = 'Хато юз берди') {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  return error.message || fallback;
}

export function getAuthErrorMessage(error, fallback = 'Киришда хатолик') {
  const message = getApiErrorMessage(error, fallback);
  return AUTH_ERROR_UZ[message] || message;
}

function isAuthEndpoint(url = '') {
  return AUTH_ENDPOINTS.some((path) => url.includes(path));
}

function redirectToLoginIfNeeded() {
  const path = window.location.pathname;
  if (path === '/login' || path === '/register') return;
  window.location.href = '/login';
}

api.interceptors.request.use((config) => {
  if (isAuthEndpoint(config.url)) return config;

  const store = getStore();
  const token = store?.getState?.()?.accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res.data,
  async (err) => {
    const orig = err.config;
    const payload = err.response?.data || { message: err.message || 'Хато юз берди' };

    if (err.response?.status === 402) {
      const code = err.response?.data?.code;
      if (['TRIAL_EXPIRED', 'SUBSCRIPTION_EXPIRED', 'SUBSCRIPTION_INACTIVE'].includes(code)) {
        window.location.href = '/upgrade';
        return Promise.reject(payload);
      }
    }

    const skipRefresh = isAuthEndpoint(orig?.url) || orig?.skipAuthRefresh;

    if (err.response?.status === 401 && !orig._retry && !skipRefresh) {
      orig._retry = true;
      const store = getStore();
      const refreshToken = store?.getState?.()?.refreshToken;

      if (refreshToken) {
        try {
          const res = await axios.post('/api/v1/auth/refresh', { refreshToken });
          const { accessToken, refreshToken: newRT } = res.data.data;
          store.getState().setTokens(accessToken, newRT);
          orig.headers.Authorization = `Bearer ${accessToken}`;
          return api(orig);
        } catch {
          store?.getState?.()?.logout?.();
          redirectToLoginIfNeeded();
          return Promise.reject(payload);
        }
      }

      store?.getState?.()?.logout?.();
      redirectToLoginIfNeeded();
      return Promise.reject(payload);
    }

    return Promise.reject(payload);
  }
);

export default api;
