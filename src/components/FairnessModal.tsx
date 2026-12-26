import { useState } from 'react';
import { Check, Copy, ShieldCheck, X } from 'lucide-react';
import { formatEgp } from '../lib/api';
import type { FairnessLog, Lang } from '../types';

interface FairnessModalProps {
  open: boolean;
  onClose: () => void;
  log: FairnessLog | null;
  history: FairnessLog[];
  winRatePct: number;
  gameTitle: string;
  lang: Lang;
}

export function FairnessModal({
  open,
  onClose,
  log,
  history,
  winRatePct,
  gameTitle,
  lang,
}: FairnessModalProps) {
  const [selected, setSelected] = useState<FairnessLog | null>(null);
  const [activeTab, setActiveTab] = useState<'verify' | 'overview' | 'recent'>('verify');
  const [verifiedState, setVerifiedState] = useState<'idle' | 'match' | 'mismatch'>('idle');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const activeLog = selected ?? log ?? history[0] ?? null;
  void winRatePct;

  async function verifyHash(entry: FairnessLog) {
    try {
      const enc = new TextEncoder().encode(entry.serverSeed);
      const buf = await crypto.subtle.digest('SHA-256', enc);
      const hex = Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      setVerifiedState(hex === entry.serverSeedHash ? 'match' : 'mismatch');
    } catch {
      setVerifiedState('mismatch');
    }
  }

  function copyValue(key: string, val: string) {
    try {
      void navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore clipboard errors inside restricted iframes
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4 animate-pb-backdrop">
      <div className="relative w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-3xl pb-glass-panel border border-emerald-400/25 shadow-2xl animate-pb-modal-pop overflow-hidden">
        <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-64 h-64 rounded-full bg-emerald-500/15 blur-3xl" />

        {/* Header */}
        <div className="relative flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-display text-lg font-extrabold text-white leading-tight">
                {lang === 'ar' ? 'العدالة المثبتة (Provably Fair)' : 'Provably Fair'}
              </h3>
              <p className="text-xs text-slate-400">{gameTitle}</p>
            </div>
          </div>
          <button
            onClick={() => {
              setSelected(null);
              setVerifiedState('idle');
              onClose();
            }}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stake-Style Tab Bar */}
        <div className="px-5 pt-4">
          <div className="pb-control-well rounded-2xl p-1 grid grid-cols-3 gap-1">
            {(
              [
                { id: 'verify', label: lang === 'ar' ? 'التحقق' : 'Verify' },
                { id: 'overview', label: lang === 'ar' ? 'كيف تعمل' : 'How It Works' },
                { id: 'recent', label: lang === 'ar' ? 'السجل' : `Recent (${Math.min(8, history.length)})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`h-9 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === t.id
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                    : 'text-slate-400 hover:text-white border border-transparent'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {activeTab === 'overview' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="pb-stat-strip rounded-2xl p-4">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    {lang === 'ar' ? 'التشفير' : 'Hash Standard'}
                  </div>
                  <div className="font-mono-num text-xl font-black text-emerald-400 mt-1">
                    SHA-256
                  </div>
                </div>
                <div className="pb-stat-strip rounded-2xl p-4">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    {lang === 'ar' ? 'حالة التحقق' : 'Verification'}
                  </div>
                  <div className="font-mono-num text-xl font-black text-slate-200 mt-1">
                    {lang === 'ar' ? 'متاح فورياً' : 'Instant'}
                  </div>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                {lang === 'ar'
                  ? 'كل جولة تُحسب ببصمة SHA-256 تشفيرية تجمع بين بذرة الخادم السرية وبذرة العميل ورقم الجولة (Nonce). يتم كشف بذرة الخادم بعد التسوية لتتمكن من مطابقتها بنفسك والتأكد من نزاهة النتيجة.'
                  : 'Every round is computed from a cryptographic SHA-256 commitment combining a secret server seed, your client seed, and an incrementing nonce. Once settled, the raw server seed is revealed so you can verify the exact hash right inside your browser.'}
              </p>
            </div>
          )}

          {activeTab === 'verify' && (
            <>
              {activeLog ? (
                <div className="pb-control-well rounded-2xl p-4 space-y-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono-num text-slate-400">
                      {activeLog.game.toUpperCase()} · Nonce #{activeLog.nonce}
                    </span>
                    <span className={`font-bold ${activeLog.won ? 'text-emerald-400' : 'text-slate-300'}`}>
                      {activeLog.won
                        ? `${activeLog.multiplier.toFixed(2)}× · +${formatEgp(activeLog.payoutAmount)} EGP`
                        : 'House Round'}
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <div className="flex items-center justify-between text-slate-500 mb-1">
                        <span>Server Seed Hash (SHA-256)</span>
                        <button
                          type="button"
                          onClick={() => copyValue('hash', activeLog.serverSeedHash)}
                          className="text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedKey === 'hash' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === 'hash' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <div className="font-mono-num break-all bg-black/45 border border-white/[0.06] rounded-xl px-3 py-2 text-[11px] text-slate-200">
                        {activeLog.serverSeedHash}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-slate-500 mb-1">
                        <span>Revealed Server Seed</span>
                        <button
                          type="button"
                          onClick={() => copyValue('seed', activeLog.serverSeed)}
                          className="text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedKey === 'seed' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>{copiedKey === 'seed' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                      <div className="font-mono-num break-all bg-black/45 border border-white/[0.06] rounded-xl px-3 py-2 text-[11px] text-emerald-300">
                        {activeLog.serverSeed || 'Hidden / batch summary'}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <div className="text-slate-500 mb-1">Client Seed</div>
                        <div className="font-mono-num truncate bg-black/45 border border-white/[0.06] rounded-xl px-3 py-2 text-[11px] text-slate-200">
                          {activeLog.clientSeed}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500 mb-1">Result</div>
                        <div className="truncate bg-black/45 border border-white/[0.06] rounded-xl px-3 py-2 text-[11px] text-slate-200">
                          {activeLog.resultSummary}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => verifyHash(activeLog)}
                      className="h-10 px-4 rounded-xl pb-btn-primary text-xs font-black tracking-wide cursor-pointer"
                    >
                      {lang === 'ar' ? 'مطابقة SHA-256 الآن' : 'Verify SHA-256 Hash'}
                    </button>
                    {verifiedState === 'match' && (
                      <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                        <Check className="w-4 h-4" />
                        {lang === 'ar' ? 'تطابق مؤكد' : 'Verified Match'}
                      </span>
                    )}
                    {verifiedState === 'mismatch' && (
                      <span className="text-xs font-bold text-rose-400">
                        Mismatch detected
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="pb-stat-strip rounded-2xl p-6 text-center text-xs text-slate-400">
                  {lang === 'ar'
                    ? 'العب جولة واحدة لعرض بصمة التحقق هنا.'
                    : 'Play one round to inspect its SHA-256 commitment and verify the outcome here.'}
                </div>
              )}
            </>
          )}

          {activeTab === 'recent' && (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {history.length === 0 ? (
                <div className="pb-stat-strip rounded-2xl p-6 text-center text-xs text-slate-400">
                  {lang === 'ar' ? 'لا توجد جولات بعد.' : 'No verified rounds yet this session.'}
                </div>
              ) : (
                history.slice(0, 12).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSelected(item);
                      setVerifiedState('idle');
                      setActiveTab('verify');
                    }}
                    className={`w-full flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs text-start transition-all cursor-pointer border ${
                      activeLog?.id === item.id
                        ? 'bg-emerald-500/12 text-white border-emerald-400/45'
                        : 'bg-white/[0.03] border-white/[0.06] text-slate-300 hover:bg-white/[0.07]'
                    }`}
                  >
                    <span className="font-mono-num">
                      #{item.nonce} · {item.game.toUpperCase()}
                    </span>
                    <span className={`font-mono-num font-bold ${item.won ? 'text-emerald-400' : 'text-slate-400'}`}>
                      {item.won ? `${item.multiplier.toFixed(2)}× · +${formatEgp(item.payoutAmount)}` : '0.00 EGP'}
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
