import axios from 'axios';

let inMemoryToken = null;

export const setAccessToken = (token) => {
  inMemoryToken = token;
};

export const getAccessToken = () => inMemoryToken;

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

export const requestTokenRefresh = async () => {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const response = await api.post('/auth/refresh-token');
      const newToken = response.data?.data?.accessToken;
      const user = response.data?.data?.user;
      if (!newToken) {
        throw new Error('No access token in refresh response');
      }
      setAccessToken(newToken);
      return { accessToken: newToken, user };
    } catch (err) {
      // Grace window conflict handling (409): another concurrent request may have already acquired the token
      if (err.response?.status === 409 && inMemoryToken) {
        return { accessToken: inMemoryToken, user: null };
      }
      // If 409 and no token yet, attempt one short backoff retry before failing
      if (err.response?.status === 409) {
        await new Promise((resolve) => setTimeout(resolve, 200));
        try {
          const retryRes = await api.post('/auth/refresh-token');
          const newToken = retryRes.data?.data?.accessToken;
          const user = retryRes.data?.data?.user;
          if (newToken) {
            setAccessToken(newToken);
            return { accessToken: newToken, user };
          }
        } catch {
          // Fall through to throw original rejection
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
