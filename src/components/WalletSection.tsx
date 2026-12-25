import { useState } from 'react';
import { QrCode, ArrowDownToLine, ArrowUpFromLine, Download, ShieldAlert, CheckCircle2, XCircle } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import type {
  Currency,
  DepositRecord,
  LedgerEntry,
  PlatformConfig,
  ProvidersStatus,
  WalletAccount,
  WithdrawalRecord,
} from '../types/index.ts';
import { formatMinorUnits, formatTimestamp, generateReference, toMinorUnits } from '../types/index.ts';
import {
  attachCryptoTxHash,
  cancelDepositRequest,
  createDepositRequest,
  createWithdrawalRequest,
  resetDemoCapital,
} from '../lib/firestoreService.ts';

interface WalletSectionProps {
  mode: 'wallet' | 'deposit' | 'withdraw' | 'transactions';
  uid: string;
  realWallets: WalletAccount[];
  demoWallets: WalletAccount[];
  ledger: LedgerEntry[];
  deposits: DepositRecord[];
  withdrawals: WithdrawalRecord[];
  providers: ProvidersStatus | null;
  platformConfig: PlatformConfig | null;
  twoFactorEnabled: boolean;
  defaultPhone: string;
  onRefresh: () => Promise<void>;
}

const CURRENCIES: Currency[] = ['KES', 'USD', 'USDT', 'BTC', 'ETH'];
const CRYPTO_NETWORKS: Record<'USDT' | 'BTC' | 'ETH', string[]> = {
  USDT: ['TRC20', 'ERC20', 'BEP20'],
  BTC: ['BTC'],
  ETH: ['ERC20'],
};

