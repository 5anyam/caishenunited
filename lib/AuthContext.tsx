'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import Cookies from 'js-cookie';

interface User {
  id: number;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
}

interface RegisterData {
  email: string;
  username?: string;
  password: string;
  first_name?: string;
  last_name?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (data: RegisterData) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedUser = Cookies.get('caishen_user');
    if (savedUser) {
      try {
        setUser(JSON.parse(savedUser) as User);
      } catch (error) {
        console.error('Failed to parse saved user:', error);
        Cookies.remove('caishen_user');
      }
    }
    setLoading(false);
  }, []);

  // Login/register go through this site's server, which sets an httpOnly
  // session cookie. The caishen_user cookie is only used to show the UI.
  const saveUser = (u: User) => {
    setUser(u);
    Cookies.set('caishen_user', JSON.stringify(u), { expires: 7, sameSite: 'lax' });
  };

  const login = async (username: string, password: string) => {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const result = (await response.json().catch(() => ({}))) as { user?: User; error?: string };
    if (!response.ok || !result.user) {
      throw new Error(result.error || 'Login failed. Please check credentials.');
    }
    saveUser(result.user);
  };

  const register = async (data: RegisterData) => {
    const response = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = (await response.json().catch(() => ({}))) as { user?: User; error?: string };
    if (!response.ok) throw new Error(result.error || 'Registration failed');
    if (result.user) saveUser(result.user);
  };

  const logout = () => {
    setUser(null);
    Cookies.remove('caishen_user');
    Cookies.remove('caishen_token');
    void fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}