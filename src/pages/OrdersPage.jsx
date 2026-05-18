import React, { useEffect, useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { onSnapshot, doc } from 'firebase/firestore';
import { db } from '../services/firebase';
import { listenToNewOrders, updateRestaurantStatus } from '../services/ordersService';
import { useAdminStore } from '../store/useStore';
import OrderCard from '../components/OrderCard';

const RESTAURANT_ID = process.env.REACT_APP_RESTAURANT_ID || 'default';

const STATUS_OPTIONS = [
  { value: 'open',   label: 'مفتوح',   color: '#2ECC71' },
  { value: 'busy',   label: 'مشغول',   color: '#F59E0B' },
  { value: 'closed', label: 'مغلق',    color: '#EF4444' },
  { value: 'break',  label: 'استراحة', color: '#3B82F6' },
];

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [restaurantStatus, setRestaurantStatus] = useState('open');
  const [showStatusMenu, setShowStatusMenu] = useState(false);
  const { soundEnabled } = useAdminStore();

  // Tracks which order IDs have been seen (to detect truly new ones)
  const prevOrderIds = useRef(new Set());
  // Per-order alert set: IDs of orders that are still "ringing"
  const [alertOrderIds, setAlertOrderIds] = useState(new Set());

  // Sound state
  const [orderSoundUrl, setOrderSoundUrl] = useState('');
  const [disconnectSoundUrl, setDisconnectSoundUrl] = useState('');
  const [reconnectDelay, setReconnectDelay] = useState(30);

  // Internet disconnect state
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [showDisconnectAlert, setShowDisconnectAlert] = useState(false);
  const [disconnectAlertDismissed, setDisconnectAlertDismissed] = useState(false);

  // Audio refs — we keep one Audio object per type and loop it
  const orderAudioRef = useRef(null);
  const disconnectAudioRef = useRef(null);
  const disconnectRetryRef = useRef(null);

  // ── Load sound settings ───────────────────────────────────
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'restaurants', RESTAURANT_ID, 'settings', 'general'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setOrderSoundUrl(d.orderSoundUrl || '');
          setDisconnectSoundUrl(d.disconnectSoundUrl || '');
          setReconnectDelay(d.reconnectDelay || 30);
        }
      }
    );
    return () => unsub();
  }, []);

  // ── Build / update Audio objects when URLs change ─────────
  useEffect(() => {
    if (orderSoundUrl) {
      orderAudioRef.current = new Audio(orderSoundUrl);
      orderAudioRef.current.loop = true;
    } else {
      orderAudioRef.current = null;
    }
  }, [orderSoundUrl]);

  useEffect(() => {
    if (disconnectSoundUrl) {
      disconnectAudioRef.current = new Audio(disconnectSoundUrl);
      disconnectAudioRef.current.loop = false; // will replay via timer
    } else {
      disconnectAudioRef.current = null;
    }
  }, [disconnectSoundUrl]);

  // ── Fallback beep (used when no custom sound uploaded) ───
  const playBeep = useCallback((loop = false) => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const beep = (freq, start, dur) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.3, ctx.currentTime + start);
        g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + start + dur);
        o.start(ctx.currentTime + start);
        o.stop(ctx.currentTime + start + dur);
      };
      beep(880, 0, 0.15);
      beep(1100, 0.2, 0.15);
      beep(880, 0.4, 0.15);
      beep(1100, 0.6, 0.3);
    } catch (e) {}
  }, []);

  // ── Play / stop order sound ───────────────────────────────
  const startOrderSound = useCallback(() => {
    if (!soundEnabled) return;
    if (orderAudioRef.current) {
      orderAudioRef.current.currentTime = 0;
      orderAudioRef.current.play().catch(() => {});
    } else {
      playBeep(true);
    }
  }, [soundEnabled, playBeep]);

  const stopOrderSound = useCallback(() => {
    if (orderAudioRef.current) {
      orderAudioRef.current.pause();
      orderAudioRef.current.currentTime = 0;
    }
  }, []);

  // ── Play / stop disconnect sound ─────────────────────────
  const startDisconnectSound = useCallback(() => {
    if (!soundEnabled) return;
    if (disconnectAudioRef.current) {
      disconnectAudioRef.current.currentTime = 0;
      disconnectAudioRef.current.play().catch(() => {});
    } else {
      playBeep(false);
    }
  }, [soundEnabled, playBeep]);

  const stopDisconnectSound = useCallback(() => {
    if (disconnectAudioRef.current) {
      disconnectAudioRef.current.pause();
      disconnectAudioRef.current.currentTime = 0;
    }
    if (disconnectRetryRef.current) {
      clearTimeout(disconnectRetryRef.current);
      disconnectRetryRef.current = null;
    }
  }, []);

  // ── Internet events ───────────────────────────────────────
  useEffect(() => {
    const handleOffline = () => {
      setIsOnline(false);
      setShowDisconnectAlert(true);
      setDisconnectAlertDismissed(false);
      startDisconnectSound();
    };

    const handleOnline = () => {
      setIsOnline(true);
      setShowDisconnectAlert(false);
      stopDisconnectSound();
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [startDisconnectSound, stopDisconnectSound]);

  // Re-ring disconnect sound after delay if still offline
  useEffect(() => {
    if (!isOnline && disconnectAlertDismissed) {
      disconnectRetryRef.current = setTimeout(() => {
        if (!navigator.onLine) {
          setDisconnectAlertDismissed(false);
          startDisconnectSound();
        }
      }, reconnectDelay * 1000);
    }
    return () => {
      if (disconnectRetryRef.current) clearTimeout(disconnectRetryRef.current);
    };
  }, [isOnline, disconnectAlertDismissed, reconnectDelay, startDisconnectSound]);

  const handleDismissDisconnect = () => {
    setDisconnectAlertDismissed(true);
    stopDisconnectSound();
  };

  // ── Restaurant status ─────────────────────────────────────
  useEffect(() => {
    const ref = doc(db, 'restaurants', RESTAURANT_ID);
    const unsub = onSnapshot(ref, (snap) => {
      if (snap.exists() && snap.data().status) {
        setRestaurantStatus(snap.data().status);
      }
    });
    return () => unsub();
  }, []);

  // ── Listen to new orders ──────────────────────────────────
  useEffect(() => {
    const unsub = listenToNewOrders((data) => {
      if (prevOrderIds.current.size > 0) {
        const newOnes = data.filter(o => !prevOrderIds.current.has(o.id));
        if (newOnes.length > 0) {
          // Mark these as alert-active
          setAlertOrderIds(prev => {
            const next = new Set(prev);
            newOnes.forEach(o => next.add(o.id));
            return next;
          });
          startOrderSound();
        }
      }
      prevOrderIds.current = new Set(data.map(o => o.id));
      setOrders(data);
      setLoading(false);
    });
    return () => unsub();
  }, [startOrderSound]);

  // Stop order sound when all alerts dismissed
  useEffect(() => {
    if (alertOrderIds.size === 0) {
      stopOrderSound();
    }
  }, [alertOrderIds, stopOrderSound]);

  const handleAlertDismiss = (orderId) => {
    setAlertOrderIds(prev => {
      const next = new Set(prev);
      next.delete(orderId);
      return next;
    });
  };

  const handleStatusChange = async (status) => {
    setShowStatusMenu(false);
    await updateRestaurantStatus(status);
  };

  const currentStatus = STATUS_OPTIONS.find(s => s.value === restaurantStatus);

  return (
    <div style={{ paddingBottom: 90, minHeight: '100vh' }}>

      {/* Disconnect Banner */}
      <AnimatePresence>
        {showDisconnectAlert && !isOnline && !disconnectAlertDismissed && (
          <motion.div
            initial={{ y: -60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -60, opacity: 0 }}
            style={{
              position: 'fixed', top: 0, left: '50%', transform: 'translateX(-50%)',
              width: '100%', maxWidth: 480, zIndex: 200,
              background: '#EF4444', padding: '12px 16px',
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 20 }}>📡</span>
              <span style={{ color: 'white', fontWeight: 800, fontSize: 13 }}>انقطع الإنترنت!</span>
            </div>
            <button
              onClick={handleDismissDisconnect}
              style={{
                background: 'rgba(255,255,255,0.25)', borderRadius: 20,
                padding: '4px 12px', color: 'white', fontWeight: 700, fontSize: 12,
              }}
            >
              إيقاف التنبيه ✋
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header */}
      <div style={{
        padding: '56px 16px 16px',
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        position: 'sticky', top: 0, zIndex: 50,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 900 }}>الطلبات الحية 🛎️</h1>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 2 }}>
              {orders.length} طلب نشط
            </p>
          </div>

          {/* Status Toggle */}
          <div style={{ position: 'relative' }}>
            <button
              onClick={() => setShowStatusMenu(!showStatusMenu)}
              style={{
                padding: '8px 16px', borderRadius: 100,
                background: `${currentStatus?.color}22`,
                color: currentStatus?.color,
                fontWeight: 700, fontSize: 14,
                display: 'flex', alignItems: 'center', gap: 6,
              }}
            >
              <span style={{
                width: 8, height: 8, borderRadius: '50%',
                background: currentStatus?.color, display: 'inline-block',
              }} />
              {currentStatus?.label}
            </button>

            <AnimatePresence>
              {showStatusMenu && (
                <motion.div
                  initial={{ opacity: 0, y: -10, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -10, scale: 0.95 }}
                  style={{
                    position: 'absolute', top: '110%', left: 0,
                    background: 'var(--bg-card)', borderRadius: 16,
                    border: '1px solid var(--border-color)',
                    boxShadow: 'var(--shadow-lg)', overflow: 'hidden',
                    minWidth: 140, zIndex: 100,
                  }}
                >
                  {STATUS_OPTIONS.map(s => (
                    <button
                      key={s.value}
                      onClick={() => handleStatusChange(s.value)}
                      style={{
                        width: '100%', padding: '12px 16px',
                        display: 'flex', alignItems: 'center', gap: 10,
                        background: restaurantStatus === s.value ? `${s.color}22` : 'none',
                        color: restaurantStatus === s.value ? s.color : 'var(--text-primary)',
                        fontSize: 14, fontWeight: 600, textAlign: 'right',
                        borderBottom: '1px solid var(--border-color)',
                      }}
                    >
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.color, flexShrink: 0 }} />
                      {s.label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Orders List */}
      <div style={{ padding: 16 }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: 48, color: 'var(--text-muted)' }}>
            جاري التحميل...
          </div>
        ) : orders.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 64 }}>
            <div style={{ fontSize: 64, marginBottom: 16 }}>🌙</div>
            <p style={{ color: 'var(--text-secondary)', fontSize: 16, fontWeight: 600 }}>لا توجد طلبات حالياً</p>
            <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>ستظهر الطلبات الجديدة هنا فوراً</p>
          </div>
        ) : (
          <AnimatePresence>
            {orders.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                isNew={alertOrderIds.has(order.id)}
                onAlertDismiss={handleAlertDismiss}
              />
            ))}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}
