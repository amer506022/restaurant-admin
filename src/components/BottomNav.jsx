import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';

const tabs = [
  { path: '/orders',   label: 'الطلبات',  icon: '🛎️' },
  { path: '/finished', label: 'المنجز',   icon: '✅' },
  { path: '/menu',     label: 'المنيو',   icon: '📋' },
  { path: '/trash',    label: 'المحذوف',  icon: '🗑️' },
  { path: '/settings', label: 'الإعدادات', icon: '⚙️' },
];

export default function BottomNav() {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <div style={{
      position: 'fixed', bottom: 0, left: '50%', transform: 'translateX(-50%)',
      width: '100%', maxWidth: 480,
      background: 'var(--bg-secondary)',
      borderTop: '1px solid var(--border-color)',
      display: 'flex', zIndex: 100,
      paddingBottom: 'env(safe-area-inset-bottom)',
    }}>
      {tabs.map(tab => {
        const active = location.pathname === tab.path;
        return (
          <button
            key={tab.path}
            onClick={() => navigate(tab.path)}
            style={{
              flex: 1, padding: '10px 0',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
              background: 'none',
              color: active ? 'var(--accent-green)' : 'var(--text-muted)',
              fontSize: 9, fontWeight: active ? 700 : 500,
              transition: 'all 0.15s ease',
              borderTop: active ? '2px solid var(--accent-green)' : '2px solid transparent',
            }}
          >
            <span style={{ fontSize: 20 }}>{tab.icon}</span>
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
