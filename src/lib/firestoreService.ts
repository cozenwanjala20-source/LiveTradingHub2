import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  AdminAuditLog,
  Currency,
  DepositRecord,
  LedgerEntry,
  MarketType,
  NotificationItem,
  PlatformConfig,
  SupportTicket,
  TradingBot,
  TradingPosition,
  UserProfile,
  WalletAccount,
  WithdrawalRecord,
} from '../types/index.ts';
import { generateReference } from '../types/index.ts';

const ALL_CURRENCIES: Currency[] = ['KES', 'USD', 'USDT', 'BTC', 'ETH'];
const DEFAULT_DEMO_USD_MINOR = 1000000; // $10,000.00 virtual demo capital

export async function ensureUserInitialized(user: User): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const now = serverTimestamp();
    const profile: UserProfile = {
      uid: user.uid,
      email: user.email || 'user@livemarkethub.com',
      fullName: (user.displayName || user.email?.split('@')[0] || 'Trader').slice(0, 120),
      phone: '',
      countryCode: 'KE',
      kycStatus: 'unverified',
      twoFactorEnabled: false,
      emailVerified: Boolean(user.emailVerified),
      phoneVerified: false,
      liveModeConfirmed: false,
      accountStatus: 'active',
      demoCapitalMinor: DEFAULT_DEMO_USD_MINOR,
      role: 'user',
      createdAt: now,
      updatedAt: now,
    };

    const batch = writeBatch(db);
    batch.set(ref, profile);

    // Initialize strictly separated real wallet accounts at zero (never fake real money!)
    for (const currency of ALL_CURRENCIES) {
      batch.set(doc(db, 'wallets', user.uid, 'accounts', currency), {
        userId: user.uid,
        currency,
        availableMinor: 0,
        pendingDepositMinor: 0,
        pendingWithdrawalMinor: 0,
        allocatedMinor: 0,
        isDemo: false,
        updatedAt: now,
      });
    }

    // Initialize strictly separated virtual demo account with $10,000.00 virtual USD
    batch.set(doc(db, 'wallets', user.uid, 'demoAccounts', 'USD'), {
      userId: user.uid,
      currency: 'USD',
      availableMinor: DEFAULT_DEMO_USD_MINOR,
      pendingDepositMinor: 0,
      pendingWithdrawalMinor: 0,
      allocatedMinor: 0,
      isDemo: true,
      updatedAt: now,
    });

    const ledgerId = `ld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    batch.set(doc(db, 'ledger', ledgerId), {
      userId: user.uid,
      reference: generateReference('DEMO'),
      debitAccount: 'system:demo_treasury',
      creditAccount: `demo:${user.uid}:USD`,
      currency: 'USD',
      amountMinor: DEFAULT_DEMO_USD_MINOR,
      entryType: 'demo_reset',
      mode: 'demo',
      description: 'Initial virtual demo trading capital allocation',
      createdAt: now,
    });

    const notifId = `nf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    batch.set(doc(db, 'notifications', notifId), {
      userId: user.uid,
      title: 'Welcome to LiveMarketHub',
      message: 'Your $10,000 virtual demo account is ready. Real wallet balances remain zero until verified deposits clear.',
      category: 'system',
      read: false,
      createdAt: now,
    });

    await batch.commit();
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function loadUserDashboardData(uid: string, isAdmin: boolean) {
  try {
    const [realWalletsSnap, demoWalletsSnap, ledgerSnap, depositsSnap, withdrawalsSnap, posSnap, botsSnap, ticketsSnap, notifSnap, cfgSnap] =
      await Promise.all([
        getDocs(collection(db, 'wallets', uid, 'accounts')),
        getDocs(collection(db, 'wallets', uid, 'demoAccounts')),
        getDocs(query(collection(db, 'ledger'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(60))),
        getDocs(query(collection(db, 'deposits'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(40))),
        getDocs(query(collection(db, 'withdrawals'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(40))),
        getDocs(query(collection(db, 'positions'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(60))),
        getDocs(query(collection(db, 'bots'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(query(collection(db, 'tickets'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(30))),
        getDocs(query(collection(db, 'notifications'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(30))),
        getDoc(doc(db, 'platformConfig', 'default')).catch(() => null),
      ]);

    const realWallets = realWalletsSnap.docs.map((d) => d.data() as WalletAccount);
    const demoWallets = demoWalletsSnap.docs.map((d) => d.data() as WalletAccount);
    const ledger = ledgerSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LedgerEntry, 'id'>) }));
    const deposits = depositsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DepositRecord, 'id'>) }));
    const withdrawals = withdrawalsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRecord, 'id'>) }));
    const positions = posSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TradingPosition, 'id'>) }));
    const bots = botsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TradingBot, 'id'>) }));
    const tickets = ticketsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }));
    const notifications = notifSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }));
    const platformConfig = cfgSnap && cfgSnap.exists() ? (cfgSnap.data() as PlatformConfig) : null;

    let adminData: {
      users: UserProfile[];
      deposits: DepositRecord[];
      withdrawals: WithdrawalRecord[];
      positions: TradingPosition[];
      tickets: SupportTicket[];
      logs: AdminAuditLog[];
    } | null = null;

    if (isAdmin) {
      const [uSnap, dSnap, wSnap, pSnap, tSnap, lSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(50))),
        getDocs(query(collection(db, 'deposits'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'withdrawals'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'positions'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'tickets'), orderBy('createdAt', 'desc'), limit(50))),
        getDocs(query(collection(db, 'adminLogs'), orderBy('createdAt', 'desc'), limit(50))),
      ]);
      adminData = {
        users: uSnap.docs.map((d) => d.data() as UserProfile),
        deposits: dSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DepositRecord, 'id'>) })),
        withdrawals: wSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WithdrawalRecord, 'id'>) })),
        positions: pSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TradingPosition, 'id'>) })),
        tickets: tSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) })),
        logs: lSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminAuditLog, 'id'>) })),
      };
    }

    return {
      realWallets,
      demoWallets,
      ledger,
      deposits,
      withdrawals,
      positions,
      bots,
      tickets,
      notifications,
      platformConfig,
      adminData,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `dashboard/${uid}`);
  }
}

