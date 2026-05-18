import React, { useEffect, useState } from 'react';
import { listenToFinishedOrders } from '../services/ordersService';
import { motion } from 'framer-motion';

export default function FinishedPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = listenToFinishedOrders((data) => {
      setOrders(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const totalEarnings = orders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  return (
    <div style={{ paddingBottom: 90, minHeight: '100vh' }}>
      <div style={{
        padding: '56px 16px 16px',
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
      }}>
        <h1 style={{ fontSize: 20, fontWeight: 900 }}>الطلبات المنجزة ✅</h1>
        <div style={{
          marginTop: 12, padding: '12px 16px',
          background: 'var(--accent-green-light)', borderRadius: 14,
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>إجمالي الأرباح</span>
          <span style={{ color: 'var(--accent-green)', fontWeight: 900, fontSize: 18 }}>
            {totalEarnings.toFixed(2)} ج.م
          </span>
        </div>
      </div>

      <div style={{ padding: 16 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>جاري التحميل...</div>
        ) : orders.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 64 }}>
            <div style={{ fontSize: 64, marginBottom: 16 }}>📭</div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 16, fontWeight: 600 }}>لا توجد طلبات منجزة</p>
          </div>
        ) : orders.map((order, i) => (
          <motion.div
            key={order.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            style={{
              background: 'var(--bg-card)', borderRadius: 16,
              padding: '14px 16px', marginBottom: 10,
              border: '1px solid var(--border-color)',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                طلب #{order.orderNumber || order.id?.slice(-4).toUpperCase()}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>
                {order.customerName} • {order.items?.length} منتج
              </div>
            </div>
            <div style={{ color: 'var(--accent-green)', fontWeight: 800, fontSize: 16 }}>
              {Number(order.total || 0).toFixed(2)} ج.م
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}