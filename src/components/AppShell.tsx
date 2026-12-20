import React, {useLayoutEffect, useRef, useState} from 'react';
import {ArrowLeft, CalendarPlus, History, Home, Package, Settings, WifiOff} from 'lucide-react';
import {useBackNavigationLayer} from '../hooks/useBackNavigationLayer';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {MAIN_TABS, type MainTab} from '../types/navigation';
import type {ProductImportCategory} from '../utils/productImportLogic';
import {scrollElementAndWindowToTop} from '../utils/scrollTop';
import {ContactsPage} from './contacts/ContactsPage';
import {HistoryTab} from './tabs/HistoryTab';
import {HomeTab} from './tabs/HomeTab';
import type {ImportLandingState} from './products/SavedCatalogSection';
import {ProductsTab} from './tabs/ProductsTab';
import {ScheduleTab} from './tabs/ScheduleTab';
import {SettingsTab} from './tabs/SettingsTab';

interface AppShellProps {
  username: string;
  onLogout: () => Promise<void>;
  onAccountSynced?: (restoredUsername: string) => void;
}

const TAB_ICONS: Record<MainTab, React.ComponentType<{className?: string}>> = {
  home: Home,
  products: Package,
  schedule: CalendarPlus,
  history: History,
  settings: Settings,
};

const HEADER_TITLES: Record<MainTab, string> = {
  home: 'Siddhivinayak Agri Consultancy',
  products: 'Products',
  schedule: 'Schedule',
  history: 'History',
  settings: 'Settings',
};

export const AppShell: React.FC<AppShellProps> = ({
  username,
  onLogout,
  onAccountSynced,
}) => {
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [showContactsPage, setShowContactsPage] = useState(false);
  const [importLanding, setImportLanding] = useState<ImportLandingState | null>(null);
  const [tabScrollSignal, setTabScrollSignal] = useState(0);
  const mainRef = useRef<HTMLElement | null>(null);
  const isOnline = useOnlineStatus();

  const handleTabSelect = (tab: MainTab) => {
    if (tab !== 'home') {
      setImportLanding(null);
    }
    setShowContactsPage(false);
    setActiveTab(tab);
    setTabScrollSignal((prev) => prev + 1);
  };

  const handleOpenContacts = () => {
    setActiveTab('home');
    setShowContactsPage(true);
    setTabScrollSignal((prev) => prev + 1);
  };

  const handleCloseContacts = () => {
    setShowContactsPage(false);
    setTabScrollSignal((prev) => prev + 1);
  };

  useLayoutEffect(() => {
    if (tabScrollSignal === 0) return;
    scrollElementAndWindowToTop(mainRef.current);
  }, [tabScrollSignal]);

  useBackNavigationLayer(activeTab !== 'home', () => handleTabSelect('home'));
  useBackNavigationLayer(activeTab === 'home' && showContactsPage, handleCloseContacts);

  const handleProductImportCompleted = (result: {
    category: ProductImportCategory;
    message: string;
  }) => {
    setImportLanding({
      category: result.category,
      message: result.message,
      token: Date.now(),
    });
    setShowContactsPage(false);
    setActiveTab('home');
  };

  return (
    <div className="min-h-dvh w-full bg-[#FFF8EC] text-[#2B2118] md:flex">
      {/* Desktop Sidebar Navigation — Exact 5 Tabs */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:sticky md:top-0 md:h-dvh bg-[#5C0A1E] border-r-2 border-[#C9A227] text-[#FFF8EC] pt-safe pb-safe"
      >
        <div className="flex h-14 items-center justify-center border-b-2 border-[#C9A227] px-4">
          <span className="font-display text-sm font-bold tracking-wide text-[#E8D5A3] truncate">
            SAC Workspace
          </span>
        </div>

        <nav className="flex-1 space-y-1.5 p-3">
          {MAIN_TABS.map((tab) => {
            const Icon = TAB_ICONS[tab.id];
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabSelect(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#C9A227] text-[#2B2118] shadow-sm'
                    : 'text-[#FFF8EC]/90 hover:bg-[#FFFFFF]/10 hover:text-[#FFF8EC]'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#C9A227]/40 px-4 py-3 text-xs text-[#E8D5A3]/90 truncate">
          Signed in: {username}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header
          data-testid="app-header"
          className="sticky top-0 z-30 w-full bg-[#5C0A1E] border-b-2 border-[#C9A227] pt-safe px-safe-only shadow-sm"
        >
          <div className="flex h-14 w-full items-center justify-between px-3 sm:px-4">
            {activeTab === 'home' && showContactsPage ? (
              <button
                type="button"
                onClick={handleCloseContacts}
                aria-label="Back to Home"
                data-testid="contacts-back-button"
                className="inline-flex min-h-[40px] min-w-[64px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs sm:text-sm font-semibold text-[#FFF8EC] transition-colors hover:bg-[#FFFFFF]/10"
              >
                <ArrowLeft className="h-4 w-4 shrink-0 text-[#E8D5A3]" />
                <span>Back</span>
              </button>
            ) : (
              <div className="w-16 shrink-0" aria-hidden="true" />
            )}

            <h1 className="min-w-0 flex-1 font-display text-base sm:text-lg font-bold text-center text-[#FFF8EC] tracking-tight truncate">
              {activeTab === 'home' && showContactsPage
                ? 'Farmer Contacts'
                : HEADER_TITLES[activeTab]}
            </h1>

            <div className="w-16 shrink-0" aria-hidden="true" />
          </div>
        </header>

        <main
          ref={mainRef}
          className="mx-auto w-full max-w-5xl flex-1 py-4 md:py-6 main-pb-safe md:pb-10 px-safe-only"
        >
          {!isOnline && (
            <div
              role="status"
              data-testid="offline-mode-banner"
              className="mx-4 mb-3 flex items-center gap-2.5 rounded-xl border border-[#C9A227] bg-[#0B3D2E] px-4 py-2.5 text-xs sm:text-sm font-medium text-[#FFF8EC] shadow-sm"
            >
              <WifiOff className="h-4 w-4 shrink-0 text-[#E8D5A3]" />
              <span>Offline Mode — All features and IndexedDB storage are active without internet.</span>
            </div>
          )}
          {activeTab === 'home' && showContactsPage && <ContactsPage />}
          {activeTab === 'home' && !showContactsPage && (
            <HomeTab
              username={username}
              onNavigate={handleTabSelect}
              onOpenContacts={handleOpenContacts}
              importLanding={importLanding}
              onDismissImportLanding={() => setImportLanding(null)}
              onProductImportCompleted={handleProductImportCompleted}
            />
          )}
          {activeTab === 'products' && <ProductsTab />}
          {activeTab === 'schedule' && <ScheduleTab />}
          {activeTab === 'history' && <HistoryTab />}
          {activeTab === 'settings' && (
            <SettingsTab
              username={username}
              onLogout={onLogout}
              onAccountSynced={onAccountSynced}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar — Exact 5 Tabs */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FFFFFF] border-t-2 border-[#E8D5A3] pb-safe px-safe-only shadow-sm"
      >
        <div className="grid h-16 grid-cols-5">
          {MAIN_TABS.map((tab) => {
            const Icon = TAB_ICONS[tab.id];
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabSelect(tab.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                  isActive
                    ? 'text-[#5C0A1E] font-bold'
                    : 'text-[#2B2118]/65 font-medium hover:text-[#5C0A1E]'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-2 right-2 h-0.5 rounded-full bg-[#C9A227]"
                  />
                )}
                <Icon className="h-5 w-5 shrink-0" />
                <span className="text-[11px] leading-tight whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