export async function openDemoPosition(params: {
  uid: string;
  market: MarketType;
  symbol: string;
  side: 'BUY' | 'SELL';
  marginMinor: number; // USD cents reserved
  quantityScaled: number;
  entryPriceScaled: number;
  stopLossScaled: number;
  takeProfitScaled: number;
  availableDemoMinor: number;
  allocatedDemoMinor: number;
}) {
  const posId = `pos_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const ledgerId = `ld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const notifId = `nf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'positions', posId), {
      userId: params.uid,
      mode: 'demo',
      market: params.market,
      symbol: params.symbol,
      side: params.side,
      quantityScaled: params.quantityScaled,
      entryPriceScaled: params.entryPriceScaled,
      stopLossScaled: params.stopLossScaled,
      takeProfitScaled: params.takeProfitScaled,
      realizedPnlMinor: 0,
      status: 'open',
      createdAt: now,
      updatedAt: now,
    });
    batch.update(doc(db, 'wallets', params.uid, 'demoAccounts', 'USD'), {
      availableMinor: Math.max(0, params.availableDemoMinor - params.marginMinor),
      allocatedMinor: params.allocatedDemoMinor + params.marginMinor,
      updatedAt: now,
    });
    batch.set(doc(db, 'ledger', ledgerId), {
      userId: params.uid,
      reference: generateReference('TRD'),
      debitAccount: `demo:${params.uid}:USD`,
      creditAccount: `demo_margin:${posId}`,
      currency: 'USD',
      amountMinor: params.marginMinor,
      entryType: 'trade_allocation',
      mode: 'demo',
      description: `Demo ${params.side} ${params.symbol} margin allocation`,
      createdAt: now,
    });
    batch.set(doc(db, 'notifications', notifId), {
      userId: params.uid,
      title: `Demo ${params.side} Opened`,
      message: `${params.symbol} position created in virtual Demo Mode.`,
      category: 'trade',
      read: false,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `positions/${posId}`);
  }
}

export async function closeDemoPosition(params: {
  uid: string;
  position: TradingPosition;
  exitPriceScaled: number;
  realizedPnlMinor: number;
  marginReleasedMinor: number;
  availableDemoMinor: number;
  allocatedDemoMinor: number;
}) {
  const now = serverTimestamp();
  const ledgerId = `ld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const newAvail = Math.max(0, params.availableDemoMinor + params.marginReleasedMinor + params.realizedPnlMinor);
  const newAlloc = Math.max(0, params.allocatedDemoMinor - params.marginReleasedMinor);
  const entryType = params.realizedPnlMinor >= 0 ? 'trade_profit' : 'trade_loss';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'positions', params.position.id), {
      status: 'closed',
      exitPriceScaled: params.exitPriceScaled,
      realizedPnlMinor: params.realizedPnlMinor,
      updatedAt: now,
    });
    batch.update(doc(db, 'wallets', params.uid, 'demoAccounts', 'USD'), {
      availableMinor: newAvail,
      allocatedMinor: newAlloc,
      updatedAt: now,
    });
    batch.set(doc(db, 'ledger', ledgerId), {
      userId: params.uid,
      reference: generateReference('CLS'),
      debitAccount: params.realizedPnlMinor >= 0 ? `demo_pnl:${params.position.symbol}` : `demo:${params.uid}:USD`,
      creditAccount: params.realizedPnlMinor >= 0 ? `demo:${params.uid}:USD` : `demo_pnl:${params.position.symbol}`,
      currency: 'USD',
      amountMinor: Math.max(1, Math.abs(params.realizedPnlMinor) || params.marginReleasedMinor),
      entryType,
      mode: 'demo',
      description: `Closed Demo ${params.position.side} ${params.position.symbol}`,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `positions/${params.position.id}`);
  }
}

