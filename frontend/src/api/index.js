import axios from 'axios';

const api = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

let getStore = () => null;
export const setStoreGetter = (fn) => { getStore = fn; };

api.interceptors.request.use((config) => {
  const store = getStore();
  const token = store?.getState?.()?.accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res.data,
  async (err) => {
    const orig = err.config;
    if (err.response?.status === 402) {
      const code = err.response?.data?.code;
      if (['TRIAL_EXPIRED', 'SUBSCRIPTION_EXPIRED', 'SUBSCRIPTION_INACTIVE'].includes(code)) {
        window.location.href = '/upgrade';
        return Promise.reject(err.response.data);
      }
    }
    if (err.response?.status === 401 && !orig._retry) {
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
          window.location.href = '/login';
        }
      } else {
        store?.getState?.()?.logout?.();
        window.location.href = '/login';
      }
    }
    return Promise.reject(err.response?.data || err);
  }
);

export default api;
