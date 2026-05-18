import React, { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { Toaster } from 'react-hot-toast';
import { auth } from './services/firebase';
import { useAdminStore } from './store/useStore';
import './styles/global.css';

import LoginPage    from './pages/LoginPage';
import OrdersPage   from './pages/OrdersPage';
import FinishedPage from './pages/FinishedPage';
import TrashPage    from './pages/TrashPage';
import SettingsPage from './pages/SettingsPage';
import MenuPage     from './pages/MenuPage';
import BottomNav    from './components/BottomNav';

export default function App() {
  const { theme } = useAdminStore();
  const [user,     setUser]     = useState(undefined);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setChecking(false);
    });
    return () => unsub();
  }, []);

  if (checking) {
    return (
      <div style={{
        minHeight: '100vh', display: 'flex', alignItems: 'center',
        justifyContent: 'center', background: 'var(--bg-primary)',
      }}>
        <div style={{ fontSize: 40 }}>⏳</div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <div style={{ position: 'relative', minHeight: '100vh' }}>
        <Routes>
          {!user ? (
            <>
              <Route path="/login" element={<LoginPage />} />
              <Route path="*"      element={<Navigate to="/login" replace />} />
            </>
          ) : (
            <>
              <Route path="/"         element={<Navigate to="/orders" replace />} />
              <Route path="/orders"   element={<OrdersPage />} />
              <Route path="/finished" element={<FinishedPage />} />
              <Route path="/menu"     element={<MenuPage />} />
              <Route path="/trash"    element={<TrashPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="*"         element={<Navigate to="/orders" replace />} />
            </>
          )}
        </Routes>

        {user && <BottomNav />}

        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              fontFamily: 'Cairo, sans-serif',
              fontSize: 14,
              borderRadius: 14,
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
            },
          }}
        />
      </div>
    </BrowserRouter>
  );
}
