import { useState } from 'react';
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Lang } from '../types';

interface PWAInstallButtonProps {
  lang: Lang;
  variant?: 'header' | 'card';
}

export function PWAInstallButton({ lang, variant = 'header' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const isAr = lang === 'ar';

  if (variant === 'header') {
    if (isInstalled) return null;
    if (!isInstallable && !isIOS) return null;

    return (
      <>
        <button
          type="button"
          onClick={() => (isInstallable ? void install() : setShowGuide(true))}
          className="h-9 px-2.5 sm:px-3 rounded-xl bg-[#1E2B37] hover:bg-[#253645] border border-emerald-500/40 text-xs font-semibold text-emerald-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          aria-label={isAr ? 'تثبيت التطبيق' : 'Install App'}
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{isAr ? 'تثبيت' : 'Install'}</span>
        </button>

        {showGuide && (
          <InstallGuideModal lang={lang} isIOS={isIOS} onClose={() => setShowGuide(false)} />
        )}
      </>
    );
  }

  // Always-visible card variant inside Settings
  return (
    <>
      <div className="rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="Playbet"
            className="w-11 h-11 rounded-xl shrink-0 border border-emerald-500/30"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm text-white flex items-center gap-1.5">
              <span>{isAr ? 'تطبيق Playbet على هاتفك' : 'Install Playbet App'}</span>
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              {isInstalled
                ? isAr
                  ? 'التطبيق مثبت ويعمل بوضع ملء الشاشة.'
                  : 'Installed and running in standalone app mode.'
                : isAr
                  ? 'أضفه إلى الشاشة الرئيسية لتجربة أسرع بدون شريط المتصفح.'
                  : 'Add to your home screen for instant full-screen launch & offline shell.'}
            </div>
          </div>
        </div>

        {isInstalled ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
            {isAr ? 'مثبت' : 'Installed'}
          </span>
        ) : (
          <button
            type="button"
            onClick={() => (isInstallable ? void install() : setShowGuide(true))}
            className="h-10 px-4 rounded-xl text-xs font-bold text-[#052218] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110 transition-all"
            style={{ backgroundColor: 'var(--pb-accent)' }}
          >
            {isInstallable ? <Download className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
            {isAr ? 'تثبيت التطبيق' : isInstallable ? 'Install Now' : 'How to Install'}
          </button>
        )}
      </div>

      {showGuide && (
        <InstallGuideModal lang={lang} isIOS={isIOS} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
}

function InstallGuideModal({
  lang,
  isIOS,
  onClose,
}: {
  lang: Lang;
  isIOS: boolean;
  onClose: () => void;
}) {
  const isAr = lang === 'ar';
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#1E2B37] border border-[#2B3C4D] p-5 shadow-2xl space-y-4 animate-pb-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img src="/pwa-192x192.png" alt="Playbet" className="w-8 h-8 rounded-lg" />
            <h3 className="font-display text-base font-bold text-white">
              {isAr ? 'تثبيت Playbet' : isIOS ? 'Install on iPhone / iPad' : 'Install Playbet'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-8 w-8 rounded-lg bg-[#16222D] hover:bg-[#2B3C4D] text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isIOS ? (
          <ol className="space-y-2.5 text-sm text-slate-200 list-decimal list-inside">
            <li>
              {isAr ? (
                <>اضغط على زر <strong>المشاركة</strong> <Share className="inline w-3.5 h-3.5 text-emerald-400" /> في شريط Safari.</>
              ) : (
                <>Tap the <strong>Share</strong> <Share className="inline w-3.5 h-3.5 text-emerald-400" /> button in Safari.</>
              )}
            </li>
            <li>
              {isAr ? (
                <>مرر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية</strong>.</>
              ) : (
                <>Scroll down and tap <strong>Add to Home Screen</strong>.</>
              )}
            </li>
            <li>
              {isAr ? (
                <>اضغط <strong>إضافة</strong> وسيظهر التطبيق على جهازك.</>
              ) : (
                <>Tap <strong>Add</strong> to launch Playbet like a native app.</>
              )}
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-sm text-slate-200 list-decimal list-inside">
            <li>
              {isAr
                ? 'افتح الرابط المنشور في Chrome أو Edge.'
                : 'Open the live app link in Chrome or Edge.'}
            </li>
            <li>
              {isAr ? (
                <>افتح قائمة المتصفح (⋮) واختر <strong>تثبيت التطبيق</strong> أو <strong>إضافة إلى الشاشة الرئيسية</strong>.</>
              ) : (
                <>Open the browser menu (⋮) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</>
              )}
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full h-10 rounded-xl font-bold text-xs text-[#052218] cursor-pointer"
          style={{ backgroundColor: 'var(--pb-accent)' }}
        >
          {isAr ? 'حسناً' : 'Got it'}
        </button>
      </div>
    </div>
  );
}
