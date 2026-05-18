import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';
import { markOrderDone, moveOrderToTrash, updateOrder } from '../services/ordersService';
import { buildInvoice } from '../pages/SettingsPage';

const RESTAURANT_ID = process.env.REACT_APP_RESTAURANT_ID || 'default';

export default function OrderCard({ order, isNew, onAlertDismiss }) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editNote, setEditNote] = useState(order.notes || '');
  const [loading, setLoading] = useState(false);

  // WhatsApp notes from settings
  const [receiveNoteTop, setReceiveNoteTop] = useState('');
  const [receiveNoteBottom, setReceiveNoteBottom] = useState('');
  const [editNoteTop, setEditNoteTop] = useState('');
  const [editNoteBottom, setEditNoteBottom] = useState('');
  const [otpEnabled, setOtpEnabled] = useState(true);

  // Edit invoice popup
  const [showEditInvoicePopup, setShowEditInvoicePopup] = useState(false);

  // Per-order alert state (new orders ring until dismissed)
  const [alertActive, setAlertActive] = useState(isNew);

  useEffect(() => {
    setAlertActive(isNew);
  }, [isNew]);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'restaurants', RESTAURANT_ID, 'settings', 'general'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setReceiveNoteTop(d.receiveNoteTop || '');
          setReceiveNoteBottom(d.receiveNoteBottom || '');
          setEditNoteTop(d.editNoteTop || '');
          setEditNoteBottom(d.editNoteBottom || '');
          setOtpEnabled(d.otpEnabled !== false);
        }
      }
    );
    return () => unsub();
  }, []);

  const formatTime = (ts) => {
    if (!ts) return '';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
  };

  const formatPrice = (n) => `${Number(n || 0).toFixed(2)} ج.م`;

  const handleDone = async () => {
    setLoading(true);
    await markOrderDone(order.id);
    toast.success('تم إنجاز الطلب ✅');
    setLoading(false);
  };

  const handleDelete = async () => {
    setLoading(true);
    await moveOrderToTrash(order.id);
    toast('تم نقل الطلب للمحذوفات 🗑️');
    setLoading(false);
  };

  const handleSaveEdit = async () => {
    setLoading(true);
    await updateOrder(order.id, { notes: editNote });
    toast.success('تم تحديث الطلب');
    setEditing(false);
    setLoading(false);
    // Show edit invoice popup after saving
    setShowEditInvoicePopup(true);
  };

  // Send receive invoice via WhatsApp link
  const sendReceiveInvoice = () => {
    const text = buildInvoice(order, receiveNoteTop, receiveNoteBottom);
    const phone = (order.customerWhatsapp || order.customerPhone || '').replace(/\D/g, '');
    if (!phone) { toast.error('لا يوجد رقم واتساب للعميل'); return; }
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank');
  };

  // Send edit invoice via WhatsApp link
  const sendEditInvoice = () => {
    const updatedOrder = { ...order, notes: editNote };
    const text = buildInvoice(updatedOrder, editNoteTop, editNoteBottom);
    const phone = (order.customerWhatsapp || order.customerPhone || '').replace(/\D/g, '');
    if (!phone) { toast.error('لا يوجد رقم واتساب للعميل'); return; }
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank');
    setShowEditInvoicePopup(false);
  };

  const handleDismissAlert = (e) => {
    e.stopPropagation();
    setAlertActive(false);
    onAlertDismiss?.(order.id);
  };

  const isNewStatus = order.status === 'new';

  return (
    <>
      <motion.div
        layout
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        style={{
          background: 'var(--bg-card)',
          borderRadius: 20,
          marginBottom: 12,
          overflow: 'hidden',
          border: isNewStatus ? '2px solid var(--accent-green)' : '1px solid var(--border-color)',
          boxShadow: isNewStatus ? '0 0 20px rgba(46,204,113,0.15)' : 'var(--shadow-md)',
        }}
      >
        {/* Alert Banner فوق الطلب */}
        {alertActive && isNewStatus && (
          <div style={{
            background: 'var(--accent-green)',
            padding: '8px 16px',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 18, animation: 'shake 0.5s infinite' }}>🔔</span>
              <span style={{ color: 'white', fontWeight: 800, fontSize: 13 }}>طلب جديد وصل!</span>
            </div>
            <button
              onClick={handleDismissAlert}
              style={{
                background: 'rgba(255,255,255,0.25)', borderRadius: 20,
                padding: '4px 12px', color: 'white', fontWeight: 700, fontSize: 12,
              }}
            >
              إيقاف التنبيه ✋
            </button>
          </div>
        )}

        {/* Header */}
        <div
          onClick={() => setExpanded(!expanded)}
          style={{
            padding: '16px 16px 12px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {isNewStatus && (
              <div style={{
                width: 10, height: 10, borderRadius: '50%',
                background: 'var(--accent-green)',
                animation: 'pulse 1.5s infinite',
              }} />
            )}
            <div>
              <div style={{ fontWeight: 800, fontSize: 16 }}>
                طلب #{order.orderNumber || order.id?.slice(-4).toUpperCase()}
              </div>
              <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>
                {formatTime(order.createdAt)} • {order.customerName || 'عميل'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--accent-green)' }}>
              {formatPrice(order.total)}
            </div>
            <span style={{
              color: 'var(--text-muted)', fontSize: 18,
              transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease', display: 'inline-block',
            }}>⌄</span>
          </div>
        </div>

        {/* Expanded Content */}
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              style={{ overflow: 'hidden' }}
            >
              <div style={{ padding: '0 16px 16px', borderTop: '1px solid var(--border-color)' }}>

                {/* Customer Info */}
                <div style={{ paddingTop: 12, marginBottom: 12 }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 6, fontWeight: 600 }}>بيانات العميل</div>
                  <div style={{ fontSize: 14, marginBottom: 4 }}>📱 {order.customerPhone || '—'}</div>
                  {order.customerWhatsapp && <div style={{ fontSize: 14, marginBottom: 4 }}>💬 {order.customerWhatsapp}</div>}
                  {order.deliveryAddress && (
                    <div style={{ fontSize: 14, color: 'var(--text-secondary)' }}>
                      📍 {order.deliveryAddress.city} - {order.deliveryAddress.area} - {order.deliveryAddress.building}
                    </div>
                  )}
                </div>

                {/* Items */}
                <div style={{ marginBottom: 12 }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: 11, marginBottom: 8, fontWeight: 600 }}>المنتجات</div>
                  {(order.items || []).map((item, i) => (
                    <div key={i} style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                      padding: '8px 0',
                      borderBottom: i < order.items.length - 1 ? '1px solid var(--border-color)' : 'none',
                    }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{item.name || item.nameAr}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>
                          {item.size && `المقاس: ${item.size} • `}
                          {item.weight && `الوزن: ${item.weight}جم • `}
                          الكمية: {item.quantity}
                          {item.addons?.length > 0 && ` • إضافات: ${item.addons.map(a => a.name).join(', ')}`}
                        </div>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--accent-green)' }}>
                        {formatPrice(item.totalPrice || item.price * item.quantity)}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Price Summary */}
                <div style={{ background: 'var(--bg-input)', borderRadius: 12, padding: 12, marginBottom: 12 }}>
                  {order.deliveryFee > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                      <span style={{ color: 'var(--text-secondary)' }}>رسوم التوصيل</span>
                      <span>{formatPrice(order.deliveryFee)}</span>
                    </div>
                  )}
                  {order.discount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                      <span style={{ color: 'var(--text-secondary)' }}>الخصم</span>
                      <span style={{ color: 'var(--accent-red)' }}>- {formatPrice(order.discount)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15, fontWeight: 800 }}>
                    <span>الإجمالي</span>
                    <span style={{ color: 'var(--accent-green)' }}>{formatPrice(order.total)}</span>
                  </div>
                </div>

                {/* Payment */}
                <div style={{ marginBottom: 12, fontSize: 13 }}>
                  <span style={{ color: 'var(--text-muted)' }}>الدفع: </span>
                  <span style={{
                    background: 'var(--accent-blue-light)', color: 'var(--accent-blue)',
                    padding: '3px 10px', borderRadius: 20, fontWeight: 600, fontSize: 12,
                  }}>
                    {order.paymentMethod === 'cash' ? '💵 كاش' : '💳 أونلاين'}
                  </span>
                </div>

                {/* Notes */}
                {editing ? (
                  <div style={{ marginBottom: 12 }}>
                    <textarea
                      value={editNote}
                      onChange={e => setEditNote(e.target.value)}
                      placeholder="ملاحظات الطلب..."
                      style={{
                        width: '100%', padding: 12, borderRadius: 12,
                        background: 'var(--bg-input)', border: '1px solid var(--border-color)',
                        color: 'var(--text-primary)', fontSize: 14, resize: 'none', minHeight: 80,
                      }}
                    />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button
                        onClick={handleSaveEdit}
                        disabled={loading}
                        style={{
                          flex: 1, padding: '10px 0', borderRadius: 12,
                          background: 'var(--accent-green)', color: 'white', fontWeight: 700, fontSize: 14,
                        }}
                      >حفظ التعديل</button>
                      <button
                        onClick={() => setEditing(false)}
                        style={{
                          flex: 1, padding: '10px 0', borderRadius: 12,
                          background: 'var(--bg-input)', color: 'var(--text-secondary)', fontWeight: 700, fontSize: 14,
                        }}
                      >إلغاء</button>
                    </div>
                  </div>
                ) : order.notes ? (
                  <div style={{
                    background: 'var(--accent-yellow-light)', borderRadius: 12, padding: 10, marginBottom: 12,
                    fontSize: 13, color: 'var(--accent-yellow)',
                  }}>
                    📝 {order.notes}
                  </div>
                ) : null}

                {/* Actions */}
                <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                  <button
                    onClick={handleDone}
                    disabled={loading}
                    style={{
                      flex: 2, padding: '12px 0', borderRadius: 14,
                      background: 'var(--accent-green)', color: 'white',
                      fontWeight: 800, fontSize: 15,
                    }}
                  >✅ تم</button>
                  <button
                    onClick={() => setEditing(!editing)}
                    style={{
                      flex: 1, padding: '12px 0', borderRadius: 14,
                      background: 'var(--accent-blue-light)', color: 'var(--accent-blue)',
                      fontWeight: 700, fontSize: 14,
                    }}
                  >✏️ تعديل</button>
                  <button
                    onClick={handleDelete}
                    disabled={loading}
                    style={{
                      flex: 1, padding: '12px 0', borderRadius: 14,
                      background: 'var(--accent-red-light)', color: 'var(--accent-red)',
                      fontWeight: 700, fontSize: 14,
                    }}
                  >🗑️</button>
                </div>

                {/* WhatsApp button — OTP معطّل بس */}
                {!otpEnabled && (
                  <button
                    onClick={sendReceiveInvoice}
                    style={{
                      width: '100%', padding: '11px 0', borderRadius: 14,
                      background: '#25D36622', color: '#25D366',
                      fontWeight: 700, fontSize: 14,
                      border: '1px solid #25D36644',
                      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    }}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="#25D366">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347"/>
                    </svg>
                    رسالة استلام الطلب
                  </button>
                )}

              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <style>{`
          @keyframes pulse {
            0%, 100% { opacity: 1; transform: scale(1); }
            50% { opacity: 0.5; transform: scale(1.5); }
          }
          @keyframes shake {
            0%, 100% { transform: rotate(0deg); }
            25% { transform: rotate(-15deg); }
            75% { transform: rotate(15deg); }
          }
        `}</style>
      </motion.div>

      {/* Edit Invoice Popup */}
      <AnimatePresence>
        {showEditInvoicePopup && (
          <div style={{
            position: 'fixed', inset: 0, zIndex: 300,
            background: 'rgba(0,0,0,0.75)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
          }}>
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              style={{
                background: 'var(--bg-card)', borderRadius: 24, padding: 26,
                width: '100%', maxWidth: 340, textAlign: 'center',
                border: '1px solid var(--border-color)',
              }}
            >
              <div style={{ fontSize: 40, marginBottom: 10 }}>📩</div>
              <div style={{ fontWeight: 900, fontSize: 17, marginBottom: 8 }}>إرسال فاتورة التعديل؟</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 22, lineHeight: 1.6 }}>
                تم حفظ التعديل. هل تريد إرسال الفاتورة المعدّلة للعميل على واتساب؟
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  onClick={() => setShowEditInvoicePopup(false)}
                  style={{
                    flex: 1, padding: '12px 0', borderRadius: 14,
                    background: 'var(--bg-input)', color: 'var(--text-secondary)', fontWeight: 700,
                  }}
                >
                  لا
                </button>
                <button
                  onClick={sendEditInvoice}
                  style={{
                    flex: 1, padding: '12px 0', borderRadius: 14,
                    background: '#25D366', color: 'white', fontWeight: 700,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="white">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347"/>
                  </svg>
                  نعم، إرسال
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
