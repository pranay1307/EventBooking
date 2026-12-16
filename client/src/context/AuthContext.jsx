import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { setAccessToken, requestTokenRefresh, broadcastAuthEvent, subscribeAuthSync } from '../services/api.js';

const AuthContext = createContext(null);

export const LAST_DASHBOARD_KEY = 'eventnest_last_dashboard';
export const ACTIVE_ROLE_KEY = 'eventnest_active_role';

/**
 * Computes safe frontend portal booleans strictly from server-returned capabilities + user.role
 */
export const deriveCapabilityFlags = (user) => {
  if (!user) {
    return {
      isAdmin: false,
      isClubHead: false,
      isOrganizer: false,
      isScannerAuthorized: false,
      authorizedDashboards: []
    };
  }

  const caps = user.capabilities;
  if (caps) {
    return {
      isAdmin: Boolean(caps.isAdmin),
      isClubHead: Boolean(caps.canAccessClubHeadPortal),
      isOrganizer: Boolean(caps.canAccessOrganizerPortal),
      isScannerAuthorized: Boolean(caps.canAccessScanner),
      authorizedDashboards: Array.isArray(caps.authorizedDashboards) ? caps.authorizedDashboards : ['/student/dashboard']
    };
  }

  // Fallback for legacy payloads
  const isAdmin = user.role === 'Admin';
  const isOrganizer = user.role === 'Organizer' || isAdmin;
  const dashboards = ['/student/dashboard'];
  if (isOrganizer) dashboards.push('/organizer/dashboard');
  if (isAdmin) {
    dashboards.push('/club-head/dashboard', '/admin/dashboard');
  }
  return {
    isAdmin,
    isClubHead: isAdmin,
    isOrganizer,
    isScannerAuthorized: isOrganizer,
    authorizedDashboards: dashboards
  };
};

export const isPathAuthorizedForUser = (user, pathname) => {
  if (!user || !pathname) return false;
  const { isAdmin, isClubHead, isOrganizer, isScannerAuthorized } = deriveCapabilityFlags(user);

  if (pathname.startsWith('/admin')) return isAdmin;
  if (pathname.startsWith('/club-head') || pathname.startsWith('/organizer/clubs')) return isClubHead;
  if (/^\/organizer\/events\/[^/]+\/scanner/.test(pathname) || pathname.startsWith('/organizer/scanner')) {
    return isScannerAuthorized;
  }
  if (pathname.startsWith('/organizer')) return isOrganizer;
  if (pathname.startsWith('/student') || pathname.startsWith('/notifications')) return true;
  return true;
};

export const getDefaultDashboardForUser = (user) => {
  if (!user) return '/login';
  const { isAdmin, isClubHead, isOrganizer, isScannerAuthorized } = deriveCapabilityFlags(user);
  if (isAdmin) return '/admin/dashboard';
  if (isOrganizer) return '/organizer/dashboard';
  if (isClubHead) return '/club-head/dashboard';
  if (isScannerAuthorized) return '/organizer/scanner';
  return '/student/dashboard';
};

export const getPreferredDashboardForUser = (user) => {
  if (!user) return '/login';
  try {
    const saved = localStorage.getItem(LAST_DASHBOARD_KEY);
    if (saved && saved.includes('dashboard') && isPathAuthorizedForUser(user, saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access issues
  }
  return getDefaultDashboardForUser(user);
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [activeRole, setActiveRole] = useState(() => {
    return localStorage.getItem(ACTIVE_ROLE_KEY) || null;
  });

  const refreshUnreadCount = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications?limit=1');
      setUnreadCount(data?.data?.unreadCount ?? 0);
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    if (user?._id) {
      refreshUnreadCount();
    } else {
      setUnreadCount(0);
    }
  }, [user?._id, refreshUnreadCount]);

  // Rehydrate session on mount via centralized single-flight token refresh (EN-001A, EN-001B)
  useEffect(() => {
    let isMounted = true;

    const initAuth = async () => {
      try {
        const { user: refreshedUser } = await requestTokenRefresh();
        if (isMounted) {
          if (refreshedUser) {
            setUser(refreshedUser);
          } else {
            const { data } = await api.get('/auth/me');
            setUser(data.data.user);
          }
        }
      } catch {
        // Unauthenticated guest visitor or expired session: clean state quietly
        if (isMounted) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    initAuth();

    const unsubscribe = subscribeAuthSync((msg) => {
      if (msg.type === 'LOGOUT' && isMounted) {
        setAccessToken(null);
        setUser(null);
      } else if (msg.type === 'LOGIN' && isMounted) {
        initAuth();
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me');
      if (data?.data?.user) {
        setUser(data.data.user);
        return data.data.user;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    setAccessToken(data.data.accessToken);
    setUser(data.data.user);
    if (data.data.user?.role) {
      setActiveRole(data.data.user.role);
      localStorage.setItem(ACTIVE_ROLE_KEY, data.data.user.role);
    }
    broadcastAuthEvent('LOGIN');
    return data;
  };

  const register = async (formData) => {
    const { data } = await api.post('/auth/register', formData);
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Clear local session regardless of network failure
    } finally {
      setAccessToken(null);
      setUser(null);
      setUnreadCount(0);
      localStorage.removeItem(ACTIVE_ROLE_KEY);
      localStorage.removeItem(LAST_DASHBOARD_KEY);
      broadcastAuthEvent('LOGOUT');
    }
  };

  const switchActiveRole = (role) => {
    const flags = deriveCapabilityFlags(user);
    const allowed =
      role === 'Student' ||
      (role === 'Organizer' && flags.isOrganizer) ||
      (role === 'ClubHead' && flags.isClubHead) ||
      (role === 'Admin' && flags.isAdmin);
    if (!allowed) return;
    setActiveRole(role);
    localStorage.setItem(ACTIVE_ROLE_KEY, role);
  };

  const flags = deriveCapabilityFlags(user);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        capabilities: user?.capabilities || null,
        activeRole: activeRole || user?.role || 'Student',
        isOrganizer: flags.isOrganizer,
        isClubHead: flags.isClubHead,
        isAdmin: flags.isAdmin,
        isScannerAuthorized: flags.isScannerAuthorized,
        authorizedDashboards: flags.authorizedDashboards,
        unreadCount,
        setUnreadCount,
        refreshUnreadCount,
        login,
        register,
        logout,
        refreshUser,
        setUser,
        switchActiveRole
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
