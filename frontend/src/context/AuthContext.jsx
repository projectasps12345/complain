import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  // Synchronously hydrate user from localStorage to eliminate role-loading race conditions
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('civic_user');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });
  const [token, setToken] = useState(localStorage.getItem('civic_token') || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const savedToken = localStorage.getItem('civic_token');
      if (savedToken) {
        try {
          const res = await api.get('/auth/me');
          setUser(res.data.user);
          localStorage.setItem('civic_user', JSON.stringify(res.data.user));
        } catch (err) {
          console.error('Session validation error:', err);
          logout();
        }
      } else {
        setUser(null);
      }
      setLoading(false);
    };

    initAuth();
  }, []);

  const login = async (email, password, portalRole = null) => {
    const res = await api.post('/auth/login', { email, password, portalRole });
    const { token: jwtToken, user: userData } = res.data;
    localStorage.setItem('civic_token', jwtToken);
    localStorage.setItem('civic_user', JSON.stringify(userData));
    setToken(jwtToken);
    setUser(userData);
    return userData;
  };

  const register = async (name, email, password, phone, role = 'citizen', ward = 'Ward 1', department_id = null) => {
    const res = await api.post('/auth/register', { name, email, password, phone, role, ward, department_id });
    const { token: jwtToken, user: userData } = res.data;
    localStorage.setItem('civic_token', jwtToken);
    localStorage.setItem('civic_user', JSON.stringify(userData));
    setToken(jwtToken);
    setUser(userData);
    return userData;
  };

  const setSession = (jwtToken, userData) => {
    localStorage.setItem('civic_token', jwtToken);
    localStorage.setItem('civic_user', JSON.stringify(userData));
    setToken(jwtToken);
    setUser(userData);
  };

  const quickDemoLogin = async (roleType) => {
    let email = 'citizen@demo.com';
    if (roleType === 'officer') email = 'officer.pwd@demo.com';
    else if (roleType === 'admin') email = 'admin@demo.com';
    return await login(email, 'password123');
  };

  const logout = () => {
    localStorage.removeItem('civic_token');
    localStorage.removeItem('civic_user');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout, quickDemoLogin, setSession }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