export function WalletSection({
  mode,
  uid,
  realWallets,
  demoWallets,
  ledger,
  deposits,
  withdrawals,
  providers,
  platformConfig,
  twoFactorEnabled,
  defaultPhone,
  onRefresh,
}: WalletSectionProps) {
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [depTab, setDepTab] = useState<'mpesa' | 'crypto'>('mpesa');
  const [mpesaPhone, setMpesaPhone] = useState(defaultPhone || '0712345678');
  const [mpesaAmount, setMpesaAmount] = useState('1000');
  const [cryptoCurrency, setCryptoCurrency] = useState<'USDT' | 'BTC' | 'ETH'>('USDT');
  const [cryptoNetwork, setCryptoNetwork] = useState('TRC20');
  const [cryptoAmount, setCryptoAmount] = useState('50');
  const [cryptoInvoice, setCryptoInvoice] = useState<{
    address: string;
    invoiceRef: string;
    minDeposit: string;
    requiredConfirmations: number;
    sandboxMode: boolean;
    warning: string;
  } | null>(null);
  const [txHashInput, setTxHashInput] = useState<Record<string, string>>({});

  const [wdrTab, setWdrTab] = useState<'mpesa' | 'crypto'>('mpesa');
  const [wdrPhone, setWdrPhone] = useState(defaultPhone || '0712345678');
  const [wdrKesAmount, setWdrKesAmount] = useState('500');
  const [wdrCryptoCurrency, setWdrCryptoCurrency] = useState<'USDT' | 'BTC' | 'ETH'>('USDT');
  const [wdrCryptoNetwork, setWdrCryptoNetwork] = useState('TRC20');
  const [wdrCryptoDest, setWdrCryptoDest] = useState('');
  const [wdrCryptoAmount, setWdrCryptoAmount] = useState('25');
  const [wdr2faConfirm, setWdr2faConfirm] = useState(false);

  const [txFilter, setTxFilter] = useState<'all' | 'demo' | 'live'>('all');

  const demoUsd = demoWallets.find((w) => w.currency === 'USD');

  const exportCsv = () => {
    const rows = ledger
      .filter((l) => txFilter === 'all' || l.mode === txFilter)
      .map((l) => [l.reference, l.mode, l.entryType, l.currency, l.amountMinor, l.debitAccount, l.creditAccount, `"${l.description.replace(/"/g, '""')}"`].join(','));
    const csv = ['Reference,Mode,Type,Currency,AmountMinor,Debit,Credit,Description', ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `livemarkethub-ledger-${txFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMpesaDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const amountMinor = toMinorUnits(mpesaAmount, 'KES');
    if (amountMinor < (platformConfig?.mpesaMinDepositKesMinor ?? 10000)) {
      setFeedback({ type: 'err', text: `Minimum M-Pesa deposit is ${formatMinorUnits(platformConfig?.mpesaMinDepositKesMinor ?? 10000, 'KES')}.` });
      return;
    }
    setBusy(true);
    try {
      const idempotencyKey = generateReference('MP');
      const res = await fetch('/api/payments/mpesa/stk-push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: mpesaPhone.trim(), amountKesMinor: amountMinor, idempotencyKey }),
      });
      const json = (await res.json()) as {
        error?: string;
        sandboxMode?: boolean;
        status?: 'pending' | 'awaiting_provider';
        providerRef?: string;
        message?: string;
      };
      if (!res.ok) throw new Error(json.error || 'STK Push failed');

      await createDepositRequest({
        userId: uid,
        method: 'mpesa',
        currency: 'KES',
        network: 'SAFARICOM_MPESA',
        amountMinor,
        phoneNumber: mpesaPhone.trim(),
        providerRef: json.providerRef || idempotencyKey,
        status: json.status || 'awaiting_provider',
        sandboxMode: Boolean(json.sandboxMode),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: json.message || 'M-Pesa request logged. Awaiting verified callback.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to initiate M-Pesa deposit.' });
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateCryptoInvoice = async () => {
    setFeedback(null);
    setBusy(true);
    try {
      const res = await fetch('/api/payments/crypto/deposit-address', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currency: cryptoCurrency, network: cryptoNetwork, userId: uid }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Could not generate invoice');
      setCryptoInvoice(json);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Invoice generation failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleLogCryptoDeposit = async () => {
    if (!cryptoInvoice) return;
    const amountMinor = toMinorUnits(cryptoAmount, cryptoCurrency);
    if (amountMinor <= 0) {
      setFeedback({ type: 'err', text: 'Enter a valid deposit amount.' });
      return;
    }
    setBusy(true);
    try {
      await createDepositRequest({
        userId: uid,
        method: 'crypto',
        currency: cryptoCurrency,
        network: cryptoNetwork,
        amountMinor,
        depositAddress: cryptoInvoice.address,
        providerRef: cryptoInvoice.invoiceRef,
        status: 'awaiting_provider',
        sandboxMode: cryptoInvoice.sandboxMode,
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Crypto deposit invoice logged. Funds credit only after required on-chain confirmations.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to log crypto deposit.' });
    } finally {
      setBusy(false);
    }
  };

  const handleMpesaWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const amountMinor = toMinorUnits(wdrKesAmount, 'KES');
    const kesWallet = realWallets.find((w) => w.currency === 'KES');
    if (amountMinor < 50000) {
      setFeedback({ type: 'err', text: 'Minimum M-Pesa withdrawal is KSh 500.00.' });
      return;
    }
    if ((kesWallet?.availableMinor ?? 0) < amountMinor) {
      setFeedback({ type: 'err', text: 'Insufficient available KES balance in your real wallet. Demo balances cannot be withdrawn.' });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/payments/mpesa/b2c', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneNumber: wdrPhone.trim(), amountKesMinor: amountMinor, twoFactorConfirmed: wdr2faConfirm }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Withdrawal validation failed');
      await createWithdrawalRequest({
        userId: uid,
        method: 'mpesa',
        currency: 'KES',
        network: 'SAFARICOM_MPESA',
        amountMinor,
        feeMinor: json.feeMinor || 5000,
        destination: wdrPhone.trim(),
        providerRef: generateReference('B2C'),
        twoFactorConfirmed: true,
        status: 'pending_review',
        sandboxMode: Boolean(json.sandboxMode),
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'M-Pesa withdrawal queued for compliance review.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Withdrawal request failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCryptoWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const amountMinor = toMinorUnits(wdrCryptoAmount, wdrCryptoCurrency);
    const w = realWallets.find((x) => x.currency === wdrCryptoCurrency);
    if ((w?.availableMinor ?? 0) < amountMinor) {
      setFeedback({ type: 'err', text: `Insufficient available ${wdrCryptoCurrency} balance. Real withdrawals require confirmed deposits.` });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/payments/crypto/validate-withdrawal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currency: wdrCryptoCurrency,
          network: wdrCryptoNetwork,
          destination: wdrCryptoDest.trim(),
          twoFactorConfirmed: wdr2faConfirm,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Invalid withdrawal address');
      await createWithdrawalRequest({
        userId: uid,
        method: 'crypto',
        currency: wdrCryptoCurrency,
        network: wdrCryptoNetwork,
        amountMinor,
        feeMinor: platformConfig?.cryptoWithdrawalFeeUsdMinor ?? 250,
        destination: wdrCryptoDest.trim(),
        providerRef: generateReference('CWDR'),
        twoFactorConfirmed: true,
        status: 'pending_review',
        sandboxMode: !providers?.cryptoGateway.configured,
      });
      await onRefresh();
      setFeedback({ type: 'ok', text: 'Crypto withdrawal queued for security review and 2FA approval.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Crypto withdrawal failed.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-900'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" /> : <XCircle className="w-4 h-4 mt-0.5 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {mode === 'wallet' && (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[#0F172A]">Multi-Currency Wallet</h2>
              <p className="text-xs text-slate-600">
                Real customer funds are stored in integer minor units and never mixed with virtual demo capital.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                setBusy(true);
                await resetDemoCapital(uid, 1000000);
                await onRefresh();
                setBusy(false);
                setFeedback({ type: 'ok', text: 'Virtual demo capital reset to $10,000.00.' });
              }}
              disabled={busy}
              className="self-start rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 transition-colors cursor-pointer"
            >
              Reset Demo Capital ($10,000)
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CURRENCIES.map((cur) => {
              const acc = realWallets.find((w) => w.currency === cur);
              return (
                <div key={cur} className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-[#0F172A]">{cur}</span>
                    <span>Real Wallet</span>
                  </div>
                  <div className="mt-3 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                    {formatMinorUnits(acc?.availableMinor ?? 0, cur)}
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 text-[11px] font-mono tabular-nums text-slate-600">
                    <div>
                      <div className="font-sans text-slate-500">Pending In</div>
                      <div className="mt-0.5 text-[#0F172A]">{formatMinorUnits(acc?.pendingDepositMinor ?? 0, cur)}</div>
                    </div>
                    <div>
                      <div className="font-sans text-slate-500">Pending Out</div>
                      <div className="mt-0.5 text-[#0F172A]">{formatMinorUnits(acc?.pendingWithdrawalMinor ?? 0, cur)}</div>
                    </div>
                  </div>
                </div>
              );
            })}

            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-5 shadow-xs">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-blue-900">Demo USD</span>
                <span className="text-blue-700 font-medium">Virtual Only</span>
              </div>
              <div className="mt-3 font-mono text-2xl font-semibold text-[#0F172A] tabular-nums">
                {formatMinorUnits(demoUsd?.availableMinor ?? 1000000, 'USD')}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-blue-200 pt-3 text-[11px] font-mono tabular-nums">
                <div>
                  <div className="font-sans text-blue-800">Allocated Margin</div>
                  <div className="mt-0.5 text-[#0F172A]">{formatMinorUnits(demoUsd?.allocatedMinor ?? 0, 'USD')}</div>
                </div>
                <div>
                  <div className="font-sans text-blue-800">Withdrawable</div>
                  <div className="mt-0.5 text-slate-600">$0.00 (Virtual)</div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {mode === 'deposit' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">Deposit Funds</h2>
              <div className="inline-flex rounded-lg border border-slate-200 bg-[#F5F5F5] p-1">
                <button
                  type="button"
                  onClick={() => setDepTab('mpesa')}
                  className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${depTab === 'mpesa' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'}`}
                >
                  M-Pesa
                </button>
                <button
                  type="button"
                  onClick={() => setDepTab('crypto')}
                  className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${depTab === 'crypto' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'}`}
                >
                  Crypto
                </button>
              </div>
            </div>

            {depTab === 'mpesa' ? (
              <form onSubmit={handleMpesaDeposit} className="mt-5 space-y-4">
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex gap-2">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>
                    {providers?.mpesa.configured
                      ? `Connected to Safaricom Daraja (${providers.mpesa.environment}). Credits occur strictly after authenticated server callback.`
                      : 'Daraja sandbox credentials not set on server. Requests log as awaiting_provider — no fake credits are ever issued.'}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">M-Pesa Phone Number (Kenya)</label>
                  <input
                    type="tel"
                    value={mpesaPhone}
                    onChange={(e) => setMpesaPhone(e.target.value)}
                    placeholder="0712345678 or 254712345678"
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Amount (KES)</label>
                  <input
                    type="number"
                    min="100"
                    max="150000"
                    step="1"
                    value={mpesaAmount}
                    onChange={(e) => setMpesaAmount(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">Min KES 100 · Max KES 150,000 per STK Push transaction</p>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <ArrowDownToLine className="w-4 h-4" />
                  <span>{busy ? 'Dispatching...' : 'Send M-Pesa STK Push'}</span>
                </button>
              </form>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Currency</label>
                    <select
                      value={cryptoCurrency}
                      onChange={(e) => {
                        const c = e.target.value as 'USDT' | 'BTC' | 'ETH';
                        setCryptoCurrency(c);
                        setCryptoNetwork(CRYPTO_NETWORKS[c][0]);
                        setCryptoInvoice(null);
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F172A] focus:border-blue-600 focus:outline-none"
                    >
                      <option value="USDT">USDT</option>
                      <option value="BTC">BTC</option>
                      <option value="ETH">ETH</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Network</label>
                    <select
                      value={cryptoNetwork}
                      onChange={(e) => {
                        setCryptoNetwork(e.target.value);
                        setCryptoInvoice(null);
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F172A] focus:border-blue-600 focus:outline-none"
                    >
                      {CRYPTO_NETWORKS[cryptoCurrency].map((net) => (
                        <option key={net} value={net}>{net}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Expected Amount ({cryptoCurrency})</label>
                  <input
                    type="text"
                    value={cryptoAmount}
                    onChange={(e) => setCryptoAmount(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleGenerateCryptoInvoice}
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-blue-600 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 transition-colors cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Generate Deposit Invoice &amp; QR</span>
                </button>

                {cryptoInvoice && (
                  <div className="rounded-lg border border-slate-200 bg-[#F5F5F5] p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-4 items-center">
                      <div className="rounded-lg border border-slate-200 bg-white p-2.5 shrink-0">
                        <QRCodeSVG value={cryptoInvoice.address} size={108} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1.5 text-xs">
                        <div className="text-slate-600">Invoice Ref: <span className="font-mono font-semibold text-[#0F172A]">{cryptoInvoice.invoiceRef}</span></div>
                        <div className="text-slate-600">Min Deposit: <span className="text-[#0F172A] font-medium">{cryptoInvoice.minDeposit}</span> · {cryptoInvoice.requiredConfirmations} confs</div>
                        <div className="break-all rounded border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-blue-700">
                          {cryptoInvoice.address}
                        </div>
                      </div>
                    </div>
                    <p className="text-[11px] text-amber-800">{cryptoInvoice.warning}</p>
                    <button
                      type="button"
                      onClick={handleLogCryptoDeposit}
                      disabled={busy}
                      className="w-full rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors cursor-pointer"
                    >
                      Register Pending Deposit Invoice
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="font-display text-base font-bold text-[#0F172A]">Deposit History</h3>
            <div className="mt-4 space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {deposits.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">No deposits recorded yet.</p>
              ) : (
                deposits.map((dep) => (
                  <div key={dep.id} className="rounded-lg border border-slate-200 bg-[#FAFAFA] p-3.5 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A] uppercase">{dep.method} · {dep.network || dep.currency}</span>
                      <span className={`font-semibold ${dep.status === 'confirmed' ? 'text-emerald-700' : dep.status === 'cancelled' || dep.status === 'failed' ? 'text-red-700' : 'text-amber-700'}`}>
                        {dep.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between font-mono tabular-nums text-[#0F172A]">
                      <span>{formatMinorUnits(dep.amountMinor, dep.currency)}</span>
                      <span className="text-slate-500">{dep.providerRef}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>{formatTimestamp(dep.createdAt)} {dep.sandboxMode ? '· Sandbox' : ''}</span>
                      {(dep.status === 'pending' || dep.status === 'awaiting_provider') && (
                        <button
                          type="button"
                          onClick={async () => {
                            await cancelDepositRequest(dep.id);
                            await onRefresh();
                          }}
                          className="font-medium text-red-700 hover:text-red-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    {dep.method === 'crypto' && (dep.status === 'pending' || dep.status === 'awaiting_provider') && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={txHashInput[dep.id] || dep.txHash || ''}
                          onChange={(e) => setTxHashInput((prev) => ({ ...prev, [dep.id]: e.target.value }))}
                          placeholder="Submit blockchain tx hash for verification"
                          className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-[11px] text-[#0F172A] focus:border-blue-600 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            const h = txHashInput[dep.id];
                            if (!h) return;
                            await attachCryptoTxHash(dep.id, h);
                            await onRefresh();
                            setFeedback({ type: 'ok', text: 'Tx hash attached. Verification requires on-chain confirmations.' });
                          }}
                          className="rounded bg-blue-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-blue-700 cursor-pointer"
                        >
                          Submit Hash
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {mode === 'withdraw' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">Withdraw Funds</h2>
              <div className="inline-flex rounded-lg border border-slate-200 bg-[#F5F5F5] p-1">
                <button
                  type="button"
                  onClick={() => setWdrTab('mpesa')}
                  className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${wdrTab === 'mpesa' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'}`}
                >
                  M-Pesa B2C
                </button>
                <button
                  type="button"
                  onClick={() => setWdrTab('crypto')}
                  className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer ${wdrTab === 'crypto' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'}`}
                >
                  Crypto
                </button>
              </div>
            </div>

            {wdrTab === 'mpesa' ? (
              <form onSubmit={handleMpesaWithdraw} className="mt-5 space-y-4">
                <p className="text-xs text-slate-600">
                  Available real KES: <span className="font-mono font-semibold text-[#0F172A]">{formatMinorUnits(realWallets.find((w) => w.currency === 'KES')?.availableMinor ?? 0, 'KES')}</span> · Fee: 1.0% (min KES 50)
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Registered M-Pesa Phone</label>
                  <input
                    type="tel"
                    value={wdrPhone}
                    onChange={(e) => setWdrPhone(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Amount (KES)</label>
                  <input
                    type="number"
                    min="500"
                    value={wdrKesAmount}
                    onChange={(e) => setWdrKesAmount(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={wdr2faConfirm} onChange={(e) => setWdr2faConfirm(e.target.checked)} className="mt-0.5 rounded border-slate-300" />
                  <span>I confirm this withdrawal request with 2FA verification {twoFactorEnabled ? '(2FA active)' : '(enable 2FA in Settings for enhanced security)'}.</span>
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <ArrowUpFromLine className="w-4 h-4" />
                  <span>Submit M-Pesa Withdrawal</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleCryptoWithdraw} className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Asset</label>
                    <select
                      value={wdrCryptoCurrency}
                      onChange={(e) => {
                        const c = e.target.value as 'USDT' | 'BTC' | 'ETH';
                        setWdrCryptoCurrency(c);
                        setWdrCryptoNetwork(CRYPTO_NETWORKS[c][0]);
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F172A]"
                    >
                      <option value="USDT">USDT</option>
                      <option value="BTC">BTC</option>
                      <option value="ETH">ETH</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">Network</label>
                    <select
                      value={wdrCryptoNetwork}
                      onChange={(e) => setWdrCryptoNetwork(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F172A]"
                    >
                      {CRYPTO_NETWORKS[wdrCryptoCurrency].map((net) => (
                        <option key={net} value={net}>{net}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-xs text-slate-600">
                  Available real {wdrCryptoCurrency}:{' '}
                  <span className="font-mono font-semibold text-[#0F172A]">
                    {formatMinorUnits(realWallets.find((w) => w.currency === wdrCryptoCurrency)?.availableMinor ?? 0, wdrCryptoCurrency)}
                  </span>
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Destination Address ({wdrCryptoNetwork})</label>
                  <input
                    type="text"
                    value={wdrCryptoDest}
                    onChange={(e) => setWdrCryptoDest(e.target.value)}
                    placeholder={wdrCryptoNetwork === 'TRC20' ? 'T...' : wdrCryptoNetwork === 'BTC' ? 'bc1q...' : '0x...'}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Amount ({wdrCryptoCurrency})</label>
                  <input
                    type="text"
                    value={wdrCryptoAmount}
                    onChange={(e) => setWdrCryptoAmount(e.target.value)}
                    required
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F172A] focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={wdr2faConfirm} onChange={(e) => setWdr2faConfirm(e.target.checked)} className="mt-0.5 rounded border-slate-300" />
                  <span>I verify this destination address and confirm 2FA approval. Withdrawals are irreversible once broadcast.</span>
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  <ArrowUpFromLine className="w-4 h-4" />
                  <span>Request Crypto Withdrawal</span>
                </button>
              </form>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h3 className="font-display text-base font-bold text-[#0F172A]">Withdrawal Requests</h3>
            <div className="mt-4 space-y-3 max-h-[460px] overflow-y-auto">
              {withdrawals.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-500">No withdrawal requests submitted.</p>
              ) : (
                withdrawals.map((w) => (
                  <div key={w.id} className="rounded-lg border border-slate-200 bg-[#FAFAFA] p-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#0F172A] uppercase">{w.method} · {w.network || w.currency}</span>
                      <span className={w.status === 'completed' ? 'text-emerald-700 font-semibold' : w.status === 'rejected' || w.status === 'failed' ? 'text-red-700 font-semibold' : 'text-amber-700 font-semibold'}>
                        {w.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex justify-between font-mono tabular-nums text-[#0F172A]">
                      <span>{formatMinorUnits(w.amountMinor, w.currency)}</span>
                      <span className="text-slate-500">{w.providerRef}</span>
                    </div>
                    <div className="truncate text-[11px] text-slate-500">To: {w.destination} · {formatTimestamp(w.createdAt)}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {mode === 'transactions' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0F172A]">Immutable Double-Entry Ledger</h2>
              <p className="text-xs text-slate-600">Append-only accounting entries stored in exact integer minor units.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-[#F5F5F5] p-0.5">
                {(['all', 'demo', 'live'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTxFilter(f)}
                    className={`rounded-md px-3 py-1 text-xs font-medium capitalize cursor-pointer ${txFilter === f ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-[#0F172A]'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-slate-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-[#FAFAFA] text-slate-600">
                  <th className="px-5 py-3">Reference</th>
                  <th className="px-5 py-3">Mode</th>
                  <th className="px-5 py-3">Type</th>
                  <th className="px-5 py-3">Debit &rarr; Credit</th>
                  <th className="px-5 py-3 text-right">Amount</th>
                  <th className="px-5 py-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {ledger
                  .filter((l) => txFilter === 'all' || l.mode === txFilter)
                  .map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-mono font-medium text-[#0F172A]">{entry.reference}</td>
                      <td className="px-5 py-3 capitalize text-slate-600">{entry.mode}</td>
                      <td className="px-5 py-3 capitalize text-[#0F172A]">{entry.entryType.replace('_', ' ')}</td>
                      <td className="px-5 py-3 font-mono text-[11px] text-slate-600 truncate max-w-[260px]">
                        {entry.debitAccount} &rarr; {entry.creditAccount}
                      </td>
                      <td className={`px-5 py-3 text-right font-mono font-semibold tabular-nums ${entry.entryType === 'trade_profit' || entry.entryType === 'deposit' ? 'text-emerald-700' : entry.entryType === 'trade_loss' || entry.entryType === 'withdrawal' ? 'text-red-700' : 'text-[#0F172A]'}`}>
                        {formatMinorUnits(entry.amountMinor, entry.currency)}
                      </td>
                      <td className="px-5 py-3 text-right text-slate-500 whitespace-nowrap">{formatTimestamp(entry.createdAt)}</td>
                    </tr>
                  ))}
                {ledger.filter((l) => txFilter === 'all' || l.mode === txFilter).length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      No ledger entries matching this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
