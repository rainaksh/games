import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { RGSEmblem, RGSWordmark } from './RGSBrandLogo';

interface PWAInstallButtonProps {
  compact?: boolean;
  showCardFallback?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  showCardFallback = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (showCardFallback) {
      return (
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5 flex-wrap">
                <span>RAINAKSH GAMING SYSTEM</span>
                <RGSWordmark size="xs" />
                <span>Installed</span>
              </div>
              <div className="text-xs text-slate-600 dark:text-slate-300">
                Running in standalone mode with offline caching active.
              </div>
            </div>
          </div>
        </div>
      );
    }
    return null;
  }

  if (compact) {
    if (isInstallable) {
      return (
        <button
          type="button"
          onClick={() => void install()}
          aria-label="Install RAINAKSH GAMING SYSTEM (RGS) App"
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 px-2.5 py-1.5 text-xs font-bold text-slate-950 shadow-sm transition cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Install App</span>
        </button>
      );
    }

    if (isIOS) {
      return (
        <>
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            aria-label="Install RAINAKSH GAMING SYSTEM (RGS) on iOS"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/80 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-amber-500" />
            <span className="hidden sm:inline">Install</span>
          </button>
          {showGuide && (
            <PWAInstallGuideModal
              isIOS={true}
              onClose={() => setShowGuide(false)}
            />
          )}
        </>
      );
    }

    return null;
  }

  // Full card mode (e.g. inside ProfileView)
  if (!showCardFallback && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-950/90 border border-amber-400/30 flex items-center justify-center shrink-0">
            <RGSEmblem size={28} />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5 flex-wrap">
              <span>Install RAINAKSH GAMING SYSTEM</span>
              <RGSWordmark size="xs" />
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isInstallable
                ? 'One-tap install for faster launches, offline lessons, and full-screen gaming.'
                : isIOS
                  ? 'Add to your iPhone or iPad Home Screen for native full-screen mode.'
                  : 'Use Chrome/Edge menu or Safari Share to install RAINAKSH GAMING SYSTEM (RGS) on your home screen.'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowGuide(true);
            }
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-600 px-4 py-2.5 text-xs font-extrabold text-slate-950 transition cursor-pointer shrink-0 min-h-[44px]"
        >
          <Download className="w-4 h-4" />
          {isInstallable ? 'Install Now' : isIOS ? 'iOS Install Steps' : 'How to Install'}
        </button>
      </div>

      {showGuide && (
        <PWAInstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
};

const PWAInstallGuideModal: React.FC<{
  isIOS: boolean;
  onClose: () => void;
}> = ({ isIOS, onClose }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
    <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-extrabold text-slate-900 dark:text-white inline-flex items-center gap-2">
          <RGSEmblem size={22} />
          {isIOS ? 'Install on iPhone / iPad' : 'Install RAINAKSH GAMING SYSTEM (RGS)'}
        </h3>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close install instructions"
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      {isIOS ? (
        <ol className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
          <li>
            Tap the <strong className="text-slate-900 dark:text-white">Share</strong> button in your Safari toolbar.
          </li>
          <li>
            Scroll down and choose{' '}
            <strong className="text-slate-900 dark:text-white">Add to Home Screen</strong>.
          </li>
          <li>
            Tap <strong className="text-slate-900 dark:text-white">Add</strong> to launch RAINAKSH GAMING SYSTEM (RGS) as a standalone app.
          </li>
        </ol>
      ) : (
        <ol className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
          <li>
            Open your browser menu (Chrome, Edge, or Brave).
          </li>
          <li>
            Select{' '}
            <strong className="text-slate-900 dark:text-white">Install RAINAKSH GAMING SYSTEM (RGS)</strong> or{' '}
            <strong className="text-slate-900 dark:text-white">Add to Home screen</strong>.
          </li>
        </ol>
      )}
      <button
        type="button"
        onClick={onClose}
        className="mt-5 w-full rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 py-2.5 text-sm font-bold text-white transition cursor-pointer"
      >
        Got it
      </button>
    </div>
  </div>
);

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached typing &amp; profile ready</span>
    </div>
  );
};
