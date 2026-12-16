import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api.js';

const ConfigContext = createContext(null);

const INITIAL_SHELL_CONFIG = {
  campusName: 'KIET Group of Institutions',
  campusTagline: 'Centralized Campus Event Management Platform',
  locationLabel: '',
  allowedEmailDomains: [],
  departments: [],
  academicYears: [1, 2, 3, 4],
  sections: ['A', 'B', 'C', 'D', 'E', 'F'],
  eventCategories: ['Technical', 'Cultural', 'Sports', 'Workshop', 'Seminar', 'Hackathon'],
  ticketPrefix: 'EVN',
  contactInfo: {
    officeName: 'Student Welfare Office',
    officeLocation: '',
    supportEmail: '',
    helpline: ''
  },
  branding: {
    disclaimer: ''
  }
};

export const ConfigProvider = ({ children }) => {
  const [campusConfig, setCampusConfig] = useState(INITIAL_SHELL_CONFIG);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [configError, setConfigError] = useState('');

  const refreshConfig = useCallback(async () => {
    setLoadingConfig(true);
    setConfigError('');
    try {
      const { data } = await api.get('/config/public');
      if (data?.data) {
        setCampusConfig(data.data);
      }
    } catch (err) {
      setConfigError(err.response?.data?.message || 'Unable to load campus configuration.');
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    refreshConfig();
  }, [refreshConfig]);

  return (
    <ConfigContext.Provider value={{ campusConfig, loadingConfig, configError, refreshConfig }}>
      {children}
    </ConfigContext.Provider>
  );
};

export const useCampusConfig = () => {
  const ctx = useContext(ConfigContext);
  if (!ctx) {
    throw new Error('useCampusConfig must be used within a ConfigProvider');
  }
  return ctx;
};
