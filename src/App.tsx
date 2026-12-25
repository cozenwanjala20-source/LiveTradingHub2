import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, isAdminUser, logOut, signInWithGoogle, testConnection } from './lib/firebase.ts';
import { ensureUserInitialized, loadUserDashboardData } from './lib/firestoreService.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { Dashboard } from './components/Dashboard.tsx';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import CookieConsent from "./components/CookieConsent/CookieContent.tsx";
import type {
  AdminAuditLog,
  DepositRecord,
  LedgerEntry,
  MarketQuote,
  NotificationItem,
  PlatformConfig,
  ProvidersStatus,
  SignalReport,
  SupportTicket,
  TradingBot,
  TradingPosition,
  UserProfile,
  WalletAccount,
  WithdrawalRecord,
} from './types/index.ts';

function AppInner() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [view, setView] = useState<'landing' | 'dashboard'>('landing');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    const saved = window.localStorage.getItem('livemarkethub-theme');
    return saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  const [forex, setForex] = useState<MarketQuote[]>([]);
  const [crypto, setCrypto] = useState<MarketQuote[]>([]);
  const [signals, setSignals] = useState<SignalReport[]>([]);
  const [providers, setProviders] = useState<ProvidersStatus | null>(null);

  const [realWallets, setRealWallets] = useState<WalletAccount[]>([]);
  const [demoWallets, setDemoWallets] = useState<WalletAccount[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRecord[]>([]);
  const [positions, setPositions] = useState<TradingPosition[]>([]);
  const [bots, setBots] = useState<TradingBot[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfig | null>(null);
  const [adminData, setAdminData] = useState<{
    users: UserProfile[];
    deposits: DepositRecord[];
    withdrawals: WithdrawalRecord[];
    positions: TradingPosition[];
    tickets: SupportTicket[];
    logs: AdminAuditLog[];
  } | null>(null);

  const loadMarketsAndSignals = useCallback(async () => {
    try {
      const [mRes, sRes, pRes] = await Promise.all([
        fetch('/api/markets/all'),
        fetch('/api/signals'),
        fetch('/api/providers/status'),
      ]);
      if (mRes.ok) {
        const m = (await mRes.json()) as { forex: MarketQuote[]; crypto: MarketQuote[] };
        setForex(m.forex || []);
        setCrypto(m.crypto || []);
      }
      if (sRes.ok) {
        const s = (await sRes.json()) as { signals: SignalReport[] };
        setSignals(s.signals || []);
      }
      if (pRes.ok) {
        setProviders((await pRes.json()) as ProvidersStatus);
      }
    } catch (err) {
      console.error('Market feed fetch error:', err);
    }
  }, []);

  useEffect(() => {
    testConnection();
    loadMarketsAndSignals();
    const timer = window.setInterval(loadMarketsAndSignals, 30000);
    return () => window.clearInterval(timer);
  }, [loadMarketsAndSignals]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    window.localStorage.setItem('livemarkethub-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  const refreshAccountData = useCallback(async (activeUser?: User | null) => {
    const u = activeUser ?? user;
    if (!u) return;
    const p = await ensureUserInitialized(u);
    setProfile(p);
    const admin = isAdminUser(u);
    const data = await loadUserDashboardData(u.uid, admin);
    setRealWallets(data.realWallets);
    setDemoWallets(data.demoWallets);
    setLedger(data.ledger);
    setDeposits(data.deposits);
    setWithdrawals(data.withdrawals);
    setPositions(data.positions);
    setBots(data.bots);
    setTickets(data.tickets);
    setNotifications(data.notifications);
    setPlatformConfig(data.platformConfig);
    setAdminData(data.adminData);
  }, [user]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        try {
          await refreshAccountData(u);
          setView('dashboard');
        } catch (err) {
          console.error('Account sync error:', err);
          setAuthError(err instanceof Error ? err.message : 'Signed in, but account setup failed. Please try again.');
        }
      } else {
        setProfile(null);
        setView('landing');
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const cred = await signInWithGoogle();
      if (cred?.user) {
        await refreshAccountData(cred.user);
        setView('dashboard');
      }
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
          ? err.code
          : '';
      setAuthError(
        code === 'auth/unauthorized-domain'
          ? 'This site is not authorized for Google sign-in. Add its hostname to Firebase Authentication’s authorized domains.'
          : code === 'auth/operation-not-allowed'
            ? 'Google sign-in is disabled for this Firebase project. Enable the Google provider in Firebase Authentication.'
            : code === 'auth/network-request-failed'
              ? 'Could not reach Firebase Authentication. Check your connection and try again.'
          : err instanceof Error
            ? err.message
            : 'Google sign-in failed. Please try again.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setView('landing');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F5F5] flex items-center justify-center text-sm font-medium text-slate-700 dark:bg-[#09090b] dark:text-zinc-300">
        <div className="flex items-center gap-3">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" />
          Loading LiveMarketHub
        </div>
      </div>
    );
  }

  return (
    <>
      {authError && (
        <div className="fixed top-4 right-4 z-50 max-w-sm rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 shadow-md">
          <div className="flex items-start justify-between gap-3">
            <span>{authError}</span>
            <button type="button" onClick={() => setAuthError(null)} className="font-medium text-red-700 hover:text-red-900 cursor-pointer">
              Dismiss
            </button>
          </div>
        </div>
      )}

      {view === 'dashboard' && user && profile ? (
        <Dashboard
          user={user}
          profile={profile}
          isAdmin={isAdminUser(user)}
          forex={forex}
          crypto={crypto}
          signals={signals}
          providers={providers}
          realWallets={realWallets}
          demoWallets={demoWallets}
          ledger={ledger}
          deposits={deposits}
          withdrawals={withdrawals}
          positions={positions}
          bots={bots}
          tickets={tickets}
          notifications={notifications}
          platformConfig={platformConfig}
          adminData={adminData}
          onRefresh={() => refreshAccountData(user)}
          onSignOut={handleSignOut}
          onGoLanding={() => setView('landing')}
          isDark={isDark}
          onToggleTheme={() => setIsDark((current) => !current)}
        />
      ) : (
        <LandingPage
          forex={forex}
          crypto={crypto}
          signals={signals}
          isSignedIn={Boolean(user && profile)}
          authBusy={authBusy}
          onEnterApp={() => setView('dashboard')}
          onSignIn={handleSignIn}
          isDark={isDark}
          onToggleTheme={() => setIsDark((current) => !current)}
        />
      )}

      <OfflineIndicator />
      <CookieConsent />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
