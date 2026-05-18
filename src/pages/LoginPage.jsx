import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../services/firebase';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const [showPass, setShowPass] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) { toast.error('أدخل الإيميل والباسورد'); return; }
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      toast.success('مرحباً 👋');
    } catch (err) {
      const msgs = {
        'auth/user-not-found':  'الإيميل غير موجود',
        'auth/wrong-password':  'باسورد غلط',
        'auth/invalid-email':   'إيميل غير صحيح',
        'auth/too-many-requests': 'محاولات كتير، انتظر قليلاً',
      };
      toast.error(msgs[err.code] || 'حدث خطأ، حاول مرة أخرى');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      background: 'var(--bg-primary)', padding: 24,
    }}>
      {/* Logo */}
      <div style={{ marginBottom: 32, textAlign: 'center' }}>
        <div style={{ fontSize: 56, marginBottom: 12 }}>🍽️</div>
        <h1 style={{ fontSize: 22, fontWeight: 900, color: 'var(--text-primary)' }}>
          لوحة تحكم المطعم
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 6 }}>
          سجّل دخولك للمتابعة
        </p>
      </div>

      {/* Card */}
      <form
        onSubmit={handleLogin}
        style={{
          width: '100%', maxWidth: 380,
          background: 'var(--bg-card)', borderRadius: 24,
          padding: 28, border: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-lg)',
        }}
      >
        {/* Email */}
        <div style={{ marginBottom: 16 }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>
            البريد الإلكتروني
          </label>
          <input
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="admin@example.com"
            autoComplete="email"
            style={{
              width: '100%', padding: '14px 16px', borderRadius: 14,
              background: 'var(--bg-input)', border: '1px solid var(--border-color)',
              color: 'var(--text-primary)', fontSize: 15, direction: 'ltr',
            }}
          />
        </div>

        {/* Password */}
        <div style={{ marginBottom: 24 }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>
            كلمة المرور
          </label>
          <div style={{ position: 'relative' }}>
            <input
              type={showPass ? 'text' : 'password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              style={{
                width: '100%', padding: '14px 48px 14px 16px', borderRadius: 14,
                background: 'var(--bg-input)', border: '1px solid var(--border-color)',
                color: 'var(--text-primary)', fontSize: 15, direction: 'ltr',
              }}
            />
            <button
              type="button"
              onClick={() => setShowPass(!showPass)}
              style={{
                position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
                background: 'none', color: 'var(--text-muted)', fontSize: 18,
              }}
            >
              {showPass ? '🙈' : '👁️'}
            </button>
          </div>
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={loading}
          style={{
            width: '100%', padding: '15px 0', borderRadius: 14,
            background: loading ? 'var(--bg-input)' : 'var(--accent-green)',
            color: loading ? 'var(--text-muted)' : 'white',
            fontWeight: 800, fontSize: 16, transition: 'all 0.2s',
          }}
        >
          {loading ? 'جاري الدخول...' : 'دخول 🔑'}
        </button>
      </form>
    </div>
  );
}
