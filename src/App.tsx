/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import Login from './components/Login';
import StudentDashboard from './components/StudentDashboard';
import TeacherDashboard from './components/TeacherDashboard';
import { apiFetch } from './lib/api';

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('sys_token'));
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Validate existing token
  useEffect(() => {
    const validateToken = async () => {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const res = await apiFetch('/api/auth/me', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
        } else {
          // Token expired or invalid, wipe it
          handleLogout();
        }
      } catch (err) {
        console.error('Failed to validate session token:', err);
        // Offline or server issue, keep local token for now but stop spinner
      } finally {
        setLoading(false);
      }
    };

    validateToken();
  }, [token]);

  const handleLoginSuccess = (newToken: string, authenticatedUser: any) => {
    localStorage.setItem('sys_token', newToken);
    setToken(newToken);
    setUser(authenticatedUser);
  };

  const handleLogout = () => {
    localStorage.removeItem('sys_token');
    setToken(null);
    setUser(null);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-600"></div>
          <p className="text-slate-500 font-bold text-sm">Securing platform connection...</p>
        </div>
      </div>
    );
  }

  if (!user || !token) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  if (user.type === 'teacher') {
    return (
      <TeacherDashboard 
        user={user} 
        token={token} 
        onLogout={handleLogout} 
      />
    );
  }

  return (
    <MotionWrapper>
      <StudentDashboard 
        user={user} 
        token={token} 
        onLogout={handleLogout} 
      />
    </MotionWrapper>
  );
}

// Simple layout wrap helper to avoid TS issues if not using motion/react
function MotionWrapper({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

