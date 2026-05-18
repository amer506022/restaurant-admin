import React, { useEffect, useState, useRef } from 'react';
import { signOut } from 'firebase/auth';
import { auth, db, storage } from '../services/firebase';
import { doc, onSnapshot, setDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { useAdminStore } from '../store/useStore';
import toast from 'react-hot-toast';

const RESTAURANT_ID = process.env.REACT_APP_RESTAURANT_ID || 'default';

// ─── helper: build invoice text ──────────────────────────────
export function buildInvoice(order, noteTop = '', noteBottom = '') {
  const currency = 'ج.م';
  const items = (order.items || [])
    .map(i => `• ${i.nameAr || i.name} × ${i.quantity} = ${currency}${(i.totalPrice || i.price * i.quantity).toFixed(2)}`)
    .join('\n');

  const addr = order.deliveryAddress
    ? `${order.deliveryAddress.city || ''} - ${order.deliveryAddress.area || ''} - ${order.deliveryAddress.building || ''}`
    : '';

  const pay = order.paymentMethod === 'cash' ? '💵 كاش' : '💳 أونلاين';

  let msg = '';
  if (noteTop) msg += `${noteTop}\n\n`;
  msg += `🧾 *فاتورة طلب #${order.orderNumber || order.id?.slice(-4).toUpperCase()}*\n`;
  msg += `👤 ${order.customerName || ''}\n\n`;
  msg += `${items}\n\n`;
  if (order.deliveryFee > 0) msg += `🚚 التوصيل: ${currency}${Number(order.deliveryFee).toFixed(2)}\n`;
  if (order.discount > 0) msg += `🎁 الخصم: -${currency}${Number(order.discount).toFixed(2)}\n`;
  msg += `💰 *الإجمالي: ${currency}${Number(order.total).toFixed(2)}*\n`;
  msg += `💳 الدفع: ${pay}\n`;
  if (addr) msg += `📍 ${addr}\n`;
  if (noteBottom) msg += `\n${noteBottom}`;

  return msg;
}

export default function SettingsPage() {
  const { theme, setTheme, soundEnabled, setSoundEnabled } = useAdminStore();

  // ── Firestore settings ────────────────────────────────────
  const [otpEnabled, setOtpEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(true);

  // ── Restaurant info ───────────────────────────────────────
  const [restName, setRestName] = useState('');
  const [restNameAr, setRestNameAr] = useState('');
  const [restTagline, setRestTagline] = useState('');
  const [restTaglineAr, setRestTaglineAr] = useState('');
  const [restLogo, setRestLogo] = useState('');
  const [restCover, setRestCover] = useState('');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [savingRest, setSavingRest] = useState(false);
  const logoRef = useRef();
  const coverRef = useRef();

  // ── WhatsApp message templates ────────────────────────────
  const [receiveNoteTop, setReceiveNoteTop] = useState('');
  const [receiveNoteBottom, setReceiveNoteBottom] = useState('');
  const [editNoteTop, setEditNoteTop] = useState('');
  const [editNoteBottom, setEditNoteBottom] = useState('');

  // ── Sounds ────────────────────────────────────────────────
  const [orderSoundUrl, setOrderSoundUrl] = useState('');
  const [disconnectSoundUrl, setDisconnectSoundUrl] = useState('');
  const [reconnectDelay, setReconnectDelay] = useState(30);
  const [uploadingOrderSound, setUploadingOrderSound] = useState(false);
  const [uploadingDisconnectSound, setUploadingDisconnectSound] = useState(false);
  const orderSoundRef = useRef();
  const disconnectSoundRef = useRef();

  // ── Load everything from Firestore ───────────────────────
  useEffect(() => {
    const unSub1 = onSnapshot(
      doc(db, 'restaurants', RESTAURANT_ID, 'settings', 'general'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setOtpEnabled(d.otpEnabled !== false);
          setReceiveNoteTop(d.receiveNoteTop || '');
          setReceiveNoteBottom(d.receiveNoteBottom || '');
          setEditNoteTop(d.editNoteTop || '');
          setEditNoteBottom(d.editNoteBottom || '');
          setOrderSoundUrl(d.orderSoundUrl || '');
          setDisconnectSoundUrl(d.disconnectSoundUrl || '');
          setReconnectDelay(d.reconnectDelay || 30);
        }
        setLoadingSettings(false);
      }
    );
    const unSub2 = onSnapshot(
      doc(db, 'restaurants', RESTAURANT_ID),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setRestName(d.name || '');
          setRestNameAr(d.nameAr || '');
          setRestTagline(d.tagline || '');
          setRestTaglineAr(d.taglineAr || '');
          setRestLogo(d.logoImage || '');
          setRestCover(d.coverImage || '');
        }
      }
    );
    return () => { unSub1(); unSub2(); };
  }, []);

  // ── Save general settings ─────────────────────────────────
  const saveSettings = async (patch) => {
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'restaurants', RESTAURANT_ID, 'settings', 'general'),
        { ...patch, updatedAt: serverTimestamp() },
        { merge: true }
      );
    } catch { toast.error('فشل الحفظ'); }
    setSaving(false);
  };

  const handleOtpToggle = async () => {
    const newVal = !otpEnabled;
    setOtpEnabled(newVal);
    await saveSettings({ otpEnabled: newVal });
    toast.success(newVal ? 'تم تفعيل OTP ✅' : 'تم تعطيل OTP ⚠️');
  };

  const saveNotes = async () => {
    await saveSettings({ receiveNoteTop, receiveNoteBottom, editNoteTop, editNoteBottom });
    toast.success('تم حفظ الملاحظات ✅');
  };

  const saveSoundSettings = async () => {
    await saveSettings({ reconnectDelay: Number(reconnectDelay) });
    toast.success('تم حفظ إعدادات النغمات ✅');
  };

  // ── Save restaurant info ──────────────────────────────────
  const saveRestaurantInfo = async () => {
    setSavingRest(true);
    try {
      await setDoc(
        doc(db, 'restaurants', RESTAURANT_ID),
        {
          name: restName,
          nameAr: restNameAr,
          tagline: restTagline,
          taglineAr: restTaglineAr,
          logoImage: restLogo,
          coverImage: restCover,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      toast.success('تم حفظ بيانات المطعم ✅');
    } catch { toast.error('فشل الحفظ'); }
    setSavingRest(false);
  };

  // ── Upload image to Firebase Storage ─────────────────────
  const uploadImage = async (file, path, onDone, setUploading) => {
    if (!file) return;
    setUploading(true);
    try {
      const storageRef = ref(storage, `restaurants/${RESTAURANT_ID}/${path}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      onDone(url);
      toast.success('تم رفع الصورة ✅');
    } catch { toast.error('فشل رفع الصورة'); }
    setUploading(false);
  };

  // ── Upload sound ──────────────────────────────────────────
  const uploadSound = async (file, path, settingKey, onDone, setUploading) => {
    if (!file) return;
    setUploading(true);
    try {
      const storageRef = ref(storage, `restaurants/${RESTAURANT_ID}/sounds/${path}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      onDone(url);
      await saveSettings({ [settingKey]: url });
      toast.success('تم رفع النغمة ✅');
    } catch { toast.error('فشل رفع النغمة'); }
    setUploading(false);
  };

  const handleLogout = async () => {
    await signOut(auth);
    toast('تم تسجيل الخروج 👋');
  };

  const ToggleRow = ({ label, sublabel, value, onToggle, disabled }) => (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '16px 0', borderBottom: '1px solid var(--border-color)',
    }}>
      <div>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{label}</div>
        {sublabel && <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 3 }}>{sublabel}</div>}
      </div>
      <button onClick={onToggle} disabled={disabled} style={{
        width: 52, height: 28, borderRadius: 100,
        background: value ? 'var(--accent-green)' : 'var(--bg-input)',
        border: '1px solid var(--border-color)', position: 'relative',
        transition: 'background 0.2s', flexShrink: 0,
      }}>
        <span style={{
          position: 'absolute', top: 3,
          right: value ? 3 : 'auto', left: value ? 'auto' : 3,
          width: 20, height: 20, borderRadius: '50%',
          background: 'white', transition: 'all 0.2s',
          boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
        }} />
      </button>
    </div>
  );

  const SectionCard = ({ title, children }) => (
    <div style={{
      background: 'var(--bg-card)', borderRadius: 20,
      padding: '4px 16px 16px', marginBottom: 16,
      border: '1px solid var(--border-color)',
    }}>
      <div style={{ padding: '14px 0 10px', color: 'var(--text-muted)', fontSize: 11, fontWeight: 700, letterSpacing: 1 }}>
        {title}
      </div>
      {children}
    </div>
  );

  const InputField = ({ label, value, onChange, placeholder, dir = 'rtl' }) => (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>{label}</div>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        dir={dir}
        style={{
          width: '100%', padding: '11px 14px', borderRadius: 12,
          background: 'var(--bg-input)', border: '1px solid var(--border-color)',
          color: 'var(--text-primary)', fontSize: 14,
        }}
      />
    </div>
  );

  const TextareaField = ({ label, value, onChange, placeholder }) => (
    <div style={{ marginBottom: 12 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>{label}</div>
      <textarea
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        rows={2}
        style={{
          width: '100%', padding: '11px 14px', borderRadius: 12,
          background: 'var(--bg-input)', border: '1px solid var(--border-color)',
          color: 'var(--text-primary)', fontSize: 14, resize: 'none',
        }}
      />
    </div>
  );

  const ImageUploadRow = ({ label, url, inputRef, uploading, onFileChange, onUrlChange }) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>{label}</div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        {url ? (
          <img src={url} alt="" style={{ width: 56, height: 56, borderRadius: 12, objectFit: 'cover', flexShrink: 0 }}
            onError={e => e.target.style.display = 'none'} />
        ) : (
          <div style={{ width: 56, height: 56, borderRadius: 12, background: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 }}>🖼️</div>
        )}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <input
            value={url}
            onChange={e => onUrlChange(e.target.value)}
            placeholder="رابط URL (اختياري)"
            dir="ltr"
            style={{
              width: '100%', padding: '9px 12px', borderRadius: 10,
              background: 'var(--bg-input)', border: '1px solid var(--border-color)',
              color: 'var(--text-primary)', fontSize: 12,
            }}
          />
          <button
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            style={{
              padding: '8px 0', borderRadius: 10,
              background: uploading ? 'var(--bg-input)' : 'var(--accent-blue-light)',
              color: uploading ? 'var(--text-muted)' : 'var(--accent-blue)',
              fontWeight: 700, fontSize: 13,
            }}
          >
            {uploading ? 'جاري الرفع...' : '📱 رفع من الجهاز'}
          </button>
          <input ref={inputRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => e.target.files[0] && onFileChange(e.target.files[0])} />
        </div>
      </div>
    </div>
  );

  const SoundUploadRow = ({ label, url, inputRef, uploading, onFileChange }) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>{label}</div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: 'var(--bg-input)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>🔔</div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {url && (
            <audio controls src={url} style={{ width: '100%', height: 32 }} />
          )}
          <button
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            style={{
              padding: '8px 0', borderRadius: 10,
              background: uploading ? 'var(--bg-input)' : 'var(--accent-blue-light)',
              color: uploading ? 'var(--text-muted)' : 'var(--accent-blue)',
              fontWeight: 700, fontSize: 13,
            }}
          >
            {uploading ? 'جاري الرفع...' : `📱 ${url ? 'تغيير النغمة' : 'رفع نغمة'}`}
          </button>
          <input ref={inputRef} type="file" accept="audio/*" style={{ display: 'none' }}
            onChange={e => e.target.files[0] && onFileChange(e.target.files[0])} />
        </div>
      </div>
    </div>
  );

  return (
    <div style={{ paddingBottom: 100, minHeight: '100vh' }}>
      <div style={{
        padding: '56px 16px 16px',
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
      }}>
        <h1 style={{ fontSize: 20, fontWeight: 900 }}>الإعدادات ⚙️</h1>
      </div>

      <div style={{ padding: 16 }}>

        {/* ── بيانات المطعم ── */}
        <SectionCard title="بيانات المطعم">
          <ImageUploadRow
            label="اللوجو"
            url={restLogo}
            inputRef={logoRef}
            uploading={uploadingLogo}
            onUrlChange={setRestLogo}
            onFileChange={(file) => uploadImage(file, 'logo', setRestLogo, setUploadingLogo)}
          />
          <ImageUploadRow
            label="صورة الغلاف (Cover)"
            url={restCover}
            inputRef={coverRef}
            uploading={uploadingCover}
            onUrlChange={setRestCover}
            onFileChange={(file) => uploadImage(file, 'cover', setRestCover, setUploadingCover)}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <InputField label="الاسم بالعربي" value={restNameAr} onChange={setRestNameAr} placeholder="اسم المطعم" />
            <InputField label="الاسم بالإنجليزي" value={restName} onChange={setRestName} placeholder="Restaurant Name" dir="ltr" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <InputField label="الوصف بالعربي" value={restTaglineAr} onChange={setRestTaglineAr} placeholder="وصف قصير" />
            <InputField label="الوصف بالإنجليزي" value={restTagline} onChange={setRestTagline} placeholder="Short tagline" dir="ltr" />
          </div>
          <button
            onClick={saveRestaurantInfo}
            disabled={savingRest}
            style={{
              width: '100%', padding: '12px 0', borderRadius: 14, marginTop: 4,
              background: savingRest ? 'var(--bg-input)' : 'var(--accent-green)',
              color: savingRest ? 'var(--text-muted)' : 'white',
              fontWeight: 800, fontSize: 15,
            }}
          >
            {savingRest ? 'جاري الحفظ...' : 'حفظ بيانات المطعم ✅'}
          </button>
        </SectionCard>

        {/* ── الأمان والـ OTP ── */}
        <SectionCard title="الأمان والتحقق">
          {loadingSettings ? (
            <div style={{ padding: '16px 0', color: 'var(--text-muted)', fontSize: 14 }}>جاري التحميل...</div>
          ) : (
            <>
              <ToggleRow
                label="التحقق بـ OTP (واتساب)"
                sublabel={otpEnabled ? '✅ العميل لازم يتحقق قبل الطلب' : '⚠️ أي حد يقدر يطلب بدون تحقق'}
                value={otpEnabled}
                onToggle={handleOtpToggle}
                disabled={saving}
              />

              {!otpEnabled && (
                <div style={{
                  margin: '8px 0 12px',
                  padding: '10px 14px', borderRadius: 12,
                  background: 'var(--accent-yellow-light)',
                  color: 'var(--accent-yellow)', fontSize: 12, fontWeight: 600,
                }}>
                  ⚠️ تعطيل OTP يعني أي حد يقدر يعمل طلبات وهمية.
                </div>
              )}

              {/* ── رسائل واتساب ── */}
              <div style={{ paddingTop: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 12, paddingTop: 8, borderTop: '1px solid var(--border-color)' }}>
                  📩 رسائل واتساب للعميل
                </div>

                {/* رسالة استلام الطلب */}
                <div style={{ background: 'var(--bg-input)', borderRadius: 14, padding: 12, marginBottom: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, color: 'var(--accent-green)' }}>
                    ✅ رسالة استلام الطلب
                  </div>
                  <TextareaField
                    label="ملاحظة فوق الفاتورة"
                    value={receiveNoteTop}
                    onChange={setReceiveNoteTop}
                    placeholder="مثال: أهلاً بك! تم استلام طلبك وجاري التحضير 🎉"
                  />
                  <div style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--bg-card)', fontSize: 11, color: 'var(--text-muted)', marginBottom: 10, lineHeight: 1.7 }}>
                    📋 الفاتورة (تتولّد تلقائياً)
                  </div>
                  <TextareaField
                    label="ملاحظة تحت الفاتورة"
                    value={receiveNoteBottom}
                    onChange={setReceiveNoteBottom}
                    placeholder="مثال: شكراً لثقتك بنا! وقت التوصيل ٤٥ دقيقة تقريباً 🚚"
                  />
                </div>

                {/* رسالة تعديل الطلب */}
                <div style={{ background: 'var(--bg-input)', borderRadius: 14, padding: 12, marginBottom: 12 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, color: 'var(--accent-blue)' }}>
                    ✏️ رسالة تعديل الطلب
                  </div>
                  <TextareaField
                    label="ملاحظة فوق فاتورة التعديل"
                    value={editNoteTop}
                    onChange={setEditNoteTop}
                    placeholder="مثال: تم تعديل طلبك، الفاتورة المحدثة:"
                  />
                  <div style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--bg-card)', fontSize: 11, color: 'var(--text-muted)', marginBottom: 10, lineHeight: 1.7 }}>
                    📋 الفاتورة المعدّلة (تتولّد تلقائياً)
                  </div>
                  <TextareaField
                    label="ملاحظة تحت فاتورة التعديل"
                    value={editNoteBottom}
                    onChange={setEditNoteBottom}
                    placeholder="مثال: نعتذر عن أي إزعاج، نحن دائماً في خدمتك 🙏"
                  />
                </div>

                <button
                  onClick={saveNotes}
                  disabled={saving}
                  style={{
                    width: '100%', padding: '11px 0', borderRadius: 12,
                    background: saving ? 'var(--bg-input)' : 'var(--accent-green)',
                    color: saving ? 'var(--text-muted)' : 'white',
                    fontWeight: 700, fontSize: 14,
                  }}
                >
                  {saving ? 'جاري الحفظ...' : 'حفظ الملاحظات ✅'}
                </button>
              </div>
            </>
          )}
        </SectionCard>

        {/* ── التطبيق ── */}
        <SectionCard title="التطبيق">
          <ToggleRow
            label="صوت الإشعارات"
            sublabel="تشغيل صوت لما يجي طلب جديد"
            value={soundEnabled}
            onToggle={() => setSoundEnabled(!soundEnabled)}
          />
          <ToggleRow
            label="الوضع الفاتح"
            sublabel="تغيير ثيم التطبيق"
            value={theme === 'light'}
            onToggle={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          />
        </SectionCard>

        {/* ── النغمات ── */}
        <SectionCard title="نغمات التنبيه">
          <SoundUploadRow
            label="نغمة الطلب الجديد"
            url={orderSoundUrl}
            inputRef={orderSoundRef}
            uploading={uploadingOrderSound}
            onFileChange={(file) => uploadSound(file, 'order-sound', 'orderSoundUrl', setOrderSoundUrl, setUploadingOrderSound)}
          />
          <SoundUploadRow
            label="نغمة انقطاع الإنترنت"
            url={disconnectSoundUrl}
            inputRef={disconnectSoundRef}
            uploading={uploadingDisconnectSound}
            onFileChange={(file) => uploadSound(file, 'disconnect-sound', 'disconnectSoundUrl', setDisconnectSoundUrl, setUploadingDisconnectSound)}
          />
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
              مدة إعادة التنبيه عند انقطاع النت (ثانية)
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="number"
                value={reconnectDelay}
                onChange={e => setReconnectDelay(e.target.value)}
                min={10}
                max={300}
                style={{
                  flex: 1, padding: '10px 14px', borderRadius: 12,
                  background: 'var(--bg-input)', border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)', fontSize: 14, direction: 'ltr',
                }}
              />
              <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>ثانية</span>
            </div>
            <button
              onClick={saveSoundSettings}
              disabled={saving}
              style={{
                width: '100%', padding: '11px 0', borderRadius: 12, marginTop: 10,
                background: saving ? 'var(--bg-input)' : 'var(--accent-blue-light)',
                color: saving ? 'var(--text-muted)' : 'var(--accent-blue)',
                fontWeight: 700, fontSize: 14,
              }}
            >
              حفظ إعدادات النغمات
            </button>
          </div>
        </SectionCard>

        {/* ── تسجيل الخروج ── */}
        <button
          onClick={handleLogout}
          style={{
            width: '100%', padding: '15px 0', borderRadius: 16,
            background: 'var(--accent-red-light)', color: 'var(--accent-red)',
            fontWeight: 800, fontSize: 15,
            border: '1px solid var(--accent-red)',
          }}
        >
          تسجيل الخروج 🚪
        </button>

      </div>
    </div>
  );
}
