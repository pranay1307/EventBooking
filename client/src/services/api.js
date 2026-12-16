import axios from 'axios';

let inMemoryToken = null;

export const setAccessToken = (token) => {
  inMemoryToken = token;
};

export const getAccessToken = () => inMemoryToken;

// Cross-tab auth synchronization (GC-007): coordinates logout across tabs without storing tokens in localStorage
let authChannel = null;
const authSyncListeners = new Set();

if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
  try {
    authChannel = new BroadcastChannel('eventnest_auth_sync');
    authChannel.onmessage = (event) => {
      if (!event?.data?.type) return;
      if (event.data.type === 'LOGOUT') {
        setAccessToken(null);
      }
      authSyncListeners.forEach((cb) => cb(event.data));
    };
  } catch {
    authChannel = null;
  }
}

export const broadcastAuthEvent = (type, payload = {}) => {
  try {
    if (authChannel) {
      authChannel.postMessage({ type, ...payload });
    }
  } catch {
    // Ignore channel errors in restricted contexts
  }
};

export const subscribeAuthSync = (listener) => {
  authSyncListeners.add(listener);
  return () => authSyncListeners.delete(listener);
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    'X-Client-App': 'EventNest',
    'X-Requested-With': 'XMLHttpRequest'
  }
});

// Centralized single-flight token refresh mechanism (EN-001A)
let activeRefreshPromise = null;

const performSingleRefreshCall = async () => {
  const response = await api.post('/auth/refresh-token');
  const newToken = response.data?.data?.accessToken;
  const user = response.data?.data?.user || null;
  if (!newToken) {
    throw new Error('No access token in refresh response');
  }
  setAccessToken(newToken);
  return { accessToken: newToken, user };
};

export const requestTokenRefresh = async () => {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      return await performSingleRefreshCall();
    } catch (err) {
      if (err.response?.status === 409 && inMemoryToken) {
        return { accessToken: inMemoryToken, user: null };
      }

      // Bounded backoff recovery if another tab/request hit the 5-second rotation grace window
      if (err.response?.status === 409) {
        for (const delayMs of [180, 350]) {
          await new Promise((resolve) => setTimeout(resolve, delayMs));
          try {
            return await performSingleRefreshCall();
          } catch (retryErr) {
            if (retryErr.response?.status !== 409) {
              setAccessToken(null);
              throw retryErr;
            }
          }
        }
      }

      setAccessToken(null);
      throw err;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
};

// Request Interceptor: Attach JWT Bearer Token
api.interceptors.request.use(
  (config) => {
    if (inMemoryToken) {
      config.headers.Authorization = `Bearer ${inMemoryToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Single-Flight Refresh on 401
const NON_REFRESHABLE_PATHS = [
  '/auth/login',
  '/auth/register',
  '/auth/verify-email',
  '/auth/resend-verification',
  '/auth/refresh-token',
  '/auth/logout',
  '/auth/forgot-password',
  '/auth/verify-reset-otp',
  '/auth/reset-password'
];

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const reqUrl = originalRequest?.url || '';

    const isNonRefreshable = NON_REFRESHABLE_PATHS.some((p) => reqUrl.includes(p));

    if (status === 401 && originalRequest && !originalRequest._retry && !isNonRefreshable) {
      originalRequest._retry = true;

      try {
        const { accessToken } = await requestTokenRefresh();
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default api;
