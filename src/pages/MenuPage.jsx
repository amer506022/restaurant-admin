import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import {
  collection, onSnapshot, addDoc, updateDoc, deleteDoc,
  doc, query, orderBy, serverTimestamp,
} from 'firebase/firestore';
import { db, storage } from '../services/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

const RESTAURANT_ID = process.env.REACT_APP_RESTAURANT_ID || 'default';

const newProduct = (categoryId) => ({
  name: '',
  nameAr: '',
  description: '',
  descriptionAr: '',
  price: '',
  categoryId: categoryId || '',
  available: true,
  inStock: true,
  imageUrl: '',
  order: 0,
  priceType: 'piece',       // piece | weight_gram | weight_kg | size
  weightMin: 100,
  weightStep: 100,
  weightMax: 2000,
  sizes: [
    { label: 'صغير', labelEn: 'Small',  price: '' },
    { label: 'وسط',  labelEn: 'Medium', price: '' },
    { label: 'كبير', labelEn: 'Large',  price: '' },
  ],
  addons: [],
  showQuantity: true,   // ✅ إظهار اختيار الكمية للعميل
  showWeight: false,    // ✅ إظهار اختيار الوزن للعميل
});

const PRICE_TYPES = [
  { value: 'piece',       label: 'قطعة',  icon: '🍔', desc: 'سعر ثابت' },
  { value: 'weight_gram', label: 'جرام',  icon: '⚖️', desc: 'سعر/جرام' },
  { value: 'weight_kg',   label: 'كيلو',  icon: '🥩', desc: 'سعر/كيلو' },
  { value: 'size',        label: 'مقاس',  icon: '📏', desc: 'S/M/L' },
];

// ─── مكونات مساعدة ───────────────────────────────────────────
function Field({ label, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{
        fontSize: 11, fontWeight: 700, color: 'var(--text-muted)',
        display: 'block', marginBottom: 6, letterSpacing: 0.5,
      }}>
        {label}
      </label>
      {children}
    </div>
  );
}

function Input({ value, onChange, placeholder, type = 'text', style = {} }) {
  return (
    <input
      type={type}
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      style={{
        width: '100%', padding: '11px 14px', borderRadius: 12,
        background: 'var(--bg-input)', border: '1px solid var(--border-color)',
        color: 'var(--text-primary)', fontSize: 14, ...style,
      }}
    />
  );
}

function Toggle({ value, onChange, label, sublabel }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '13px 0', borderBottom: '1px solid var(--border-color)',
    }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{label}</div>
        {sublabel && <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 2 }}>{sublabel}</div>}
      </div>
      <button
        onClick={() => onChange(!value)}
        style={{
          width: 48, height: 26, borderRadius: 100, flexShrink: 0,
          background: value ? 'var(--accent-green)' : 'var(--bg-input)',
          border: '1px solid var(--border-color)',
          position: 'relative', transition: 'background 0.2s',
        }}
      >
        <span style={{
          position: 'absolute', top: 3,
          right: value ? 3 : 'auto', left: value ? 'auto' : 3,
          width: 18, height: 18, borderRadius: '50%',
          background: 'white', transition: 'all 0.2s',
          boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
        }} />
      </button>
    </div>
  );
}

