import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ImagePlus,
  Plus,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { apiRequest, formatEgp } from '../lib/api';
import { t } from '../lib/i18n';
import { sfx } from '../lib/sound';
import type { AppConfig, Lang, PublicUser, TransactionRecord, WalletRequest } from '../types';

interface DepositModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: 'deposit' | 'withdraw' | 'requests';
  config: AppConfig;
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onWalletSync: (user: PublicUser, txs: TransactionRecord[]) => void;
}

type DepositStage = 'form' | 'spinning' | 'accepted';

const REEL_COL_1 = ['+100', '+250', '+500', '+1,000', '+2,500', '+5,000', '+100', '+250', '+500', '+1,000', '+2,500', '+5,000'];
const REEL_COL_2 = ['VF CASH', 'SECURE', 'QUEUE', 'MATCH', 'VF CASH', 'SECURE', 'QUEUE', 'MATCH'];
const REEL_COL_3 = ['EGP', 'CHK', 'OK', 'SYNC', 'EGP', 'CHK', 'OK', 'SYNC'];

export function DepositModal({
  open,
  onClose,
  initialTab = 'deposit',
  config,
  lang,
  user,
  onNeedAuth,
  onWalletSync,
}: DepositModalProps) {
  const [tab, setTab] = useState<'deposit' | 'withdraw' | 'requests'>(initialTab);
  const [stage, setStage] = useState<DepositStage>('form');
  const [spinProgress, setSpinProgress] = useState(0);
  const [acceptedReq, setAcceptedReq] = useState<WalletRequest | null>(null);

  const [requests, setRequests] = useState<WalletRequest[]>([]);
  const [copied, setCopied] = useState(false);

  // Deposit fields
  const [depAmount, setDepAmount] = useState('200');
  const [depPhone, setDepPhone] = useState(user?.phone || '');
  const [depRef, setDepRef] = useState('');
  const [screenshot, setScreenshot] = useState<string>('');
  const [screenshotName, setScreenshotName] = useState('');

  // Withdraw fields
  const [wdAmount, setWdAmount] = useState('150');
  const [wdPhone, setWdPhone] = useState(user?.phone || '');

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setMsg(null);
      if (stage !== 'spinning') {
        setStage('form');
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab]);

  useEffect(() => {
    if (user?.phone) {
      setDepPhone((prev) => prev || user.phone);
      setWdPhone((prev) => prev || user.phone);
    }
  }, [user?.phone]);

  async function loadWallet() {
    if (!user) return;
    try {
      const res = await apiRequest<{
        user: PublicUser;
        requests: WalletRequest[];
        transactions: TransactionRecord[];
      }>('/api/wallet');
      setRequests(res.requests);
      onWalletSync(res.user, res.transactions);
    } catch {
      // ignore transient wallet sync errors
    }
  }

  useEffect(() => {
    if (open && user) {
      void loadWallet();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id]);

  // Smooth 4-second progress ticker while spinning reel is active
  useEffect(() => {
    if (stage !== 'spinning') {
      setSpinProgress(0);
      return;
    }
    const start = performance.now();
    const duration = 4000;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / duration) * 100);
      setSpinProgress(pct);
      if (elapsed < duration) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [stage]);

  if (!open) return null;

  function copyOwnerNumber() {
    navigator.clipboard?.writeText(config.vodafoneCashNumber).catch(() => {});
    sfx.click();
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setMsg({ kind: 'err', text: 'Please upload a PNG, JPG, or WebP screenshot.' });
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsg({ kind: 'err', text: 'Screenshot file must be smaller than 5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setScreenshot(reader.result);
        setScreenshotName(file.name);
        setMsg(null);
      }
    };
    reader.readAsDataURL(file);
  }

  async function submitDeposit(e: FormEvent) {
    e.preventDefault();
    if (!user) return onNeedAuth();

    const amt = Number(depAmount);
    if (!Number.isFinite(amt) || amt < config.minDepositEgp) {
      setMsg({
        kind: 'err',
        text:
          lang === 'ar'
            ? `الحد الأدنى للإيداع هو ${config.minDepositEgp} ج.م.`
            : `Minimum deposit is ${config.minDepositEgp} EGP.`,
      });
      return;
    }
    if (depPhone.replace(/[^\d+]/g, '').length < 10) {
      setMsg({
        kind: 'err',
        text: lang === 'ar' ? 'أدخل رقم فودافون كاش المرسل منه.' : 'Enter your sending Vodafone Cash phone number.',
      });
      return;
    }
    if (!depRef.trim() && !screenshot) {
      setMsg({
        kind: 'err',
        text:
          lang === 'ar'
            ? 'يرجى إدخال رقم العملية أو رفع صورة إيصال التحويل.'
            : 'Upload a transfer screenshot or enter a transaction reference.',
      });
      return;
    }

    setMsg(null);
    setBusy(true);
    setStage('spinning');
    sfx.spin();

    try {
      const [res] = await Promise.all([
        apiRequest<{ user: PublicUser; request: WalletRequest }>('/api/wallet/deposit', {
          method: 'POST',
          body: JSON.stringify({
            amountEgp: amt,
            phoneNumber: depPhone,
            reference: depRef,
            screenshotDataUrl: screenshot || undefined,
          }),
        }),
        new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
      ]);

      sfx.win();
      setAcceptedReq(res.request);
      setStage('accepted');
      setDepRef('');
      setScreenshot('');
      setScreenshotName('');
      await loadWallet();
    } catch (err) {
      setStage('form');
      sfx.loss();
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Deposit failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function submitWithdraw(e: FormEvent) {
    e.preventDefault();
    if (!user) return onNeedAuth();
    setMsg(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ user: PublicUser; request: WalletRequest }>('/api/wallet/withdraw', {
        method: 'POST',
        body: JSON.stringify({
          amountEgp: Number(wdAmount),
          phoneNumber: wdPhone,
        }),
      });
      sfx.win();
      setMsg({
        kind: 'ok',
        text:
          lang === 'ar'
            ? `تم حجز مبلغ ${formatEgp(res.request.amountEgp)} ج.م في الانتظار لإرساله إلى فودافون كاش.`
            : `${formatEgp(res.request.amountEgp)} EGP held in escrow pending Vodafone Cash transfer.`,
      });
      await loadWallet();
    } catch (err) {
      sfx.loss();
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Withdrawal failed.' });
    } finally {
      setBusy(false);
    }
  }

  const quickAmounts = [100, 200, 500, 1000, 2500, 5000];
  const spinStepLabel =
    spinProgress < 36
      ? lang === 'ar'
        ? 'جاري الاتصال ببوابة فودافون كاش...'
        : 'Connecting Vodafone Cash gateway...'
      : spinProgress < 72
      ? lang === 'ar'
        ? 'التحقق من المبلغ وبيانات التحويل...'
        : 'Verifying transfer amount & number...'
      : lang === 'ar'
      ? 'تسجيل طلب الإيداع للمراجعة...'
      : 'Locking deposit request in queue...';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4 animate-pb-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && stage !== 'spinning') onClose();
      }}
    >
      {/* Ambient Emerald Aura Backdrop */}
      <div className="pointer-events-none fixed inset-0 flex items-center justify-center overflow-hidden">
        <div className="w-[480px] h-[480px] rounded-full bg-emerald-500/20 blur-[110px] animate-pb-aura" />
      </div>

      <div className="relative w-full max-w-xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl pb-glass-panel overflow-hidden animate-pb-modal-pop shadow-[0_24px_80px_rgba(0,0,0,0.85)]">
        {/* Top Ambient Specular Highlight */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent" />

        {/* Mobile Sheet Handle */}
        <div className="sm:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-slate-600/80" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2B3C4D]/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-[#052218] flex items-center justify-center shrink-0 pb-plus-aura">
              <Plus className="w-5 h-5 stroke-[3]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-extrabold text-white truncate">
                {lang === 'ar' ? 'الإيداع والسحب الفوري' : 'Instant Cashier'}
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                {user
                  ? `${formatEgp(user.balanceEgp)} ${t(lang, 'egp')} · ${t(lang, 'vodafoneOnly')}`
                  : t(lang, 'vodafoneOnly')}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={stage === 'spinning'}
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-white hover:bg-[#16222D] flex items-center justify-center cursor-pointer disabled:opacity-40 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!user ? (
            <div className="rounded-2xl pb-stage-panel p-8 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center mx-auto">
                <Smartphone className="w-7 h-7 text-emerald-400" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-xl font-bold text-white">
                  {lang === 'ar' ? 'فودافون كاش الفوري' : 'Vodafone Cash Instant'}
                </h3>
                <p className="text-xs sm:text-sm text-slate-400 max-w-sm mx-auto leading-relaxed">
                  {lang === 'ar'
                    ? 'سجل الدخول أولاً لإرسال طلبات الإيداع أو السحب بالجنيه المصري.'
                    : 'Sign in or register to unlock instant Vodafone Cash deposits and withdrawals in EGP.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNeedAuth();
                }}
                className="h-12 px-7 rounded-xl font-bold text-sm text-[#052218] cursor-pointer pb-plus-aura"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                {t(lang, 'signIn')} / {t(lang, 'register')}
              </button>
            </div>
          ) : stage === 'spinning' ? (
            /* 4-SECOND SPINNING REEL VERIFICATION STAGE */
            <div className="py-5 px-2 space-y-6 text-center animate-pb-fade-up">
              <div className="relative mx-auto max-w-md rounded-3xl p-5 bg-[#09121B] border border-emerald-400/45 shadow-[0_0_50px_rgba(16,185,129,0.22)] overflow-hidden">
                <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-64 h-32 rounded-full bg-emerald-400/25 blur-3xl animate-pb-aura" />

                <div className="relative flex items-center justify-center gap-2 text-xs font-bold text-emerald-300 uppercase tracking-wider mb-4">
                  <Sparkles className="w-4 h-4 animate-pb-ring-spin" />
                  <span>{lang === 'ar' ? 'جاري التحقق من طلب الإيداع' : 'Verifying Deposit Request'}</span>
                </div>

                {/* 3-Column Animated Spinning Reel */}
                <div className="relative grid grid-cols-3 gap-2.5 h-36 rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-2.5 overflow-hidden shadow-inner">
                  {/* Top & Bottom Fade Masks */}
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-9 bg-gradient-to-b from-[#0F1923] to-transparent z-10" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-[#0F1923] to-transparent z-10" />
                  {/* Center Payline Highlight */}
                  <div className="pointer-events-none absolute inset-x-1.5 top-1/2 -translate-y-1/2 h-11 rounded-xl border border-emerald-400/50 bg-emerald-500/10 z-10 shadow-[0_0_18px_rgba(16,185,129,0.2)]" />

                  {/* Column 1 */}
                  <div className="relative h-full overflow-hidden rounded-xl bg-[#16222D]/70 border border-[#2B3C4D]/60">
                    <div className="flex flex-col animate-pb-deposit-reel-fast">
                      {REEL_COL_1.map((item, idx) => (
                        <div
                          key={idx}
                          className="h-11 flex items-center justify-center font-mono-num text-sm font-extrabold text-emerald-300 shrink-0"
                        >
                          {item}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Column 2 */}
                  <div className="relative h-full overflow-hidden rounded-xl bg-[#16222D]/70 border border-[#2B3C4D]/60">
                    <div className="flex flex-col animate-pb-deposit-reel-mid">
                      {REEL_COL_2.map((item, idx) => (
                        <div
                          key={idx}
                          className="h-11 flex items-center justify-center font-display text-xs font-black tracking-wider text-white shrink-0"
                        >
                          {item}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Column 3 */}
                  <div className="relative h-full overflow-hidden rounded-xl bg-[#16222D]/70 border border-[#2B3C4D]/60">
                    <div className="flex flex-col animate-pb-deposit-reel-fast">
                      {REEL_COL_3.map((item, idx) => (
                        <div
                          key={idx}
                          className="h-11 flex items-center justify-center font-mono-num text-xs font-extrabold text-amber-300 shrink-0"
                        >
                          {item}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Submitted Amount Readout + Progress Bar */}
                <div className="mt-5 space-y-2.5">
                  <div className="font-mono-num text-2xl font-extrabold text-white">
                    +{formatEgp(Number(depAmount) || 0)} <span className="text-sm text-emerald-400">{t(lang, 'egp')}</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#16222D] overflow-hidden border border-[#2B3C4D]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-[width] duration-75"
                      style={{ width: `${spinProgress}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-300 px-0.5">
                    <span>{spinStepLabel}</span>
                    <span className="font-mono-num text-emerald-400 font-bold">{Math.round(spinProgress)}%</span>
                  </div>
                </div>
              </div>
            </div>
          ) : stage === 'accepted' && acceptedReq ? (
            /* DEPOSIT ACCEPTED CONFIRMATION STAGE */
            <div className="py-4 space-y-5 text-center animate-pb-fade-up">
              <div className="relative mx-auto max-w-md rounded-3xl p-6 bg-gradient-to-b from-emerald-500/15 via-[#112420] to-[#0F1923] border border-emerald-400/50 shadow-[0_0_45px_rgba(16,185,129,0.25)] space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-emerald-500 text-[#052218] flex items-center justify-center mx-auto shadow-[0_0_26px_rgba(16,185,129,0.7)] animate-pb-check-burst">
                  <CheckCircle2 className="w-9 h-9 stroke-[2.5]" />
                </div>

                <div className="space-y-1">
                  <h3 className="font-display text-2xl font-extrabold text-white">
                    {lang === 'ar' ? 'تم قبول طلب الإيداع' : 'Deposit Request Accepted'}
                  </h3>
                  <p className="text-xs text-emerald-200/85 leading-relaxed max-w-xs mx-auto">
                    {lang === 'ar'
                      ? 'تم تسجيل طلبك في طابور المراجعة بنجاح وسيتم إضافة الرصيد فور تأكيد التحويل من الإدارة.'
                      : 'Your deposit request has passed verification and is queued for Owner approval.'}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#0B141C]/90 border border-[#2B3C4D] p-4 space-y-2 text-xs text-start">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">{lang === 'ar' ? 'المبلغ' : 'Amount'}</span>
                    <span className="font-mono-num text-base font-extrabold text-emerald-400">
                      +{formatEgp(acceptedReq.amountEgp)} {t(lang, 'egp')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">{lang === 'ar' ? 'رقم المحفظة' : 'Wallet Number'}</span>
                    <span className="font-mono-num font-semibold text-white">{acceptedReq.phoneNumber}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">{lang === 'ar' ? 'رقم الطلب' : 'Ticket ID'}</span>
                    <span className="font-mono-num text-slate-300">#{acceptedReq.id.slice(-6)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1 border-t border-[#2B3C4D]/70">
                    <span className="text-slate-400">{lang === 'ar' ? 'الحالة' : 'Queue Status'}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                      <Clock className="w-3.5 h-3.5" />
                      {lang === 'ar' ? 'بانتظار موافقة المالك' : 'Pending Approval'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStage('form');
                      setAcceptedReq(null);
                    }}
                    className="h-11 rounded-xl bg-[#16222D] border border-[#2B3C4D] hover:border-emerald-500/50 text-xs font-semibold text-white cursor-pointer transition-colors"
                  >
                    {lang === 'ar' ? 'إيداع آخر' : 'New Deposit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStage('form');
                      onClose();
                    }}
                    className="h-11 rounded-xl font-bold text-xs text-[#052218] cursor-pointer pb-plus-aura"
                    style={{ backgroundColor: 'var(--pb-accent)' }}
                  >
                    {lang === 'ar' ? 'متابعة اللعب' : 'Back to Play'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* FORM STAGE (DEPOSIT / WITHDRAW / REQUEST HISTORY) */
            <>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#0F1923] border border-[#2B3C4D]">
                <button
                  type="button"
                  onClick={() => {
                    setTab('deposit');
                    setMsg(null);
                  }}
                  className={`min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    tab === 'deposit'
                      ? 'text-[#052218] shadow-md'
                      : 'text-slate-300 hover:text-white'
                  }`}
                  style={tab === 'deposit' ? { backgroundColor: 'var(--pb-accent)' } : undefined}
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  {t(lang, 'deposit')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('withdraw');
                    setMsg(null);
                  }}
                  className={`min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    tab === 'withdraw'
                      ? 'bg-[#1E2B37] text-white border border-[#3B5166]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  {t(lang, 'withdraw')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('requests');
                    setMsg(null);
                  }}
                  className={`min-h-[42px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                    tab === 'requests'
                      ? 'bg-[#1E2B37] text-white border border-[#3B5166]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? 'الطلبات' : 'Requests'}</span>
                  {requests.length > 0 && (
                    <span className="font-mono-num text-[10px] text-emerald-400">({requests.length})</span>
                  )}
                </button>
              </div>

              {msg && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-medium animate-pb-fade-up ${
                    msg.kind === 'ok'
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                      : 'bg-red-500/15 text-red-300 border border-red-500/35'
                  }`}
                >
                  {msg.text}
                </div>
              )}

              {tab === 'deposit' && (
                <form onSubmit={submitDeposit} className="space-y-4">
                  {/* Illuminated Receiving Treasury Card */}
                  <div className="relative rounded-2xl bg-gradient-to-br from-[#0e241e] via-[#0F1923] to-[#0c141d] border border-emerald-500/35 p-4 flex flex-wrap items-center justify-between gap-3 overflow-hidden shadow-[0_0_26px_rgba(16,185,129,0.12)]">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 font-display font-black text-sm shrink-0">
                        VF
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] text-emerald-300/90 font-semibold">
                          {lang === 'ar'
                            ? 'حوّل إلى رقم فودافون كاش الرسمي'
                            : 'Transfer to Official Vodafone Cash'}
                        </div>
                        <div className="font-mono-num text-xl font-extrabold text-white tracking-wider mt-0.5">
                          {config.vodafoneCashNumber}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {config.vodafoneCashName} · {lang === 'ar' ? `الحد الأدنى ${config.minDepositEgp} ج.م` : `Min ${config.minDepositEgp} EGP`}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={copyOwnerNumber}
                      className="h-11 px-4 rounded-xl bg-[#1E2B37] border border-emerald-500/40 hover:border-emerald-400 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shrink-0"
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-emerald-400" />}
                      {copied ? t(lang, 'copied') : t(lang, 'copyNumber')}
                    </button>
                  </div>

                  {/* Quick Amount Grid */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-slate-400">
                      {lang === 'ar' ? 'اختر مبلغاً سريعاً' : 'Quick Amount (EGP)'}
                    </div>
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                      {quickAmounts.map((amt) => {
                        const selected = Number(depAmount) === amt;
                        return (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => {
                              sfx.click();
                              setDepAmount(String(amt));
                            }}
                            className={`h-10 rounded-xl font-mono-num text-xs font-bold border cursor-pointer transition-all active:scale-95 ${
                              selected
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.25)]'
                                : 'bg-[#0F1923] border-[#2B3C4D] text-slate-300 hover:text-white hover:border-[#3d556c]'
                            }`}
                          >
                            {amt.toLocaleString()}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {lang === 'ar' ? 'مبلغ الإيداع (ج.م)' : 'Deposit Amount (EGP)'}
                      </label>
                      <input
                        type="number"
                        required
                        min={config.minDepositEgp}
                        value={depAmount}
                        onChange={(e) => setDepAmount(e.target.value)}
                        className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-base font-bold text-white focus:outline-none focus:border-emerald-400 transition-colors"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        {lang === 'ar' ? 'رقمك المرسل منه' : 'Your Sending Number'}
                      </label>
                      <input
                        type="tel"
                        required
                        value={depPhone}
                        onChange={(e) => setDepPhone(e.target.value)}
                        placeholder="010XXXXXXXX"
                        className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-emerald-400 transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'رقم العملية / المرجع' : 'Transaction Reference'}
                    </label>
                    <input
                      type="text"
                      value={depRef}
                      onChange={(e) => setDepRef(e.target.value)}
                      placeholder="e.g. VF-89234190"
                      className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-emerald-400 transition-colors"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'صورة إيصال التحويل (PNG/JPG)' : 'Transfer Screenshot (PNG / JPG / WebP)'}
                    </label>
                    <label className="flex items-center justify-center gap-2 h-22 rounded-xl border border-dashed border-[#3B5166] bg-[#0F1923]/90 hover:border-emerald-400/70 transition-colors cursor-pointer px-4 text-center">
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={handleFileChange}
                      />
                      {screenshot ? (
                        <div className="flex items-center gap-3">
                          <img
                            src={screenshot}
                            alt="Receipt preview"
                            className="h-14 w-14 rounded-lg object-cover border border-emerald-500/40"
                          />
                          <div className="text-start">
                            <div className="text-xs font-semibold text-emerald-400 truncate max-w-[180px]">
                              {screenshotName}
                            </div>
                            <div className="text-[11px] text-slate-400">Tap to replace</div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-slate-400">
                          <ImagePlus className="w-5 h-5 text-emerald-400/80" />
                          <span className="text-xs">
                            {lang === 'ar' ? 'اضغط لرفع صورة التحويل' : 'Tap to upload receipt (max 5 MB)'}
                          </span>
                        </div>
                      )}
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-12 rounded-xl font-display font-extrabold text-sm text-[#052218] pb-plus-aura disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
                    style={{ backgroundColor: 'var(--pb-accent)' }}
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {lang === 'ar' ? 'تأكيد وإرسال طلب الإيداع' : 'Submit Deposit Request'}
                    </span>
                  </button>
                </form>
              )}

              {tab === 'withdraw' && (
                <form onSubmit={submitWithdraw} className="space-y-4">
                  <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5 text-xs text-slate-300 leading-relaxed">
                    {lang === 'ar'
                      ? 'عند تقديم طلب السحب، يتم خصم المبلغ مؤقتاً وحجزه حتى يتم التحويل إلى محفظة فودافون كاش الخاصة بك. في حالة الرفض يُعاد المبلغ تلقائياً.'
                      : 'Submitting holds your requested amount in escrow until sent to your Vodafone Cash number. Rejected requests refund automatically.'}
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'مبلغ السحب (ج.م)' : 'Withdrawal Amount (EGP)'}
                    </label>
                    <input
                      type="number"
                      required
                      min={config.minWithdrawEgp}
                      max={user.balanceEgp}
                      value={wdAmount}
                      onChange={(e) => setWdAmount(e.target.value)}
                      className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-base font-bold text-white focus:outline-none focus:border-emerald-400"
                    />
                    <div className="flex justify-between text-[11px] text-slate-400 mt-1.5">
                      <span>
                        {lang === 'ar' ? 'المتاح:' : 'Available:'}{' '}
                        <span className="font-mono-num text-emerald-400 font-semibold">
                          {formatEgp(user.balanceEgp)} {t(lang, 'egp')}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setWdAmount(String(Math.floor(user.balanceEgp)))}
                        className="text-emerald-400 font-semibold hover:underline cursor-pointer"
                      >
                        {lang === 'ar' ? 'استخدم الكل' : 'Use Max'}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'رقم فودافون كاش المستلم' : 'Receiving Vodafone Cash Number'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={wdPhone}
                      onChange={(e) => setWdPhone(e.target.value)}
                      placeholder="010XXXXXXXX"
                      className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-emerald-400"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy || user.balanceEgp < config.minWithdrawEgp}
                    className="w-full h-12 rounded-xl font-display font-extrabold text-sm text-[#052218] pb-plus-aura disabled:opacity-45 cursor-pointer"
                    style={{ backgroundColor: 'var(--pb-accent)' }}
                  >
                    {busy
                      ? lang === 'ar'
                        ? 'جاري التنفيذ...'
                        : 'Submitting...'
                      : lang === 'ar'
                        ? 'تأكيد طلب السحب'
                        : 'Request Vodafone Cash Withdrawal'}
                  </button>
                </form>
              )}

              {tab === 'requests' && (
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto pe-1">
                  {requests.length === 0 ? (
                    <div className="rounded-2xl bg-[#0F1923] border border-[#2B3C4D] py-10 text-center text-xs text-slate-400">
                      {lang === 'ar' ? 'لا توجد طلبات إيداع أو سحب بعد.' : 'No deposit or withdrawal requests yet.'}
                    </div>
                  ) : (
                    requests.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white capitalize">
                            {r.kind} · <span className="font-mono-num text-slate-300">{r.phoneNumber}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            {r.reference} · {new Date(r.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-end shrink-0">
                          <div className="font-mono-num text-sm font-extrabold text-white">
                            {r.kind === 'deposit' ? '+' : '-'}
                            {formatEgp(r.amountEgp)}
                          </div>
                          <div
                            className={`text-[11px] font-bold ${
                              r.status === 'Pending'
                                ? 'text-amber-300'
                                : r.status === 'Rejected'
                                ? 'text-red-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {r.status}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