export async function resetDemoCapital(uid: string, amountMinor: number) {
  const now = serverTimestamp();
  const ledgerId = `ld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'wallets', uid, 'demoAccounts', 'USD'), {
      availableMinor: amountMinor,
      allocatedMinor: 0,
      updatedAt: now,
    });
    batch.update(doc(db, 'users', uid), {
      demoCapitalMinor: amountMinor,
      updatedAt: now,
    });
    batch.set(doc(db, 'ledger', ledgerId), {
      userId: uid,
      reference: generateReference('RST'),
      debitAccount: 'system:demo_treasury',
      creditAccount: `demo:${uid}:USD`,
      currency: 'USD',
      amountMinor,
      entryType: 'demo_reset',
      mode: 'demo',
      description: 'Virtual demo capital reset by user',
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wallets/${uid}/demoAccounts/USD`);
  }
}

export async function createDepositRequest(params: Omit<DepositRecord, 'id' | 'createdAt' | 'updatedAt'>) {
  const id = `dep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const ledgerId = `ld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = serverTimestamp();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'deposits', id), {
      ...params,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'ledger', ledgerId), {
      userId: params.userId,
      reference: params.providerRef,
      debitAccount: `external:${params.method}`,
      creditAccount: `pending_deposits:${params.userId}:${params.currency}`,
      currency: params.currency,
      amountMinor: params.amountMinor,
      entryType: 'deposit',
      mode: 'live',
      description: `${params.method.toUpperCase()} deposit request (${params.status})`,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `deposits/${id}`);
  }
}

export async function cancelDepositRequest(id: string) {
  try {
    await updateDoc(doc(db, 'deposits', id), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `deposits/${id}`);
  }
}

