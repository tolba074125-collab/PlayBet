import { useState } from 'react';
import { Check, ShieldCheck, X } from 'lucide-react';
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
  const [verifiedState, setVerifiedState] = useState<'idle' | 'match' | 'mismatch'>('idle');

  if (!open) return null;

  const activeLog = selected ?? log ?? history[0] ?? null;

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

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] shadow-2xl animate-pb-fade-up overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#2B3C4D]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                {lang === 'ar' ? 'فحص العدالة المثبتة' : 'Provably Fair Check'}
              </h3>
              <p className="text-xs text-slate-400">{gameTitle}</p>
            </div>
          </div>
          <button
            onClick={() => { setSelected(null); setVerifiedState('idle'); onClose(); }}
            aria-label="Close"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-[#16222D] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5">
              <div className="text-xs text-slate-400">
                {lang === 'ar' ? 'احتمال فوز اللاعب' : 'Player Win Odds'}
              </div>
              <div className="font-mono-num text-2xl font-bold text-emerald-400 mt-1">
                {winRatePct}%
              </div>
            </div>
            <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5">
              <div className="text-xs text-slate-400">
                {lang === 'ar' ? 'احتمال فوز المنصة' : 'House Edge Share'}
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-200 mt-1">
                {100 - winRatePct}%
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-300">
            {lang === 'ar'
              ? 'قبل كل جولة يلتزم الخادم ببصمة SHA-256 لبذرة الخادم السرية. بعد انتهاء الجولة يتم كشف البذرة الأصلية لتتمكن من مطابقتها بنفسك والتأكد من عدم وجود أي تلاعب.'
              : 'Before each round begins, the server commits a SHA-256 hash of its secret seed. Once settled, the raw seed is revealed so you can verify the exact hash right inside your browser.'}
          </p>

          {activeLog ? (
            <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">
                  {activeLog.game.toUpperCase()} · Nonce #{activeLog.nonce}
                </span>
                <span className={`font-semibold ${activeLog.won ? 'text-emerald-400' : 'text-slate-300'}`}>
                  {activeLog.won ? `Won ${activeLog.multiplier.toFixed(2)}x` : 'House Round'}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div>
                  <div className="text-slate-500 mb-0.5">Committed Server Seed Hash (SHA-256)</div>
                  <div className="font-mono-num break-all bg-[#16222D] rounded-lg px-2.5 py-2 text-[11px] text-slate-200">
                    {activeLog.serverSeedHash}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 mb-0.5">Revealed Server Seed</div>
                  <div className="font-mono-num break-all bg-[#16222D] rounded-lg px-2.5 py-2 text-[11px] text-emerald-300">
                    {activeLog.serverSeed}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="text-slate-500 mb-0.5">Client Seed</div>
                    <div className="font-mono-num truncate bg-[#16222D] rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200">
                      {activeLog.clientSeed}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-0.5">Result</div>
                    <div className="truncate bg-[#16222D] rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200">
                      {activeLog.resultSummary}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => verifyHash(activeLog)}
                  className="h-10 px-4 rounded-xl text-xs font-semibold text-[#052218] transition-colors cursor-pointer"
                  style={{ backgroundColor: 'var(--pb-accent)' }}
                >
                  {lang === 'ar' ? 'مطابقة SHA-256 الآن' : 'Verify SHA-256 Hash'}
                </button>
                {verifiedState === 'match' && (
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                    <Check className="w-4 h-4" />
                    {lang === 'ar' ? 'تطابق مؤكد' : 'Hash matches commitment'}
                  </span>
                )}
                {verifiedState === 'mismatch' && (
                  <span className="text-xs font-semibold text-red-400">
                    Mismatch detected
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-5 text-center text-xs text-slate-400">
              {lang === 'ar'
                ? 'العب جولة واحدة لعرض بصمة التحقق هنا.'
                : 'Play one round to inspect its server seed commitment and hash verification here.'}
            </div>
          )}

          {history.length > 1 && (
            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">
                {lang === 'ar' ? 'الجولات الأخيرة' : 'Recent verified rounds'}
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {history.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setSelected(item); setVerifiedState('idle'); }}
                    className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs text-start transition-colors cursor-pointer ${
                      activeLog?.id === item.id ? 'bg-[#16222D] text-white border border-emerald-500/40' : 'bg-[#0F1923] text-slate-300 hover:bg-[#16222D]'
                    }`}
                  >
                    <span className="font-mono-num">
                      #{item.nonce} · {item.game.toUpperCase()}
                    </span>
                    <span className={`font-mono-num font-semibold ${item.won ? 'text-emerald-400' : 'text-slate-400'}`}>
                      {item.won ? `+${item.payoutAmount.toFixed(2)} EGP` : '0.00 EGP'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
