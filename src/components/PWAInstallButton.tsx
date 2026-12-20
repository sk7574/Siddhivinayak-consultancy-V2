import React, {useState} from 'react';
import {CheckCircle2, Download, Smartphone} from 'lucide-react';
import {useBackNavigationLayer} from '../hooks/useBackNavigationLayer';
import {usePWAInstall} from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useBackNavigationLayer(showIOSGuide, () => setShowIOSGuide(false));

  if (isInstalled) {
    return (
      <div
        data-testid="pwa-installed-badge"
        className="flex items-center gap-2 text-sm font-medium text-[#0B3D2E]"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        <span>Installed as offline app</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-sm font-semibold text-[#FFF8EC] transition-colors hover:bg-[#0B3D2E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#C9A227] bg-[#FFF8EC] px-4 py-2.5 text-sm font-semibold text-[#5C0A1E] transition-colors hover:bg-[#E8D5A3]/40 whitespace-nowrap shrink-0"
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span>Install on iPhone / iPad</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 modal-safe"
          >
            <div className="w-full max-w-sm rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-6 shadow-xl">
              <h3 id="ios-install-title" className="font-display text-lg font-bold text-[#5C0A1E]">
                Install on iPhone / iPad
              </h3>
              <ol className="mt-3 space-y-2 text-sm text-[#2B2118]">
                <li>1. Tap the Share button in Safari&apos;s toolbar.</li>
                <li>2. Scroll down and tap Add to Home Screen.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-xl bg-[#5C0A1E] px-4 py-2.5 text-sm font-semibold text-[#FFF8EC] hover:bg-[#5C0A1E]/90"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="space-y-1.5 text-sm text-[#2B2118]/80">
      <p>
        Ready to install on mobile home screen and PC:
      </p>
      <p className="text-xs text-[#2B2118]/70">
        On Android Chrome tap menu → <span className="font-semibold text-[#5C0A1E]">Add to Home screen / Install app</span>. On PC Chrome or Edge click the <span className="font-semibold text-[#5C0A1E]">Install</span> icon in the address bar.
      </p>
    </div>
  );
};
