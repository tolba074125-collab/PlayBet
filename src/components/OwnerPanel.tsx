import { useEffect, useState, type FormEvent } from 'react';
import { Check, ExternalLink, Film, RefreshCw, Send, Sparkles, X } from 'lucide-react';
import { apiRequest, formatEgp, resolveReceiptUrl } from '../lib/api';
import type { AppConfig, GameKey, Lang, OwnerStats, WalletRequest } from '../types';
import { PromoVideoStudio } from './PromoVideoStudio';

interface OwnerPanelProps {
  config: AppConfig;
  lang: Lang;
  onConfigUpdated: (cfg: AppConfig) => void;
}

interface ChatMsg {
  role: 'owner' | 'assistant';
  text: string;
  changes?: string[];
}

export function OwnerPanel({ config, lang, onConfigUpdated }: OwnerPanelProps) {
  const [subTab, setSubTab] = useState<'queue' | 'ai' | 'video'>('queue');
  const [requests, setRequests] = useState<WalletRequest[]>([]);
  const [stats, setStats] = useState<OwnerStats | null>(null);
  const [filterStatus, setFilterStatus] = useState<'Pending' | 'All'>('Pending');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  // AI App Editor State
  const [command, setCommand] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [chat, setChat] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      text:
        lang === 'ar'
          ? 'مرحباً بك في استوديو التعديل بالذكاء الاصطناعي. اكتب أي أمر لتغيير رقم فودافون كاش أو نسب الفوز أو تشغيل/إيقاف الألعاب أو ألوان التطبيق أو البانر الترويجي.'
          : 'Welcome to the Owner AI App Studio. Send any command to update your Vodafone Cash number, game win rates, toggle games, promo banner copy, or theme colors live.',
    },
  ]);

  // Quick manual form state synced with config
  const [vfNumber, setVfNumber] = useState(config.vodafoneCashNumber);
  const [accentColor, setAccentColor] = useState(config.accentColor);
  const [bannerTitle, setBannerTitle] = useState(config.promoBanner.title);

  useEffect(() => {
    setVfNumber(config.vodafoneCashNumber);
    setAccentColor(config.accentColor);
    setBannerTitle(config.promoBanner.title);
  }, [config]);

  async function loadOverview() {
    setRefreshing(true);
    try {
      const res = await apiRequest<{
        config: AppConfig;
        requests: WalletRequest[];
        stats: OwnerStats;
      }>('/api/owner/overview');
      setRequests(res.requests);
      setStats(res.stats);
      onConfigUpdated(res.config);
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Failed to load owner queue.');
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    void loadOverview();
    const timer = window.setInterval(() => {
      void loadOverview();
    }, 8000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function flash(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  }

  async function handleRequestAction(id: string, action: 'approve' | 'reject') {
    setBusyId(id);
    try {
      await apiRequest(`/api/owner/requests/${id}/action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      flash(`Request ${action === 'approve' ? 'approved' : 'rejected'}.`);
      await loadOverview();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function patchConfig(patch: Record<string, unknown>, label = 'Settings saved.') {
    try {
      const res = await apiRequest<{ config: AppConfig }>('/api/owner/config', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      onConfigUpdated(res.config);
      flash(label);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Save failed.');
    }
  }

  async function sendAiCommand(e: FormEvent) {
    e.preventDefault();
    const text = command.trim();
    if (!text || aiBusy) return;
    setCommand('');
    setChat((prev) => [...prev, { role: 'owner', text }]);
    setAiBusy(true);
    try {
      const res = await apiRequest<{ reply: string; changes: string[]; config: AppConfig }>(
        '/api/owner/ai-edit',
        {
          method: 'POST',
          body: JSON.stringify({ command: text }),
        }
      );
      onConfigUpdated(res.config);
      setChat((prev) => [...prev, { role: 'assistant', text: res.reply, changes: res.changes }]);
    } catch (err) {
      setChat((prev) => [
        ...prev,
        { role: 'assistant', text: err instanceof Error ? err.message : 'AI editor error.' },
      ]);
    } finally {
      setAiBusy(false);
    }
  }

  const shownRequests = requests.filter((r) => filterStatus === 'All' || r.status === 'Pending');

  return (
    <div className="space-y-4">
      {toast && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/35 px-4 py-2.5 text-xs font-semibold text-emerald-300">
          {toast}
        </div>
      )}

      {/* Owner KPI Strip */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5">
            <div className="text-[11px] text-slate-400">Pending Deposits</div>
            <div className="font-mono-num text-xl font-bold text-amber-300 mt-0.5">
              {stats.pendingDepositsCount} · {formatEgp(stats.pendingDepositsVolume)}
            </div>
          </div>
          <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5">
            <div className="text-[11px] text-slate-400">Pending Withdrawals</div>
            <div className="font-mono-num text-xl font-bold text-white mt-0.5">
              {stats.pendingWithdrawalsCount} · {formatEgp(stats.pendingWithdrawalsVolume)}
            </div>
          </div>
          <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5">
            <div className="text-[11px] text-slate-400">Players / Liability</div>
            <div className="font-mono-num text-xl font-bold text-emerald-400 mt-0.5">
              {stats.totalPlayers} · {formatEgp(stats.totalLiabilityEgp)}
            </div>
          </div>
          <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-3.5">
            <div className="text-[11px] text-slate-400">Casino Rounds (Win%)</div>
            <div className="font-mono-num text-xl font-bold text-white mt-0.5">
              {stats.totalRoundsPlayed} (
              {stats.totalRoundsPlayed > 0
                ? Math.round((stats.playerWinsCount / stats.totalRoundsPlayed) * 100)
                : 40}
              %)
            </div>
          </div>
        </div>
      )}

      {/* Owner Sub-Tabs */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0F1923] border border-[#2B3C4D] max-w-xl">
        <button
          type="button"
          onClick={() => setSubTab('queue')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer px-2 ${
            subTab === 'queue' ? 'bg-[#1E2B37] text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          {lang === 'ar' ? 'طلبات المراجعة' : 'Approval Queue'} ({requests.filter((r) => r.status === 'Pending').length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ai')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer px-2 ${
            subTab === 'ai' ? 'bg-[#1E2B37] text-emerald-400' : 'text-slate-400 hover:text-emerald-300'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          {lang === 'ar' ? 'استوديو الذكاء' : 'AI App Studio'}
        </button>
        <button
          type="button"
          onClick={() => setSubTab('video')}
          className={`min-h-[40px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer px-2 ${
            subTab === 'video' ? 'bg-[#1E2B37] text-emerald-400' : 'text-slate-400 hover:text-emerald-300'
          }`}
        >
          <Film className="w-3.5 h-3.5" />
          {lang === 'ar' ? 'فيديو الإعلان' : 'Promo Video'}
        </button>
      </div>

      {subTab === 'video' ? (
        <PromoVideoStudio config={config} lang={lang} />
      ) : subTab === 'queue' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-400">
              Review Vodafone Cash deposits & escrow withdrawals.
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={refreshing}
                onClick={loadOverview}
                className="h-8 px-3 rounded-lg text-xs font-medium border bg-[#0F1923] border-[#2B3C4D] text-slate-300 hover:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                {lang === 'ar' ? 'تحديث' : 'Refresh'}
              </button>
              {(['Pending', 'All'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilterStatus(f)}
                  className={`h-8 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                    filterStatus === f
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#0F1923] border-[#2B3C4D] text-slate-400'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {shownRequests.length === 0 ? (
            <div className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-8 text-center text-xs text-slate-400">
              No {filterStatus === 'Pending' ? 'pending ' : ''}wallet requests right now.
            </div>
          ) : (
            <div className="space-y-2.5">
              {shownRequests.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl bg-[#0F1923] border border-[#2B3C4D] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-bold uppercase ${r.kind === 'deposit' ? 'text-emerald-400' : 'text-amber-300'}`}>
                        {r.kind}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-white font-semibold">{r.userName}</span>
                      <span className="font-mono-num text-slate-400">({r.playerId})</span>
                      <span className="text-slate-500">·</span>
                      <span className="font-semibold text-slate-300">{r.status}</span>
                    </div>
                    <div className="font-mono-num text-lg font-bold text-white">
                      {formatEgp(r.amountEgp)} EGP · <span className="text-sm font-medium text-slate-300">{r.phoneNumber}</span>
                    </div>
                    <div className="text-xs text-slate-400 flex flex-wrap items-center gap-3">
                      <span>Ref: {r.reference}</span>
                      {r.screenshotFile && (
                        <button
                          type="button"
                          onClick={() => setPreviewImg(resolveReceiptUrl(r.screenshotFile))}
                          className="text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          View Screenshot
                        </button>
                      )}
                    </div>
                  </div>

                  {r.status === 'Pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => handleRequestAction(r.id, 'reject')}
                        className="h-10 px-4 rounded-xl bg-red-500/15 border border-red-500/35 text-xs font-semibold text-red-300 hover:bg-red-500/25 flex items-center gap-1.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => handleRequestAction(r.id, 'approve')}
                        className="h-10 px-4 rounded-xl text-xs font-bold text-[#052218] flex items-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: 'var(--pb-accent)' }}
                      >
                        <Check className="w-3.5 h-3.5" />
                        {r.kind === 'deposit' ? 'Approve & Credit' : 'Mark Completed'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Owner-Only AI App Studio + Quick Controls */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* AI Command Chat Box */}
          <div className="lg:col-span-7 rounded-2xl bg-[#0F1923] border border-[#2B3C4D] flex flex-col h-[460px] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#2B3C4D] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-bold text-white">AI Command Editor</span>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {chat.map((m, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed max-w-[90%] ${
                    m.role === 'owner'
                      ? 'ms-auto bg-emerald-500/20 border border-emerald-500/35 text-emerald-100'
                      : 'bg-[#1E2B37] border border-[#2B3C4D] text-slate-200'
                  }`}
                >
                  <div>{m.text}</div>
                  {m.changes && m.changes.length > 0 && (
                    <ul className="mt-2 pt-2 border-t border-[#2B3C4D] space-y-1 text-[11px] text-emerald-300">
                      {m.changes.map((ch, i) => (
                        <li key={i}>• {ch}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
              {aiBusy && (
                <div className="rounded-xl px-3.5 py-2.5 text-xs bg-[#1E2B37] border border-[#2B3C4D] text-slate-400 w-fit">
                  Applying configuration...
                </div>
              )}
            </div>

            <div className="px-3 pt-2 flex gap-1.5 overflow-x-auto">
              {[
                'Change Vodafone number to 01091032654',
                'Set Crash win rate to 42%',
                'Change accent color to #22C55E',
                'Disable Lucky Wheel temporarily',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => setCommand(prompt)}
                  className="h-7 px-2.5 rounded-lg bg-[#1E2B37] border border-[#2B3C4D] text-[11px] text-slate-300 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <form onSubmit={sendAiCommand} className="p-3 flex gap-2">
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                placeholder="Type an edit command in English or Arabic..."
                className="flex-1 h-11 rounded-xl bg-[#1E2B37] border border-[#2B3C4D] px-3.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={aiBusy || !command.trim()}
                className="h-11 px-4 rounded-xl text-[#052218] font-semibold text-xs flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: 'var(--pb-accent)' }}
              >
                <Send className="w-3.5 h-3.5" />
                Run
              </button>
            </form>
          </div>

          {/* Direct Quick Controls */}
          <div className="lg:col-span-5 rounded-2xl bg-[#0F1923] border border-[#2B3C4D] p-4 space-y-4">
            <div className="text-sm font-bold text-white">Quick Live Controls</div>

            <div className="space-y-2">
              <label className="block text-[11px] text-slate-400">Owner Vodafone Cash Number</label>
              <div className="flex gap-2">
                <input
                  type="tel"
                  value={vfNumber}
                  onChange={(e) => setVfNumber(e.target.value)}
                  className="flex-1 h-10 rounded-lg bg-[#1E2B37] border border-[#2B3C4D] px-3 font-mono-num text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => patchConfig({ vodafoneCashNumber: vfNumber }, 'Vodafone Cash number updated.')}
                  className="h-10 px-3 rounded-lg bg-[#1E2B37] border border-emerald-500/40 text-xs font-semibold text-emerald-400 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] text-slate-400">Promo Banner Headline</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={bannerTitle}
                  onChange={(e) => setBannerTitle(e.target.value)}
                  className="flex-1 h-10 rounded-lg bg-[#1E2B37] border border-[#2B3C4D] px-3 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => patchConfig({ promoBanner: { title: bannerTitle } }, 'Banner headline updated.')}
                  className="h-10 px-3 rounded-lg bg-[#1E2B37] border border-emerald-500/40 text-xs font-semibold text-emerald-400 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-[11px] text-slate-400">Primary Accent Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="h-9 w-12 rounded bg-transparent border border-[#2B3C4D] cursor-pointer"
                />
                <input
                  type="text"
                  value={accentColor}
                  onChange={(e) => setAccentColor(e.target.value)}
                  className="flex-1 h-9 rounded-lg bg-[#1E2B37] border border-[#2B3C4D] px-3 font-mono-num text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => patchConfig({ accentColor }, 'Accent color updated.')}
                  className="h-9 px-3 rounded-lg bg-[#1E2B37] border border-emerald-500/40 text-xs font-semibold text-emerald-400 cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-1 border-t border-[#2B3C4D]">
              <div className="text-[11px] text-slate-400">Game Status & Win Rate (%)</div>
              {(['crash', 'mines', 'dice', 'wheel'] as Array<keyof AppConfig['games']>).map((key) => {
                const g = config.games[key];
                return (
                  <div key={key} className="flex items-center justify-between gap-2 text-xs bg-[#1E2B37] rounded-lg px-3 py-2">
                    <span className="font-semibold text-white uppercase w-16">{key}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-slate-400">Win%</span>
                      <input
                        type="number"
                        min={5}
                        max={90}
                        defaultValue={g.winRate}
                        key={`${key}-${g.winRate}`}
                        onBlur={(e) => {
                          const v = Number(e.target.value);
                          if (Number.isFinite(v) && v !== g.winRate) {
                            patchConfig({ games: { [key]: { winRate: v } } }, `${key.toUpperCase()} win rate set to ${v}%.`);
                          }
                        }}
                        className="w-14 h-7 rounded bg-[#0F1923] border border-[#2B3C4D] px-2 font-mono-num text-xs text-white text-center"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        patchConfig({ games: { [key]: { enabled: !g.enabled } } }, `${key.toUpperCase()} ${g.enabled ? 'paused' : 'enabled'}.`)
                      }
                      className={`h-7 px-2.5 rounded font-semibold text-[11px] cursor-pointer ${
                        g.enabled
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-red-500/20 text-red-300'
                      }`}
                    >
                      {g.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Screenshot Lightbox Modal */}
      {previewImg && (
        <div
          onClick={() => setPreviewImg(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <div className="relative max-w-lg w-full rounded-2xl overflow-hidden bg-[#1E2B37] border border-[#2B3C4D] p-3">
            <button
              type="button"
              onClick={() => setPreviewImg(null)}
              className="absolute top-5 end-5 w-9 h-9 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={previewImg} alt="Vodafone Cash Transfer Screenshot" className="w-full max-h-[75vh] object-contain rounded-xl" />
          </div>
        </div>
      )}
    </div>
  );
}
