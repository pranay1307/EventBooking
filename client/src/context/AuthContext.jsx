import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { setAccessToken, requestTokenRefresh } from '../services/api.js';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeRole, setActiveRole] = useState(() => {
    return localStorage.getItem('eventnest_active_role') || null;
  });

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

    return () => {
      isMounted = false;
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
      localStorage.setItem('eventnest_active_role', data.data.user.role);
    }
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
      localStorage.removeItem('eventnest_active_role');
      localStorage.removeItem('eventnest_last_dashboard');
    }
  };

  const switchActiveRole = (role) => {
    setActiveRole(role);
    localStorage.setItem('eventnest_active_role', role);
  };

  // Determine authorized roles for this account
  const isOrganizer = user?.role === 'Organizer' || user?.role === 'Admin' || user?.role === 'ClubHead';
  const isClubHead = user?.role === 'ClubHead' || user?.role === 'Admin';
  const isAdmin = user?.role === 'Admin';

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: !!user,
        activeRole: activeRole || user?.role || 'Student',
        isOrganizer,
        isClubHead,
        isAdmin,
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