// ─── IMAGE UPLOAD FIELD ──────────────────────────────────────
function ImageUploadField({ value, onChange, productId }) {
  const [uploading, setUploading] = useState(false);
  const fileRef = React.useRef();

  const handleUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const storageRef = ref(storage, `restaurants/${RESTAURANT_ID}/products/${productId}-${Date.now()}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      onChange(url);
    } catch {
      // fallback: show error via toast if available
    }
    setUploading(false);
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <input
          value={value}
          onChange={e => onChange(e.target.value)}
          placeholder="https://... (أو ارفع من الجهاز)"
          dir="ltr"
          style={{
            flex: 1, padding: '11px 14px', borderRadius: 12,
            background: 'var(--bg-input)', border: '1px solid var(--border-color)',
            color: 'var(--text-primary)', fontSize: 13,
          }}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          style={{
            padding: '0 14px', borderRadius: 12, flexShrink: 0,
            background: uploading ? 'var(--bg-input)' : 'var(--accent-blue-light)',
            color: uploading ? 'var(--text-muted)' : 'var(--accent-blue)',
            fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap',
          }}
        >
          {uploading ? '...' : '📱 رفع'}
        </button>
        <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }}
          onChange={e => e.target.files[0] && handleUpload(e.target.files[0])} />
      </div>
      {value && (
        <img src={value} alt="" onError={e => e.target.style.display = 'none'}
          style={{ width: '100%', height: 130, objectFit: 'cover', borderRadius: 12 }} />
      )}
    </div>
  );
}

// ─── MODAL: تعديل / إضافة منتج ──────────────────────────────
function ProductModal({ product, categories, onClose, onSave }) {
  const [form, setForm] = useState(product);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState('basic');
  const [addonInput, setAddonInput] = useState({ name: '', nameEn: '', price: '' });

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const setSize = (i, k, v) => {
    const s = [...form.sizes];
    s[i] = { ...s[i], [k]: v };
    setForm(f => ({ ...f, sizes: s }));
  };
  const addAddon = () => {
    if (!addonInput.name) return;
    setForm(f => ({ ...f, addons: [...(f.addons || []), { ...addonInput, id: Date.now().toString() }] }));
    setAddonInput({ name: '', nameEn: '', price: '' });
  };
  const removeAddon = (id) => setForm(f => ({ ...f, addons: f.addons.filter(a => a.id !== id) }));

  const handleSave = async () => {
    if (!form.nameAr) { toast.error('أدخل اسم المنتج بالعربي'); return; }
    if (!form.categoryId) { toast.error('اختار الكاتيجوري'); return; }
    setSaving(true);
    await onSave(form);
    setSaving(false);
    onClose();
  };

  const TABS = [
    { id: 'basic',   icon: '📝', label: 'الأساسي' },
    { id: 'pricing', icon: '💰', label: 'السعر' },
    { id: 'display', icon: '👁️', label: 'العرض' },
    { id: 'addons',  icon: '➕', label: 'إضافات' },
  ];

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.75)', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}
      onClick={e => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
        style={{ background: 'var(--bg-secondary)', borderRadius: '24px 24px 0 0', maxHeight: '93vh', display: 'flex', flexDirection: 'column' }}
      >
        {/* Handle */}
        <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0 4px' }}>
          <div style={{ width: 40, height: 4, borderRadius: 2, background: 'var(--border-color)' }} />
        </div>

        {/* Header */}
        <div style={{ padding: '6px 20px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: 18, fontWeight: 900 }}>
            {product.id ? '✏️ تعديل المنتج' : '✨ منتج جديد'}
          </h2>
          <button onClick={onClose} style={{ background: 'var(--bg-input)', borderRadius: '50%', width: 32, height: 32, color: 'var(--text-muted)', fontSize: 18, fontWeight: 700 }}>×</button>
        </div>

        {/* Tab Bar */}
        <div style={{ display: 'flex', padding: '0 16px 8px', gap: 6 }}>
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                flex: 1, padding: '8px 4px', borderRadius: 12,
                background: tab === t.id ? 'var(--accent-green)' : 'var(--bg-input)',
                color: tab === t.id ? 'white' : 'var(--text-muted)',
                fontSize: 10, fontWeight: 700,
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
              }}
            >
              <span style={{ fontSize: 17 }}>{t.icon}</span>
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '4px 20px 8px' }}>

          {/* ══ TAB: الأساسي ══ */}
          {tab === 'basic' && (
            <>
              <Field label="الاسم بالعربي *">
                <Input value={form.nameAr} onChange={v => set('nameAr', v)} placeholder="مثال: برجر واغيو" />
              </Field>
              <Field label="الاسم بالإنجليزي">
                <Input value={form.name} onChange={v => set('name', v)} placeholder="Wagyu Burger" style={{ direction: 'ltr' }} />
              </Field>
              <Field label="الوصف بالعربي">
                <textarea value={form.descriptionAr} onChange={e => set('descriptionAr', e.target.value)}
                  placeholder="وصف المنتج..." rows={2}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: 12, background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: 'var(--text-primary)', fontSize: 14, resize: 'none' }} />
              </Field>
              <Field label="صورة المنتج">
                <ImageUploadField
                  value={form.imageUrl}
                  onChange={v => set('imageUrl', v)}
                  productId={form.id || 'new-' + Date.now()}
                />
              
              </Field>
              <Field label="الكاتيجوري *">
                <select value={form.categoryId} onChange={e => set('categoryId', e.target.value)}
                  style={{ width: '100%', padding: '11px 14px', borderRadius: 12, background: 'var(--bg-input)', border: '1px solid var(--border-color)', color: form.categoryId ? 'var(--text-primary)' : 'var(--text-muted)', fontSize: 14 }}>
                  <option value="">— اختار —</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.nameAr || c.name}</option>)}
                </select>
              </Field>
              <div style={{ background: 'var(--bg-card)', borderRadius: 16, padding: '0 16px', border: '1px solid var(--border-color)', marginBottom: 4 }}>
                <Toggle label="متاح للطلب" sublabel="يظهر في المنيو" value={form.available} onChange={v => set('available', v)} />
                <Toggle label="متوفر في المخزن" sublabel="لو مش موجود يظهر نفد الكمية" value={form.inStock} onChange={v => set('inStock', v)} />
              </div>
            </>
          )}

          {/* ══ TAB: السعر ══ */}
          {tab === 'pricing' && (
            <>
              <Field label="نوع التسعير">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {PRICE_TYPES.map(pt => (
                    <button key={pt.value} onClick={() => set('priceType', pt.value)}
                      style={{
                        padding: '12px 8px', borderRadius: 14, textAlign: 'center',
                        background: form.priceType === pt.value ? 'var(--accent-green-light)' : 'var(--bg-input)',
                        border: `2px solid ${form.priceType === pt.value ? 'var(--accent-green)' : 'transparent'}`,
                        color: form.priceType === pt.value ? 'var(--accent-green)' : 'var(--text-secondary)',
                      }}>
                      <div style={{ fontSize: 24 }}>{pt.icon}</div>
                      <div style={{ fontWeight: 800, fontSize: 13, marginTop: 4 }}>{pt.label}</div>
                      <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>{pt.desc}</div>
                    </button>
                  ))}
                </div>
              </Field>

              {form.priceType === 'piece' && (
                <Field label="السعر (ج.م)">
                  <Input type="number" value={form.price} onChange={v => set('price', v)} placeholder="0.00" style={{ direction: 'ltr' }} />
                </Field>
              )}

              {form.priceType === 'weight_gram' && (
                <>
                  <Field label="السعر لكل (جم) — ج.م">
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <Input type="number" value={form.price} onChange={v => set('price', v)} placeholder="0.00" style={{ direction: 'ltr' }} />
                      <span style={{ color: 'var(--text-muted)', fontSize: 12, whiteSpace: 'nowrap' }}>ج.م / كل</span>
                      <Input type="number" value={form.weightStep} onChange={v => set('weightStep', Number(v))} placeholder="250" style={{ direction: 'ltr', width: 70 }} />
                      <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>جم</span>
                    </div>
                    <div style={{ marginTop: 6, padding: '8px 12px', background: 'var(--accent-green-light)', borderRadius: 10, fontSize: 12, color: 'var(--accent-green)' }}>
                      مثال: {form.price || 0} ج.م لكل {form.weightStep || 250}جم
                    </div>
                  </Field>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <Field label="أقل وزن (جم)">
                      <Input type="number" value={form.weightMin} onChange={v => set('weightMin', Number(v))} placeholder="100" style={{ direction: 'ltr' }} />
                    </Field>
                    <Field label="أعلى وزن (جم)">
                      <Input type="number" value={form.weightMax} onChange={v => set('weightMax', Number(v))} placeholder="2000" style={{ direction: 'ltr' }} />
                    </Field>
                  </div>
                </>
              )}

              {form.priceType === 'weight_kg' && (
                <>
                  <Field label="السعر لكل كيلو (ج.م)">
                    <Input type="number" value={form.price} onChange={v => set('price', v)} placeholder="0.00" style={{ direction: 'ltr' }} />
                  </Field>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <Field label="أقل وزن (جم)">
                      <Input type="number" value={form.weightMin} onChange={v => set('weightMin', Number(v))} placeholder="500" style={{ direction: 'ltr' }} />
                    </Field>
                    <Field label="خطوة الوزن (جم)">
                      <Input type="number" value={form.weightStep} onChange={v => set('weightStep', Number(v))} placeholder="250" style={{ direction: 'ltr' }} />
                    </Field>
                  </div>
                </>
              )}

              {form.priceType === 'size' && (
                <Field label="أسعار المقاسات">
                  {form.sizes.map((s, i) => (
                    <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                      <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--bg-input)', fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)', whiteSpace: 'nowrap', minWidth: 52 }}>
                        {s.label}
                      </div>
                      <Input type="number" value={s.price} onChange={v => setSize(i, 'price', v)} placeholder="0.00" style={{ direction: 'ltr' }} />
                      <span style={{ color: 'var(--text-muted)', fontSize: 13, flexShrink: 0 }}>ج.م</span>
                    </div>
                  ))}
                </Field>
              )}
            </>
          )}

          {/* ══ TAB: العرض — ما يظهر للعميل ══ */}
          {tab === 'display' && (
            <>
              <div style={{ background: 'var(--accent-blue-light)', borderRadius: 14, padding: '12px 14px', marginBottom: 16, fontSize: 13, color: 'var(--accent-blue)', lineHeight: 1.7 }}>
                💡 اختار إيه اللي يظهر للعميل على صفحة المنتج
              </div>

              <div style={{ background: 'var(--bg-card)', borderRadius: 16, padding: '0 16px', border: '1px solid var(--border-color)', marginBottom: 16 }}>
                <Toggle
                  label="إظهار اختيار الكمية (عدد)"
                  sublabel="العميل يقدر يزيد/ينقص عدد القطع"
                  value={form.showQuantity}
                  onChange={v => set('showQuantity', v)}
                />
                <Toggle
                  label="إظهار اختيار الوزن"
                  sublabel="العميل يقدر يختار الوزن بالجرام"
                  value={form.showWeight}
                  onChange={v => set('showWeight', v)}
                />
              </div>

              {/* Preview */}
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8, letterSpacing: 0.5 }}>
                معاينة ما سيراه العميل
              </div>
              <div style={{ background: 'var(--bg-card)', borderRadius: 16, padding: 16, border: '1px solid var(--border-color)' }}>
                <div style={{ fontWeight: 800, fontSize: 15, marginBottom: 14 }}>{form.nameAr || 'اسم المنتج'}</div>

                {form.showQuantity && (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, fontWeight: 600 }}>الكمية</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                      <button style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--bg-input)', color: 'var(--text-primary)', fontWeight: 900, fontSize: 18 }}>−</button>
                      <span style={{ fontWeight: 900, fontSize: 18 }}>1</span>
                      <button style={{ width: 34, height: 34, borderRadius: 10, background: 'var(--accent-green)', color: 'white', fontWeight: 900, fontSize: 18 }}>+</button>
                    </div>
                  </div>
                )}

                {form.showWeight && (form.priceType === 'weight_gram' || form.priceType === 'weight_kg') && (
                  <div style={{ marginBottom: 14 }}>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, fontWeight: 600 }}>الوزن</div>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {[0, 1, 2].map(i => {
                        const w = (form.weightMin || 100) + (form.weightStep || 100) * i;
                        return (
                          <div key={i} style={{
                            padding: '7px 14px', borderRadius: 10, fontSize: 13, fontWeight: 700,
                            background: i === 0 ? 'var(--accent-green)' : 'var(--bg-input)',
                            color: i === 0 ? 'white' : 'var(--text-secondary)',
                          }}>{w}جم</div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!form.showQuantity && !form.showWeight && (
                  <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>سيضاف المنتج مباشرة بدون خيارات</div>
                )}

                {form.showQuantity && form.showWeight && (
                  <div style={{ marginTop: 4, padding: '8px 12px', borderRadius: 10, background: 'var(--accent-yellow-light)', color: 'var(--accent-yellow)', fontSize: 12 }}>
                    ⚠️ الاثنين معاً: السعر = الوزن المختار × الكمية
                  </div>
                )}
              </div>
            </>
          )}

          {/* ══ TAB: الإضافات ══ */}
          {tab === 'addons' && (
            <>
              <div style={{ background: 'var(--bg-card)', borderRadius: 16, padding: 14, marginBottom: 14, border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 12 }}>إضافة addon جديد</div>
                <Field label="الاسم بالعربي">
                  <Input value={addonInput.name} onChange={v => setAddonInput(a => ({ ...a, name: v }))} placeholder="مثال: جبن إضافي" />
                </Field>
                <Field label="الاسم بالإنجليزي">
                  <Input value={addonInput.nameEn} onChange={v => setAddonInput(a => ({ ...a, nameEn: v }))} placeholder="Extra Cheese" style={{ direction: 'ltr' }} />
                </Field>
                <Field label="السعر الإضافي (ج.م) — صفر = مجاني">
                  <Input type="number" value={addonInput.price} onChange={v => setAddonInput(a => ({ ...a, price: v }))} placeholder="0" style={{ direction: 'ltr' }} />
                </Field>
                <button onClick={addAddon}
                  style={{ width: '100%', padding: '11px 0', borderRadius: 12, background: 'var(--accent-green)', color: 'white', fontWeight: 700, fontSize: 14 }}>
                  + إضافة
                </button>
              </div>

              {(form.addons || []).length === 0
                ? <div style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)', fontSize: 13 }}>لا توجد إضافات بعد</div>
                : (form.addons || []).map(a => (
                  <div key={a.id} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '12px 14px', background: 'var(--bg-card)', borderRadius: 12,
                    marginBottom: 8, border: '1px solid var(--border-color)',
                  }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{a.name}</div>
                      {a.nameEn && <div style={{ color: 'var(--text-muted)', fontSize: 12, direction: 'ltr' }}>{a.nameEn}</div>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ color: 'var(--accent-green)', fontWeight: 700, fontSize: 13 }}>
                        {Number(a.price) > 0 ? `+${a.price} ج.م` : 'مجاني'}
                      </span>
                      <button onClick={() => removeAddon(a.id)}
                        style={{ background: 'var(--accent-red-light)', color: 'var(--accent-red)', borderRadius: 8, padding: '4px 10px', fontSize: 14, fontWeight: 700 }}>
                        ×
                      </button>
                    </div>
                  </div>
                ))}
            </>
          )}
        </div>

        {/* Save */}
        <div style={{ padding: '12px 20px 28px', borderTop: '1px solid var(--border-color)' }}>
          <button onClick={handleSave} disabled={saving}
            style={{
              width: '100%', padding: '15px 0', borderRadius: 16,
              background: saving ? 'var(--bg-input)' : 'var(--accent-green)',
              color: saving ? 'var(--text-muted)' : 'white',
              fontWeight: 800, fontSize: 16,
            }}>
            {saving ? 'جاري الحفظ...' : (product.id ? 'حفظ التعديلات ✅' : 'إضافة المنتج ✨')}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ─── CATEGORY MODAL ──────────────────────────────────────────
function CategoryModal({ category, onClose, onSave }) {
  const [nameAr, setNameAr] = useState(category?.nameAr || '');
  const [name, setName]     = useState(category?.name || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!nameAr) { toast.error('أدخل اسم الكاتيجوري'); return; }
    setSaving(true);
    await onSave({ nameAr, name: name || nameAr, order: category?.order ?? 99 });
    setSaving(false);
    onClose();
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'flex-end' }}
      onClick={e => e.target === e.currentTarget && onClose()}>
      <motion.div
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 280 }}
        style={{ width: '100%', background: 'var(--bg-secondary)', borderRadius: '24px 24px 0 0', padding: '20px 20px 36px' }}
      >
        <h2 style={{ fontSize: 17, fontWeight: 900, marginBottom: 20 }}>
          {category?.id ? '✏️ تعديل الكاتيجوري' : '📂 كاتيجوري جديدة'}
        </h2>
        <Field label="الاسم بالعربي *">
          <Input value={nameAr} onChange={setNameAr} placeholder="مثال: برجر" />
        </Field>
        <Field label="الاسم بالإنجليزي">
          <Input value={name} onChange={setName} placeholder="Burgers" style={{ direction: 'ltr' }} />
        </Field>
        <button onClick={handleSave} disabled={saving}
          style={{ width: '100%', padding: '14px 0', borderRadius: 14, marginTop: 8, background: saving ? 'var(--bg-input)' : 'var(--accent-green)', color: saving ? 'var(--text-muted)' : 'white', fontWeight: 800, fontSize: 15 }}>
          {saving ? 'جاري الحفظ...' : 'حفظ ✅'}
        </button>
      </motion.div>
    </div>
  );
}

// ─── PRODUCT CARD ────────────────────────────────────────────
function ProductCard({ product, onEdit, onToggleStock, onDelete }) {
  const priceLabel = () => {
    if (product.priceType === 'weight_gram') return `${product.price} ج.م / ${product.weightStep}جم`;
    if (product.priceType === 'weight_kg')   return `${product.price} ج.م / كيلو`;
    if (product.priceType === 'size') {
      const prices = (product.sizes || []).map(s => Number(s.price)).filter(Boolean);
      return prices.length ? `من ${Math.min(...prices)} ج.م` : 'متعدد الأسعار';
    }
    return `${product.price} ج.م`;
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      style={{
        background: 'var(--bg-card)', borderRadius: 16, marginBottom: 10,
        border: `1px solid ${(!product.available || !product.inStock) ? 'var(--accent-red)' : 'var(--border-color)'}`,
        opacity: product.available ? 1 : 0.55, overflow: 'hidden',
      }}
    >
      <div style={{ display: 'flex', gap: 10, padding: '12px 12px 12px 14px', alignItems: 'flex-start' }}>
        {/* Image */}
        <div style={{
          width: 62, height: 62, borderRadius: 12, flexShrink: 0,
          background: 'var(--bg-input)', overflow: 'hidden',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          {product.imageUrl
            ? <img src={product.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} onError={e => { e.target.style.display = 'none'; }} />
            : <span style={{ fontSize: 26 }}>🍽️</span>}
        </div>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 14, marginBottom: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {product.nameAr || product.name}
          </div>
          <div style={{ color: 'var(--accent-green)', fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
            {priceLabel()}
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {!product.inStock && (
              <span style={{ background: 'var(--accent-red-light)', color: 'var(--accent-red)', fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20 }}>نفد</span>
            )}
            {!product.available && (
              <span style={{ background: 'var(--bg-input)', color: 'var(--text-muted)', fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20 }}>مخفي</span>
            )}
            {product.showQuantity && (
              <span style={{ background: 'var(--accent-blue-light)', color: 'var(--accent-blue)', fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20 }}>🔢 كمية</span>
            )}
            {product.showWeight && (
              <span style={{ background: 'var(--accent-blue-light)', color: 'var(--accent-blue)', fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 20 }}>⚖️ وزن</span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flexShrink: 0 }}>
          <button onClick={() => onEdit(product)}
            style={{ padding: '7px 11px', borderRadius: 10, background: 'var(--accent-blue-light)', color: 'var(--accent-blue)', fontSize: 13, fontWeight: 700 }}>
            ✏️
          </button>
          <button onClick={() => onToggleStock(product)}
            style={{ padding: '7px 11px', borderRadius: 10, background: product.inStock ? 'var(--accent-yellow-light)' : 'var(--accent-green-light)', color: product.inStock ? 'var(--accent-yellow)' : 'var(--accent-green)', fontSize: 13, fontWeight: 700 }}>
            {product.inStock ? '📦' : '✅'}
          </button>
          <button onClick={() => onDelete(product)}
            style={{ padding: '7px 11px', borderRadius: 10, background: 'var(--accent-red-light)', color: 'var(--accent-red)', fontSize: 13, fontWeight: 700 }}>
            🗑️
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// ─── MAIN PAGE ───────────────────────────────────────────────
export default function MenuPage() {
  const [categories, setCategories] = useState([]);
  const [products,   setProducts]   = useState([]);
  const [activeCatId, setActiveCatId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [searchQ,  setSearchQ]  = useState('');

  const [editingProduct,  setEditingProduct]  = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [showCatModal,    setShowCatModal]    = useState(false);
  const [deleteConfirm,   setDeleteConfirm]   = useState(null);

  // ── Subscriptions ────────────────────────────────────────
  useEffect(() => {
    const qCats = query(
      collection(db, 'restaurants', RESTAURANT_ID, 'categories'),
      orderBy('order', 'asc')
    );
    const unCats = onSnapshot(qCats, snap => {
      const cats = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setCategories(cats);
      if (cats.length > 0 && !activeCatId) setActiveCatId(cats[0].id);
      setLoading(false);
    });

    const qProds = query(
      collection(db, 'restaurants', RESTAURANT_ID, 'products'),
      orderBy('order', 'asc')
    );
    const unProds = onSnapshot(qProds, snap => {
      setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    return () => { unCats(); unProds(); };
  }, []);

  // ── Filtered products ────────────────────────────────────
  const filtered = products.filter(p => {
    const matchCat    = !activeCatId || p.categoryId === activeCatId;
    const q           = searchQ.trim().toLowerCase();
    const matchSearch = !q
      || (p.nameAr || '').toLowerCase().includes(q)
      || (p.name   || '').toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  // ── Save product ─────────────────────────────────────────
  const handleSaveProduct = async (form) => {
    const data = {
      name:          form.name          || '',
      nameAr:        form.nameAr        || '',
      description:   form.description   || '',
      descriptionAr: form.descriptionAr || '',
      price:         Number(form.price) || 0,
      categoryId:    form.categoryId,
      available:     form.available     !== false,
      inStock:       form.inStock       !== false,
      imageUrl:      form.imageUrl      || '',
      image:         form.imageUrl      || '',  // PWA reads 'image'
      order:         form.order         || 0,
      priceType:     form.priceType,
      weightMin:     Number(form.weightMin)  || 100,
      weightStep:    Number(form.weightStep) || 100,
      weightMax:     Number(form.weightMax)  || 2000,
      sizes:         form.sizes  || [],
      addons:        form.addons || [],
      showQuantity:  form.showQuantity !== false,
      showWeight:    !!form.showWeight,
      updatedAt:     serverTimestamp(),
    };

    if (form.id) {
      await updateDoc(doc(db, 'restaurants', RESTAURANT_ID, 'products', form.id), data);
      toast.success('تم تحديث المنتج ✅');
    } else {
      await addDoc(
        collection(db, 'restaurants', RESTAURANT_ID, 'products'),
        { ...data, createdAt: serverTimestamp() }
      );
      toast.success('تم إضافة المنتج ✨');
    }
  };

  // ── Toggle stock ─────────────────────────────────────────
  const handleToggleStock = async (p) => {
    await updateDoc(doc(db, 'restaurants', RESTAURANT_ID, 'products', p.id), {
      inStock: !p.inStock, updatedAt: serverTimestamp(),
    });
    toast(p.inStock ? 'تم تحديد نفد الكمية 📦' : 'تم تحديد متوفر ✅');
  };

  // ── Delete product ───────────────────────────────────────
  const handleDeleteProduct = async (p) => {
    await deleteDoc(doc(db, 'restaurants', RESTAURANT_ID, 'products', p.id));
    toast('تم حذف المنتج 🗑️');
    setDeleteConfirm(null);
  };

  // ── Save category ────────────────────────────────────────
  const handleSaveCategory = async (data) => {
    if (editingCategory?.id) {
      await updateDoc(
        doc(db, 'restaurants', RESTAURANT_ID, 'categories', editingCategory.id),
        { ...data, updatedAt: serverTimestamp() }
      );
      toast.success('تم تحديث الكاتيجوري');
    } else {
      const ref = await addDoc(
        collection(db, 'restaurants', RESTAURANT_ID, 'categories'),
        { ...data, createdAt: serverTimestamp() }
      );
      setActiveCatId(ref.id);
      toast.success('تم إضافة الكاتيجوري 📂');
    }
  };

  const openNewProduct  = () => setEditingProduct(newProduct(activeCatId));
  const openEditProduct = (p) => setEditingProduct({ ...newProduct(p.categoryId), ...p });
  const catCount        = (id) => products.filter(p => p.categoryId === id).length;

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <div style={{ fontSize: 40 }}>⏳</div>
      </div>
    );
  }

  return (
    <div style={{ paddingBottom: 90, minHeight: '100vh' }}>

      {/* ── Header ── */}
      <div style={{
        padding: '52px 16px 12px',
        background: 'var(--bg-secondary)',
        borderBottom: '1px solid var(--border-color)',
        position: 'sticky', top: 0, zIndex: 50,
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h1 style={{ fontSize: 20, fontWeight: 900 }}>إدارة المنيو 📋</h1>
          <button
            onClick={openNewProduct}
            style={{
              padding: '9px 16px', borderRadius: 12,
              background: 'var(--accent-green)', color: 'white',
              fontWeight: 800, fontSize: 13,
              display: 'flex', alignItems: 'center', gap: 5,
            }}
          >
            <span style={{ fontSize: 18, lineHeight: 1 }}>+</span> منتج
          </button>
        </div>

        {/* Search */}
        <div style={{ position: 'relative', marginBottom: 10 }}>
          <input
            value={searchQ}
            onChange={e => setSearchQ(e.target.value)}
            placeholder="ابحث في المنيو..."
            style={{
              width: '100%', padding: '10px 14px 10px 38px', borderRadius: 12,
              background: 'var(--bg-input)', border: '1px solid var(--border-color)',
              color: 'var(--text-primary)', fontSize: 14,
            }}
          />
          <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', fontSize: 15 }}>🔍</span>
        </div>

        {/* Category tabs */}
        <div style={{ display: 'flex', gap: 7, overflowX: 'auto', paddingBottom: 2, scrollbarWidth: 'none' }}>
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setActiveCatId(cat.id)}
              style={{
                flexShrink: 0, padding: '7px 13px', borderRadius: 100,
                background: activeCatId === cat.id ? 'var(--accent-green)' : 'var(--bg-input)',
                color: activeCatId === cat.id ? 'white' : 'var(--text-secondary)',
                border: `1px solid ${activeCatId === cat.id ? 'transparent' : 'var(--border-color)'}`,
                fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap',
              }}
            >
              {cat.nameAr || cat.name}
              <span style={{ marginRight: 5, opacity: 0.65, fontSize: 11 }}>({catCount(cat.id)})</span>
            </button>
          ))}
          <button
            onClick={() => { setEditingCategory(null); setShowCatModal(true); }}
            style={{
              flexShrink: 0, padding: '7px 13px', borderRadius: 100,
              background: 'none', color: 'var(--text-muted)',
              border: '1px dashed var(--border-color)',
              fontSize: 13, whiteSpace: 'nowrap',
            }}
          >+ كاتيجوري</button>
        </div>
      </div>

      {/* ── Products List ── */}
      <div style={{ padding: '12px 16px' }}>
        {activeCatId && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{filtered.length} منتج</span>
            <button
              onClick={() => { setEditingCategory(categories.find(c => c.id === activeCatId) || null); setShowCatModal(true); }}
              style={{ fontSize: 12, color: 'var(--accent-blue)', fontWeight: 600, background: 'none' }}
            >تعديل الكاتيجوري ✏️</button>
          </div>
        )}

        {filtered.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0' }}>
            <div style={{ fontSize: 52, marginBottom: 12 }}>🍽️</div>
            <p style={{ color: 'var(--text-secondary)', fontWeight: 600, fontSize: 15, marginBottom: 16 }}>
              {searchQ ? 'لا توجد نتائج للبحث' : 'لا توجد منتجات هنا بعد'}
            </p>
            {!searchQ && (
              <button onClick={openNewProduct}
                style={{ padding: '11px 24px', borderRadius: 14, background: 'var(--accent-green)', color: 'white', fontWeight: 700, fontSize: 14 }}>
                + أضف أول منتج
              </button>
            )}
          </div>
        ) : (
          <AnimatePresence>
            {filtered.map(p => (
              <ProductCard
                key={p.id}
                product={p}
                onEdit={openEditProduct}
                onToggleStock={handleToggleStock}
                onDelete={p => setDeleteConfirm(p)}
              />
            ))}
          </AnimatePresence>
        )}
      </div>

      {/* ── Delete Confirm Dialog ── */}
      <AnimatePresence>
        {deleteConfirm && (
          <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.85, opacity: 0 }}
              style={{ background: 'var(--bg-card)', borderRadius: 24, padding: 26, width: '100%', maxWidth: 320, textAlign: 'center', border: '1px solid var(--border-color)' }}
            >
              <div style={{ fontSize: 44, marginBottom: 10 }}>🗑️</div>
              <div style={{ fontWeight: 900, fontSize: 17, marginBottom: 6 }}>حذف المنتج؟</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 13, marginBottom: 22 }}>
                "{deleteConfirm.nameAr || deleteConfirm.name}"<br />مش هيرجع تاني
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <button onClick={() => setDeleteConfirm(null)}
                  style={{ flex: 1, padding: '12px 0', borderRadius: 14, background: 'var(--bg-input)', color: 'var(--text-secondary)', fontWeight: 700 }}>
                  إلغاء
                </button>
                <button onClick={() => handleDeleteProduct(deleteConfirm)}
                  style={{ flex: 1, padding: '12px 0', borderRadius: 14, background: 'var(--accent-red)', color: 'white', fontWeight: 700 }}>
                  احذف
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Modals ── */}
      <AnimatePresence>
        {editingProduct && (
          <ProductModal
            product={editingProduct}
            categories={categories}
            onClose={() => setEditingProduct(null)}
            onSave={handleSaveProduct}
          />
        )}
        {showCatModal && (
          <CategoryModal
            category={editingCategory}
            onClose={() => { setShowCatModal(false); setEditingCategory(null); }}
            onSave={handleSaveCategory}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
