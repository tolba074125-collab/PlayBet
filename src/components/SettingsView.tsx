import { useEffect, useState, type FormEvent } from 'react';
import { Film, Globe, History, Lock, LogOut, Plus, ShieldCheck, User } from 'lucide-react';
import { apiRequest, formatEgp } from '../lib/api';
import { t } from '../lib/i18n';
import type { AppConfig, Lang, PublicUser, TransactionRecord } from '../types';
import { OwnerPanel } from './OwnerPanel';
import { PromoVideoStudio } from './PromoVideoStudio';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  config: AppConfig;
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  user: PublicUser | null;
  transactions: TransactionRecord[];
  onNeedAuth: () => void;
  onOpenDeposit?: () => void;
  onUserUpdated: (u: PublicUser) => void;
  onConfigUpdated: (cfg: AppConfig) => void;
  onLogout: () => void;
}

export function SettingsView({
  config,
  lang,
  onChangeLang,
  user,
  transactions,
  onNeedAuth,
  onOpenDeposit,
  onUserUpdated,
  onConfigUpdated,
  onLogout,
}: SettingsViewProps) {
  const isOwner = user?.role === 'owner';
  const [tab, setTab] = useState<'profile' | 'password' | 'history' | 'owner'>(isOwner ? 'owner' : 'profile');
  const [showPromoStudio, setShowPromoStudio] = useState(false);

  useEffect(() => {
    if (isOwner) {
      setTab('owner');
    } else if (tab === 'owner') {
      setTab('profile');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner]);

  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setMsg(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ user: PublicUser }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName, phone, language: lang }),
      });
      onUserUpdated(res.user);
      setMsg({ kind: 'ok', text: lang === 'ar' ? 'تم حفظ الملف الشخصي.' : 'Profile updated successfully.' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function savePassword(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setMsg(null);
    setBusy(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setMsg({ kind: 'ok', text: lang === 'ar' ? 'تم تغيير كلمة المرور.' : 'Password changed.' });
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Failed to change password.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5 animate-pb-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            {t(lang, 'settings')}
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            {user ? `${user.displayName} · ${user.playerId} · ${user.role.toUpperCase()}` : 'Account preferences & language'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeLang(lang === 'en' ? 'ar' : 'en')}
            className="h-10 px-3.5 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Globe className="w-4 h-4 text-emerald-400" />
            {lang === 'en' ? 'العربية' : 'English'}
          </button>
          {user && (
            <button
              type="button"
              onClick={onLogout}
              className="h-10 px-3.5 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] hover:border-red-500/40 text-xs font-semibold text-slate-300 hover:text-red-300 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              {t(lang, 'logout')}
            </button>
          )}
        </div>
      </div>

      {!user ? (
        <div className="rounded-2xl pb-glass-panel p-10 text-center space-y-4">
          <User className="w-10 h-10 text-slate-500 mx-auto" />
          <div className="text-sm font-semibold text-white">
            {lang === 'ar' ? 'سجل الدخول لإدارة حسابك وسجل المعاملات' : 'Sign in to manage your profile and transaction history.'}
          </div>
          <button
            type="button"
            onClick={onNeedAuth}
            className="h-11 px-6 rounded-xl font-semibold text-sm text-[#052218] pb-plus-aura cursor-pointer"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            {t(lang, 'signIn')} / {t(lang, 'register')}
          </button>
        </div>
      ) : (
        <>
          {/* Quick Cashier Balance Card (replaces removed Wallet tab) */}
          {onOpenDeposit && (
            <div className="rounded-2xl pb-glass-panel p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 relative overflow-hidden">
              <div className="pointer-events-none absolute -top-12 -end-12 w-40 h-40 rounded-full bg-emerald-500/15 blur-2xl" />
              <div className="relative">
                <div className="text-xs font-medium text-slate-400">
                  {lang === 'ar' ? 'رصيد الحساب المتاح' : 'Available Playbet Balance'}
                </div>
                <div className="font-mono-num text-2xl sm:text-3xl font-extrabold text-white mt-0.5">
                  {formatEgp(user.balanceEgp)}{' '}
                  <span className="text-sm font-semibold text-emerald-400">{t(lang, 'egp')}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenDeposit}
                className="relative h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052218] font-bold text-xs flex items-center gap-2 pb-plus-aura cursor-pointer active:scale-[0.98] transition-all"
              >
                <Plus className="w-4 h-4 stroke-[3]" />
                {lang === 'ar' ? 'إيداع أو سحب' : 'Deposit / Withdraw'}
              </button>
            </div>
          )}

          {/* Settings Tab Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'profile', label: t(lang, 'profile'), icon: User },
                { id: 'password', label: t(lang, 'security'), icon: Lock },
                { id: 'history', label: t(lang, 'history'), icon: History },
                ...(isOwner
                  ? [{ id: 'owner' as const, label: lang === 'ar' ? 'لوحة المالك و AI' : 'AI App Studio & Admin', icon: ShieldCheck }]
                  : []),
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setTab(item.id); setMsg(null); }}
                  className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                    tab === item.id
                      ? 'bg-[#1E2B37] border-emerald-500/50 text-emerald-400'
                      : 'bg-[#16222D] border-[#2B3C4D] text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl pb-glass-panel p-5">
            {msg && (
              <div
                className={`mb-4 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                  msg.kind === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-red-500/15 text-red-300 border border-red-500/30'
                }`}
              >
                {msg.text}
              </div>
            )}

            {tab === 'profile' && (
              <form onSubmit={saveProfile} className="max-w-md space-y-4">
                <div className="grid grid-cols-2 gap-3 text-xs bg-[#0F1923] border border-[#2B3C4D] rounded-xl p-3.5">
                  <div>
                    <div className="text-slate-400">{t(lang, 'playerId')}</div>
                    <div className="font-mono-num font-bold text-white mt-0.5">{user.playerId}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Account Role</div>
                    <div className="font-semibold text-emerald-400 capitalize mt-0.5">{user.role}</div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1.5">Display Name</label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1.5">Vodafone Cash Phone</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-11 px-6 rounded-xl font-semibold text-sm text-[#052218] cursor-pointer"
                  style={{ backgroundColor: 'var(--pb-accent)' }}
                >
                  {busy ? 'Saving...' : lang === 'ar' ? 'حفظ التغييرات' : 'Save Profile'}
                </button>
              </form>
            )}

            {tab === 'password' && (
              <form onSubmit={savePassword} className="max-w-md space-y-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1.5">Current Password</label>
                  <input
                    type="password"
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1.5">New Password (min 6 chars)</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 text-sm text-white focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-11 px-6 rounded-xl font-semibold text-sm text-[#052218] cursor-pointer"
                  style={{ backgroundColor: 'var(--pb-accent)' }}
                >
                  {busy ? 'Updating...' : lang === 'ar' ? 'تحديث كلمة المرور' : 'Update Password'}
                </button>
              </form>
            )}

            {tab === 'history' && (
              <div className="space-y-2.5">
                {transactions.length === 0 ? (
                  <div className="text-center text-xs text-slate-400 py-8">
                    No transactions recorded yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start">
                      <thead>
                        <tr className="text-slate-400 border-b border-[#2B3C4D]">
                          <th className="py-2.5 pe-3 text-start font-medium">Activity</th>
                          <th className="py-2.5 px-3 text-start font-medium">Status</th>
                          <th className="py-2.5 px-3 text-end font-medium">Amount</th>
                          <th className="py-2.5 ps-3 text-end font-medium">Balance</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#2B3C4D]/60">
                        {transactions.map((tx) => (
                          <tr key={tx.id}>
                            <td className="py-3 pe-3">
                              <div className="font-semibold text-white">{tx.title}</div>
                              <div className="text-[11px] text-slate-400">
                                {tx.meta ? `${tx.meta} · ` : ''}
                                {new Date(tx.createdAt).toLocaleString()}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-slate-300">{tx.status}</td>
                            <td
                              className={`py-3 px-3 text-end font-mono-num font-bold ${
                                tx.amountEgp > 0 ? 'text-emerald-400' : tx.amountEgp < 0 ? 'text-slate-200' : 'text-slate-400'
                              }`}
                            >
                              {tx.amountEgp > 0 ? '+' : ''}
                              {formatEgp(tx.amountEgp)}
                            </td>
                            <td className="py-3 ps-3 text-end font-mono-num text-slate-300">
                              {formatEgp(tx.balanceAfterEgp)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {tab === 'owner' && isOwner && (
              <OwnerPanel config={config} lang={lang} onConfigUpdated={onConfigUpdated} />
            )}
          </div>
        </>
      )}

      <PWAInstallButton lang={lang} variant="card" />

      {/* Direct Promo Video Ad Studio Launcher */}
      <div className="rounded-2xl pb-glass-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Film className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="text-sm font-bold text-white">
              {lang === 'ar' ? 'استوديو إعلان الفيديو للموقع' : 'Website Promo Video Ad Studio'}
            </div>
            <div className="text-xs text-slate-400">
              {lang === 'ar'
                ? 'شاهد إعلان احترافي بصوت شخص مصري يشرح الموقع وحمّله مباشرة لـ TikTok و Reels و Facebook.'
                : 'Preview and export an animated promo video with an Egyptian voiceover for TikTok, Reels & Facebook.'}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowPromoStudio((v) => !v)}
          className="h-10 px-4 rounded-xl font-semibold text-xs text-[#052218] shrink-0 cursor-pointer"
          style={{ backgroundColor: 'var(--pb-accent)' }}
        >
          {showPromoStudio
            ? lang === 'ar'
              ? 'إخفاء الاستوديو'
              : 'Hide Studio'
            : lang === 'ar'
              ? 'فتح استوديو الفيديو'
              : 'Open Video Studio'}
        </button>
      </div>

      {showPromoStudio && <PromoVideoStudio config={config} lang={lang} />}
    </div>
  );
}
