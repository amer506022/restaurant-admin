import React, { useEffect, useState } from 'react';
import { listenToTrashOrders, restoreOrder } from '../services/ordersService';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';

export default function TrashPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = listenToTrashOrders((data) => {
      setOrders(data);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const handleRestore = async (orderId) => {
    await restoreOrder(orderId);
    toast.success('تم استعادة الطلب ✅');
  };

  return (
    <div style={{ paddingBottom: 90, minHeight: '100vh' }}>
      <div style={{
        padding: '56px 16px 16px',
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
      }}>
        <h1 style={{ fontSize: 20, fontWeight: 900 }}>المحذوفات 🗑️</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>
          {orders.length} طلب محذوف
        </p>
      </div>

      <div style={{ padding: 16 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>
            جاري التحميل...
          </div>
        ) : orders.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 64 }}>
            <div style={{ fontSize: 64, marginBottom: 16 }}>🧹</div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 16, fontWeight: 600 }}>
              المحذوفات فارغة
            </p>
          </div>
        ) : orders.map((order, i) => (
          <motion.div
            key={order.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.03 }}
            style={{
              background: 'var(--bg-card)',
              borderRadius: 16,
              padding: '14px 16px',
              marginBottom: 10,
              border: '1px solid var(--border-color)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>
                طلب #{order.orderNumber || order.id?.slice(-4).toUpperCase()}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>
                {order.customerName} • {Number(order.total || 0).toFixed(2)} ج.م
              </div>
            </div>
            <button
              onClick={() => handleRestore(order.id)}
              style={{
                padding: '8px 16px',
                borderRadius: 100,
                background: 'var(--accent-blue-light)',
                color: 'var(--accent-blue)',
                fontWeight: 700,
                fontSize: 13,
              }}
            >
              استعادة
            </button>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