export async function attachCryptoTxHash(id: string, txHash: string) {
  try {
    await updateDoc(doc(db, 'deposits', id), {
      txHash: txHash.trim().slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `deposits/${id}`);
  }
}

export async function createWithdrawalRequest(params: Omit<WithdrawalRecord, 'id' | 'createdAt' | 'updatedAt'>) {
  const id = `wdr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const ledgerId = `ld_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = serverTimestamp();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'withdrawals', id), {
      ...params,
      createdAt: now,
      updatedAt: now,
    });
    batch.set(doc(db, 'ledger', ledgerId), {
      userId: params.userId,
      reference: params.providerRef,
      debitAccount: `wallet:${params.userId}:${params.currency}`,
      creditAccount: `pending_withdrawals:${params.method}`,
      currency: params.currency,
      amountMinor: params.amountMinor,
      entryType: 'withdrawal',
      mode: 'live',
      description: `${params.method.toUpperCase()} withdrawal request awaiting review`,
      createdAt: now,
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `withdrawals/${id}`);
  }
}

export async function createBotRecord(params: Omit<TradingBot, 'id' | 'totalTrades' | 'realizedPnlMinor' | 'createdAt' | 'updatedAt'>) {
  const id = `bot_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'bots', id), {
      ...params,
      totalTrades: 0,
      realizedPnlMinor: 0,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bots/${id}`);
  }
}

export async function toggleBotStatus(id: string, nextStatus: 'active' | 'paused') {
  try {
    await updateDoc(doc(db, 'bots', id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `bots/${id}`);
  }
}

export async function deleteBotRecord(id: string) {
  try {
    await deleteDoc(doc(db, 'bots', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `bots/${id}`);
  }
}

export async function updateProfileSettings(
  uid: string,
  updates: Partial<Pick<UserProfile, 'fullName' | 'phone' | 'countryCode' | 'twoFactorEnabled' | 'liveModeConfirmed' | 'kycStatus'>>
) {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createSupportTicket(params: {
  uid: string;
  subject: string;
  category: 'trading' | 'payment' | 'account' | 'technical';
  referenceId: string;
  message: string;
}) {
  const id = `tkt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'tickets', id), {
      userId: params.uid,
      subject: params.subject.trim().slice(0, 120),
      category: params.category,
      referenceId: params.referenceId.trim().slice(0, 80),
      message: params.message.trim().slice(0, 1500),
      status: 'open',
      adminReply: '',
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `tickets/${id}`);
  }
}

export async function markNotificationRead(id: string) {
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${id}`);
  }
}

// ---- Admin Actions (all append immutable audit log) ----
export async function logAdminAction(adminUid: string, action: string, targetType: string, targetId: string, details: string) {
  const id = `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'adminLogs', id), {
      adminUid,
      action: action.slice(0, 80),
      targetType: targetType.slice(0, 40),
      targetId: targetId.slice(0, 128),
      details: details.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `adminLogs/${id}`);
  }
}

export async function adminUpdateUser(adminUid: string, targetUid: string, updates: { accountStatus?: 'active' | 'suspended'; kycStatus?: 'unverified' | 'pending' | 'verified' | 'rejected' }) {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, 'user_update', 'user', targetUid, `Updated ${JSON.stringify(updates)}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function adminReviewWithdrawal(adminUid: string, id: string, status: 'processing' | 'rejected') {
  try {
    await updateDoc(doc(db, 'withdrawals', id), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, 'withdrawal_review', 'withdrawal', id, `Status moved to ${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `withdrawals/${id}`);
  }
}

export async function adminReplyTicket(adminUid: string, id: string, reply: string, status: 'in_progress' | 'resolved' | 'closed') {
  try {
    await updateDoc(doc(db, 'tickets', id), {
      adminReply: reply.trim().slice(0, 1500),
      status,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, 'ticket_reply', 'ticket', id, `Replied and set status=${status}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tickets/${id}`);
  }
}

export async function adminSavePlatformConfig(adminUid: string, cfg: Omit<PlatformConfig, 'updatedAt'>) {
  try {
    await setDoc(doc(db, 'platformConfig', 'default'), {
      ...cfg,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(adminUid, 'config_update', 'platformConfig', 'default', `tradingPaused=${cfg.tradingPaused}, maxLev=${cfg.maxLeverage}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformConfig/default');
  }
}
