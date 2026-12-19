import {useEffect, useState} from 'react';
import {AppShell} from './components/AppShell';
import {AuthGate} from './components/AuthGate';
import {SplashScreen} from './components/SplashScreen';
import {ToastHost} from './components/ToastHost';
import {
  getSyncInitialAuthState,
  loadPersistedAuthState,
  logoutConsultant,
  type HydratedAuthState,
} from './db/storage';
import type {AuthSession} from './utils/authLogic';
import {shouldShowLaunchSplash} from './utils/splashLogic';
import {configureNativeStatusBar} from './utils/statusBar';

export default function App() {
  const [auth, setAuth] = useState<HydratedAuthState>(() => getSyncInitialAuthState());
  const [showSplash, setShowSplash] = useState<boolean>(() =>
    typeof window !== 'undefined' ? shouldShowLaunchSplash(window.location.search) : true
  );

  useEffect(() => {
    void configureNativeStatusBar();
    let mounted = true;
    loadPersistedAuthState().then((hydrated) => {
      if (mounted) {
        setAuth(hydrated);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleAccountCreated = () => {
    setAuth((prev) => ({...prev, hasAccount: true}));
  };

  const handleAuthenticated = (session: AuthSession) => {
    setAuth((prev) => ({
      ...prev,
      hasAccount: true,
      session,
    }));
  };

  const handleLogout = async () => {
    await logoutConsultant();
    setAuth((prev) => ({
      ...prev,
      session: null,
    }));
  };

  const handleAccountSynced = (restoredUsername: string) => {
    setAuth((prev) => ({
      ...prev,
      hasAccount: true,
      session: prev.session ? {...prev.session, username: restoredUsername} : prev.session,
    }));
  };

  return (
    <>
      {!auth.session ? (
        <AuthGate
          hasAccount={auth.hasAccount}
          onAccountCreated={handleAccountCreated}
          onAuthenticated={handleAuthenticated}
        />
      ) : (
        <AppShell
          username={auth.session.username}
          onLogout={handleLogout}
          onAccountSynced={handleAccountSynced}
        />
      )}
      {showSplash && <SplashScreen onFinish={() => setShowSplash(false)} />}
      <ToastHost />
    </>
  );
}
