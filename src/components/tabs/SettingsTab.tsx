import React, {useEffect, useState} from 'react';
import {LogOut, Shield, Smartphone} from 'lucide-react';
import {getFallbackAppVersion, resolveAppVersion} from '../../utils/appVersion';
import {PWAInstallButton} from '../PWAInstallButton';
import {BackupManager} from '../settings/BackupManager';
import {ScheduleFontSettingCard} from '../settings/ScheduleFontSettingCard';
import {TemplateManager} from '../settings/TemplateManager';

interface SettingsTabProps {
  username: string;
  onLogout: () => Promise<void>;
  onAccountSynced?: (restoredUsername: string) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  username,
  onLogout,
  onAccountSynced,
}) => {
  const [templateSyncKey, setTemplateSyncKey] = useState(0);
  const [appVersion, setAppVersion] = useState<string>(() => getFallbackAppVersion());

  useEffect(() => {
    let active = true;
    void resolveAppVersion().then((resolved) => {
      if (active) {
        setAppVersion(resolved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleBackupRestored = (restoredUsername: string | null) => {
    setTemplateSyncKey((prev) => prev + 1);
    if (restoredUsername) {
      onAccountSynced?.(restoredUsername);
    }
  };

  return (
    <div className="px-4 space-y-3">
      <ScheduleFontSettingCard key={`font-${templateSyncKey}`} />

      <TemplateManager key={templateSyncKey} />

      <BackupManager onBackupRestored={handleBackupRestored} />

      <section className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#5C0A1E] text-[#E8D5A3]">
            <Shield className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#5C0A1E]">Consultant Account</h2>
            <p className="text-sm text-[#2B2118]/75">Signed in as {username}</p>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-[#2B2118]/80">
          Your session remains logged in permanently across refreshes, app restarts, and offline
          usage until you tap Logout below.
        </p>
        <div className="mt-5">
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#5C0A1E] px-5 py-2.5 text-sm font-semibold text-[#FFF8EC] transition-colors hover:bg-[#5C0A1E]/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C9A227] whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-[#E8D5A3] bg-[#FFFFFF] p-6 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0B3D2E] text-[#E8D5A3]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h3 className="font-display text-lg font-bold text-[#5C0A1E]">Offline App Install</h3>
            <p className="text-xs text-[#2B2118]/70">Installable Progressive Web App</p>
          </div>
        </div>
        <div className="mt-4">
          <PWAInstallButton />
        </div>
      </section>

      <p
        data-testid="app-version-label"
        className="pt-1 pb-2 text-center text-xs font-medium text-[#2B2118]/60"
      >
        Version {appVersion}
      </p>
    </div>
  );
};
