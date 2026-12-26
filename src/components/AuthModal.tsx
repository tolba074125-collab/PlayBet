import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, X } from 'lucide-react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { Lang, PublicUser } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onSuccess: (user: PublicUser) => void;
  initialMode?: 'login' | 'register';
}

export function AuthModal({
  open,
  onClose,
  lang,
  onSuccess,
  initialMode = 'login',
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [identifier, setIdentifier] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        });
        setAuthToken(res.token);
        onSuccess(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ identifier, displayName, phone, password }),
        });
        setAuthToken(res.token);
        onSuccess(res.user);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-0 sm:p-4 animate-pb-backdrop">
      <div className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl pb-glass-panel border border-emerald-500/25 shadow-2xl animate-pb-modal-pop overflow-hidden">
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-emerald-500/15 blur-3xl animate-pb-aura" />
        <div className="relative flex items-center justify-between px-5 pt-5 pb-3 border-b border-[#2B3C4D]">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              {mode === 'login'
                ? lang === 'ar' ? 'تسجيل الدخول' : 'Sign in to Playbet'
                : lang === 'ar' ? 'إنشاء حساب لاعب' : 'Create player account'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {mode === 'register'
                ? lang === 'ar' ? 'احصل على رقم لاعب وأودع عبر فودافون كاش' : 'Receive a unique Player ID and deposit via Vodafone Cash'
                : lang === 'ar' ? 'ادخل بالبريد الإلكتروني أو رقم الهاتف' : 'Use your email address or phone number'}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-[#16222D] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0F1923]">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(''); }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'login' ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lang === 'ar' ? 'دخول' : 'Sign In'}
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(''); }}
              className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'register' ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {lang === 'ar' ? 'تسجيل' : 'Register'}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          {error && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-3.5 py-2.5 text-xs font-medium text-red-300">
              {error}
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'ar' ? 'الاسم المعروض' : 'Display name'}
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Karim Hassan"
                className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {lang === 'ar' ? 'البريد الإلكتروني أو رقم الهاتف' : 'Email or phone number'}
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="player@example.com or 01012345678"
              className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                {lang === 'ar' ? 'رقم فودافون كاش (اختياري)' : 'Vodafone Cash number (optional)'}
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="010XXXXXXXX"
                className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 text-sm font-mono-num text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              {lang === 'ar' ? 'كلمة المرور' : 'Password'}
            </label>
            <div className="relative">
              <input
                type={showPw ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 6 characters"
                className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 pe-11 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label="Toggle password visibility"
                className="absolute inset-y-0 end-0 px-3 flex items-center text-slate-400 hover:text-white cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] pb-plus-aura transition-all active:scale-[0.98] disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            {loading
              ? lang === 'ar' ? 'جاري المعالجة...' : 'Please wait...'
              : mode === 'login'
              ? lang === 'ar' ? 'دخول' : 'Sign In'
              : lang === 'ar' ? 'إنشاء حساب' : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}
