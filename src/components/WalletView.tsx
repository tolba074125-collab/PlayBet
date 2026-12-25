import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, Copy, ImagePlus, Smartphone } from 'lucide-react';
import { apiRequest, formatEgp } from '../lib/api';
import { t } from '../lib/i18n';
import type { AppConfig, Lang, PublicUser, TransactionRecord, WalletRequest } from '../types';

interface WalletViewProps {
  config: AppConfig;
  lang: Lang;
  user: PublicUser | null;
  onNeedAuth: () => void;
  onWalletSync: (user: PublicUser, txs: TransactionRecord[]) => void;
}

export function WalletView({
  config,
  lang,
  user,
  onNeedAuth,
  onWalletSync,
}: WalletViewProps) {
  const [tab, setTab] = useState<'deposit' | 'withdraw'>('deposit');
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
      // ignore
    }
  }

  useEffect(() => {
    loadWallet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  function copyOwnerNumber() {
    navigator.clipboard?.writeText(config.vodafoneCashNumber).catch(() => {});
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
      }
    };
    reader.readAsDataURL(file);
  }

  async function submitDeposit(e: FormEvent) {
    e.preventDefault();
    if (!user) return onNeedAuth();
    setMsg(null);
    setBusy(true);
    try {
      const res = await apiRequest<{ user: PublicUser; request: WalletRequest }>('/api/wallet/deposit', {
        method: 'POST',
        body: JSON.stringify({
          amountEgp: Number(depAmount),
          phoneNumber: depPhone,
          reference: depRef,
          screenshotDataUrl: screenshot || undefined,
        }),
      });
      setMsg({
        kind: 'ok',
        text:
          lang === 'ar'
            ? 'تم إرسال طلب الإيداع! سيتم مراجعته وإضافة الرصيد بعد التحقق.'
            : `Deposit request #${res.request.id.slice(-5)} submitted as Pending.`,
      });
      setDepRef('');
      setScreenshot('');
      setScreenshotName('');
      await loadWallet();
    } catch (err) {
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
      setMsg({
        kind: 'ok',
        text:
          lang === 'ar'
            ? `تم حجز مبلغ ${formatEgp(res.request.amountEgp)} ج.م في الانتظار لإرساله إلى فودافون كاش.`
            : `${formatEgp(res.request.amountEgp)} EGP held in escrow pending Vodafone Cash transfer.`,
      });
      await loadWallet();
    } catch (err) {
      setMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Withdrawal failed.' });
    } finally {
      setBusy(false);
    }
  }

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-10 text-center space-y-4 animate-pb-fade-up">
        <Smartphone className="w-10 h-10 text-red-400 mx-auto" />
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-white">
            {lang === 'ar' ? 'محفظة فودافون كاش' : 'Vodafone Cash Wallet'}
          </h2>
          <p className="text-sm text-slate-400 max-w-sm mx-auto">
            {lang === 'ar'
              ? 'سجل الدخول لإجراء الإيداع أو السحب الفوري عبر فودافون كاش بالجنيه المصري.'
              : 'Sign in to deposit or withdraw Egyptian Pounds exclusively via Vodafone Cash.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onNeedAuth}
          className="h-11 px-6 rounded-xl font-semibold text-sm text-[#052218] cursor-pointer"
          style={{ backgroundColor: 'var(--pb-accent)' }}
        >
          {t(lang, 'signIn')} / {t(lang, 'register')}
        </button>
      </div>
    );
  }

  const quickAmounts = [100, 200, 500, 1000, 2000];

  return (
    <div className="space-y-5 animate-pb-fade-up">
      {/* Balance Header Card */}
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-slate-400">
            {t(lang, 'balance')} · {user.playerId} · {t(lang, 'vodafoneOnly')}
          </div>
          <div className="font-mono-num text-3xl sm:text-4xl font-bold text-white mt-1">
            {formatEgp(user.balanceEgp)} <span className="text-base text-emerald-400 font-semibold">{t(lang, 'egp')}</span>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D] sm:w-64">
          <button
            type="button"
            onClick={() => { setTab('deposit'); setMsg(null); }}
            className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'deposit' ? 'text-[#052218]' : 'text-slate-300 hover:text-white'
            }`}
            style={tab === 'deposit' ? { backgroundColor: 'var(--pb-accent)' } : undefined}
          >
            <ArrowDownLeft className="w-4 h-4" />
            {t(lang, 'deposit')}
          </button>
          <button
            type="button"
            onClick={() => { setTab('withdraw'); setMsg(null); }}
            className={`min-h-[42px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'withdraw' ? 'bg-[#1E2B37] text-white border border-[#3B5166]' : 'text-slate-300 hover:text-white'
            }`}
          >
            <ArrowUpRight className="w-4 h-4" />
            {t(lang, 'withdraw')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Form Column */}
        <div className="lg:col-span-7 rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#2B3C4D] pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 font-bold text-xs">
                VF
              </div>
              <div>
                <div className="text-sm font-bold text-white">Vodafone Cash</div>
                <div className="text-[11px] text-slate-400">
                  {tab === 'deposit'
                    ? `Min ${config.minDepositEgp} EGP · Instant Queue`
                    : `Min ${config.minWithdrawEgp} EGP · Escrow Held`}
                </div>
              </div>
            </div>
            <span className="text-[11px] font-medium text-slate-400">
              {t(lang, 'vodafoneOnly')}
            </span>
          </div>

          {msg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                msg.kind === 'ok'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-red-500/15 text-red-300 border border-red-500/30'
              }`}
            >
              {msg.text}
            </div>
          )}

          {tab === 'deposit' ? (
            <form onSubmit={submitDeposit} className="space-y-4">
              {/* Owner Receiving Number */}
              <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-400">
                    {lang === 'ar'
                      ? 'حوّل المبلغ إلى رقم فودافون كاش الرسمي'
                      : 'Send your transfer to this Vodafone Cash number'}
                  </div>
                  <div className="font-mono-num text-xl font-bold text-white mt-0.5 tracking-wide">
                    {config.vodafoneCashNumber}
                  </div>
                  <div className="text-[11px] text-slate-500">{config.vodafoneCashName}</div>
                </div>
                <button
                  type="button"
                  onClick={copyOwnerNumber}
                  className="h-10 px-4 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] hover:border-emerald-500/50 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  {copied ? t(lang, 'copied') : t(lang, 'copyNumber')}
                </button>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {quickAmounts.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setDepAmount(String(amt))}
                      className={`h-8 px-3 rounded-lg font-mono-num text-xs font-semibold border cursor-pointer transition-colors ${
                        Number(depAmount) === amt
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                          : 'bg-[#0F1923] border-[#2B3C4D] text-slate-300 hover:text-white'
                      }`}
                    >
                      {amt} {t(lang, 'egp')}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'مبلغ الإيداع (ج.م)' : 'Deposit Amount (EGP)'}
                    </label>
                    <input
                      type="number"
                      required
                      min={config.minDepositEgp}
                      value={depAmount}
                      onChange={(e) => setDepAmount(e.target.value)}
                      className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-300 mb-1.5">
                      {lang === 'ar' ? 'رقمك المرسل منه' : 'Your Sending Vodafone Number'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={depPhone}
                      onChange={(e) => setDepPhone(e.target.value)}
                      placeholder="010XXXXXXXX"
                      className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  {lang === 'ar' ? 'رقم العملية / المرجع' : 'Transaction Reference'}
                </label>
                <input
                  type="text"
                  value={depRef}
                  onChange={(e) => setDepRef(e.target.value)}
                  placeholder="e.g. VF-89234190"
                  className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  {lang === 'ar' ? 'صورة إيصال التحويل (PNG/JPG)' : 'Transfer Screenshot (PNG / JPG / WebP)'}
                </label>
                <label className="flex items-center justify-center gap-2 h-24 rounded-xl border border-dashed border-[#3B5166] bg-[#0F1923] hover:border-emerald-500/50 transition-colors cursor-pointer px-4 text-center">
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleFileChange} />
                  {screenshot ? (
                    <div className="flex items-center gap-3">
                      <img src={screenshot} alt="Receipt preview" className="h-16 w-16 rounded-lg object-cover border border-[#2B3C4D]" />
                      <div className="text-start">
                        <div className="text-xs font-semibold text-emerald-400 truncate max-w-[180px]">{screenshotName}</div>
                        <div className="text-[11px] text-slate-400">Tap to replace</div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-400">
                      <ImagePlus className="w-6 h-6" />
                      <span className="text-xs">{lang === 'ar' ? 'اضغط لرفع صورة التحويل' : 'Tap to upload screenshot (max 5 MB)'}</span>
                    </div>
                  )}
                </label>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                {busy ? 'Submitting...' : lang === 'ar' ? 'إرسال طلب الإيداع' : 'Submit Deposit Request'}
              </button>
            </form>
          ) : (
            <form onSubmit={submitWithdraw} className="space-y-4">
              <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5 text-xs text-slate-300 leading-relaxed">
                {lang === 'ar'
                  ? 'عند تقديم طلب السحب، يتم خصم المبلغ مؤقتاً من رصيدك المتاح وحجزه حتى يتم التحويل إلى محفظة فودافون كاش الخاصة بك. في حالة الرفض يُعاد المبلغ تلقائياً.'
                  : 'Submitting deducts the requested amount into escrow until sent to your Vodafone Cash number. If rejected, funds refund back to your wallet automatically.'}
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
                  className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-emerald-500"
                />
                <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                  <span>Available: {formatEgp(user.balanceEgp)} EGP</span>
                  <button
                    type="button"
                    onClick={() => setWdAmount(String(Math.floor(user.balanceEgp)))}
                    className="text-emerald-400 hover:underline cursor-pointer"
                  >
                    Use Max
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
                  className="w-full h-11 rounded-xl bg-[#0F1923] border border-[#2B3C4D] px-3.5 font-mono-num text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <button
                type="submit"
                disabled={busy || user.balanceEgp < config.minWithdrawEgp}
                className="w-full h-12 rounded-xl font-bold text-sm text-[#052218] transition-transform active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                {busy ? 'Submitting...' : lang === 'ar' ? 'تأكيد طلب السحب' : 'Request Vodafone Cash Withdrawal'}
              </button>
            </form>
          )}
        </div>

        {/* Recent Requests Column */}
        <div className="lg:col-span-5 rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-5 space-y-3.5">
          <h3 className="font-display text-base font-bold text-white">
            {lang === 'ar' ? 'طلبات الإيداع والسحب' : 'Recent Wallet Requests'}
          </h3>
          {requests.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              {lang === 'ar' ? 'لا توجد طلبات مسجلة بعد.' : 'No deposit or withdrawal requests yet.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {requests.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white capitalize">
                      {r.kind} · {r.phoneNumber}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate mt-0.5">
                      {r.reference} · {new Date(r.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <div className="font-mono-num text-sm font-bold text-white">
                      {r.kind === 'deposit' ? '+' : '-'}{formatEgp(r.amountEgp)}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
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
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
