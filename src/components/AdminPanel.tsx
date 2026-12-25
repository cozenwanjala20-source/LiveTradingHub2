import { useState } from 'react';
import { ShieldCheck, Users, CreditCard, Activity, Settings2, MessageSquare, FileText } from 'lucide-react';
import type {
  AdminAuditLog,
  DepositRecord,
  PlatformConfig,
  SupportTicket,
  TradingPosition,
  UserProfile,
  WithdrawalRecord,
} from '../types/index.ts';
import { formatMinorUnits, formatTimestamp } from '../types/index.ts';
import {
  adminReplyTicket,
  adminReviewWithdrawal,
  adminSavePlatformConfig,
  adminUpdateUser,
} from '../lib/firestoreService.ts';

interface AdminPanelProps {
  adminUid: string;
  users: UserProfile[];
  deposits: DepositRecord[];
  withdrawals: WithdrawalRecord[];
  positions: TradingPosition[];
  tickets: SupportTicket[];
  logs: AdminAuditLog[];
  platformConfig: PlatformConfig | null;
  onRefresh: () => Promise<void>;
}

export function AdminPanel({
  adminUid,
  users,
  deposits,
  withdrawals,
  positions,
  tickets,
  logs,
  platformConfig,
  onRefresh,
}: AdminPanelProps) {
  const [subTab, setSubTab] = useState<'users' | 'payments' | 'trading' | 'config' | 'tickets' | 'logs'>('users');
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});

  const [cfgTradingPaused, setCfgTradingPaused] = useState(platformConfig?.tradingPaused ?? false);
  const [cfgMaxLev, setCfgMaxLev] = useState(String(platformConfig?.maxLeverage ?? 20));
  const [cfgFeeBps, setCfgFeeBps] = useState(String(platformConfig?.mpesaWithdrawalFeeBps ?? 100));
  const [cfgAnnouncement, setCfgAnnouncement] = useState(platformConfig?.announcement ?? '');

  const filteredUsers = users.filter(
    (u) =>
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.fullName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-blue-700" />
          <h2 className="font-display text-xl font-bold text-[#0F172A]">Administration Console</h2>
        </div>
        <p className="text-xs text-slate-600">
          Historical ledger records cannot be edited or deleted · All actions are audit-logged
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-medium text-blue-900">{msg}</div>
      )}

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
        {[
          { id: 'users', label: 'Users', icon: Users },
          { id: 'payments', label: 'Payments', icon: CreditCard },
          { id: 'trading', label: 'Trading', icon: Activity },
          { id: 'config', label: 'Risk & Config', icon: Settings2 },
          { id: 'tickets', label: 'Tickets', icon: MessageSquare },
          { id: 'logs', label: 'Audit Logs', icon: FileText },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSubTab(t.id as typeof subTab);
                setMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                subTab === t.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-[#0F172A]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {subTab === 'users' && (
        <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm font-semibold text-[#0F172A]">Registered Accounts ({filteredUsers.length})</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search email or name..."
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#0F172A] focus:border-blue-600 focus:outline-none sm:w-64"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-[#FAFAFA] text-slate-600">
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">KYC</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">2FA</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredUsers.map((u) => (
                  <tr key={u.uid} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[#0F172A]">{u.fullName}</div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-700">{u.kycStatus}</td>
                    <td className={`px-4 py-3 capitalize font-semibold ${u.accountStatus === 'active' ? 'text-emerald-700' : 'text-red-700'}`}>
                      {u.accountStatus}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{u.twoFactorEnabled ? 'Enabled' : 'Off'}</td>
                    <td className="px-4 py-3 text-right space-x-3 font-medium">
                      {u.kycStatus !== 'verified' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await adminUpdateUser(adminUid, u.uid, { kycStatus: 'verified' });
                            await onRefresh();
                            setMsg(`Marked ${u.email} KYC as verified.`);
                          }}
                          className="text-emerald-700 hover:text-emerald-800 cursor-pointer"
                        >
                          Verify KYC
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          const next = u.accountStatus === 'active' ? 'suspended' : 'active';
                          await adminUpdateUser(adminUid, u.uid, { accountStatus: next });
                          await onRefresh();
                          setMsg(`Set ${u.email} to ${next}.`);
                        }}
                        className="text-amber-700 hover:text-amber-800 cursor-pointer"
                      >
                        {u.accountStatus === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'payments' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-[#0F172A]">Recent Deposits ({deposits.length})</h3>
            <div className="mt-3 space-y-2.5 max-h-[380px] overflow-y-auto">
              {deposits.map((d) => (
                <div key={d.id} className="rounded-lg border border-slate-200 bg-[#FAFAFA] p-3 text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-mono font-semibold text-[#0F172A]">{d.providerRef}</span>
                    <span className="font-semibold text-amber-700">{d.status}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>{d.method.toUpperCase()} · {formatMinorUnits(d.amountMinor, d.currency)}</span>
                    <span>{formatTimestamp(d.createdAt)}</span>
                  </div>
                </div>
              ))}
              {deposits.length === 0 && <p className="text-xs text-slate-500 py-6 text-center">No deposits found.</p>}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="text-sm font-bold text-[#0F172A]">Withdrawal Review Queue ({withdrawals.length})</h3>
            <div className="mt-3 space-y-2.5 max-h-[380px] overflow-y-auto">
              {withdrawals.map((w) => (
                <div key={w.id} className="rounded-lg border border-slate-200 bg-[#FAFAFA] p-3 text-xs space-y-2">
                  <div className="flex justify-between">
                    <span className="font-mono font-semibold text-[#0F172A]">{w.providerRef}</span>
                    <span className="font-semibold text-amber-700">{w.status}</span>
                  </div>
                  <div className="text-slate-600">
                    {w.method.toUpperCase()} · {formatMinorUnits(w.amountMinor, w.currency)} to {w.destination}
                  </div>
                  {w.status === 'pending_review' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminReviewWithdrawal(adminUid, w.id, 'processing');
                          await onRefresh();
                          setMsg(`Moved ${w.providerRef} to processing.`);
                        }}
                        className="rounded bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700 cursor-pointer"
                      >
                        Approve for Provider
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminReviewWithdrawal(adminUid, w.id, 'rejected');
                          await onRefresh();
                          setMsg(`Rejected ${w.providerRef}.`);
                        }}
                        className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {withdrawals.length === 0 && <p className="text-xs text-slate-500 py-6 text-center">No withdrawals queued.</p>}
            </div>
          </div>
        </div>
      )}

      {subTab === 'trading' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FAFAFA] text-slate-600">
                <th className="px-4 py-3">Symbol</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Side</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Realized PnL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {positions.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-[#0F172A]">{p.symbol}</td>
                  <td className="px-4 py-3 capitalize text-slate-600">{p.mode}</td>
                  <td className={`px-4 py-3 font-semibold ${p.side === 'BUY' ? 'text-emerald-700' : 'text-red-700'}`}>{p.side}</td>
                  <td className="px-4 py-3 capitalize text-slate-700">{p.status}</td>
                  <td className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${p.realizedPnlMinor >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                    {formatMinorUnits(p.realizedPnlMinor, 'USD')}
                  </td>
                </tr>
              ))}
              {positions.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-slate-500">No positions recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'config' && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await adminSavePlatformConfig(adminUid, {
              tradingPaused: cfgTradingPaused,
              mpesaMinDepositKesMinor: platformConfig?.mpesaMinDepositKesMinor ?? 10000,
              mpesaMaxWithdrawalKesMinor: platformConfig?.mpesaMaxWithdrawalKesMinor ?? 15000000,
              mpesaWithdrawalFeeBps: Math.max(0, Math.min(1000, Number(cfgFeeBps) || 100)),
              cryptoWithdrawalFeeUsdMinor: platformConfig?.cryptoWithdrawalFeeUsdMinor ?? 250,
              maxLeverage: Math.max(1, Math.min(100, Number(cfgMaxLev) || 20)),
              announcement: cfgAnnouncement.trim(),
            });
            await onRefresh();
            setMsg('Platform risk & configuration saved and logged.');
          }}
          className="max-w-xl rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs"
        >
          <label className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-[#F5F5F5] p-3.5 text-sm cursor-pointer">
            <div>
              <div className="font-semibold text-[#0F172A]">Emergency Trading Pause</div>
              <div className="text-xs text-slate-600">Halt opening of new orders across the platform.</div>
            </div>
            <input type="checkbox" checked={cfgTradingPaused} onChange={(e) => setCfgTradingPaused(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
          </label>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">Max Leverage (x)</label>
              <input type="number" min="1" max="100" value={cfgMaxLev} onChange={(e) => setCfgMaxLev(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F172A]" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">M-Pesa Fee (bps, 100 = 1%)</label>
              <input type="number" min="0" max="1000" value={cfgFeeBps} onChange={(e) => setCfgFeeBps(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F172A]" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Platform Announcement</label>
            <textarea rows={2} value={cfgAnnouncement} onChange={(e) => setCfgAnnouncement(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A]" />
          </div>
          <button type="submit" className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer">
            Save Configuration
          </button>
        </form>
      )}

      {subTab === 'tickets' && (
        <div className="space-y-3">
          {tickets.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 text-xs shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#0F172A]">{t.subject}</span>
                <span className="capitalize font-semibold text-blue-700">{t.status.replace('_', ' ')}</span>
              </div>
              <p className="text-slate-700">{t.message}</p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={replyDraft[t.id] ?? t.adminReply}
                  onChange={(e) => setReplyDraft((prev) => ({ ...prev, [t.id]: e.target.value }))}
                  placeholder="Write admin response..."
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#0F172A]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await adminReplyTicket(adminUid, t.id, replyDraft[t.id] || 'Reviewed by support.', 'resolved');
                    await onRefresh();
                    setMsg(`Replied to ticket ${t.subject}.`);
                  }}
                  className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  Resolve
                </button>
              </div>
            </div>
          ))}
          {tickets.length === 0 && <p className="text-sm text-slate-500 py-8 text-center">No support tickets submitted.</p>}
        </div>
      )}

      {subTab === 'logs' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-[#FAFAFA] text-slate-600">
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
                <th className="px-4 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-medium text-blue-700">{l.action}</td>
                  <td className="px-4 py-3 text-slate-600">{l.targetType}:{l.targetId}</td>
                  <td className="px-4 py-3 text-[#0F172A]">{l.details}</td>
                  <td className="px-4 py-3 text-right text-slate-500">{formatTimestamp(l.createdAt)}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500">No admin actions logged yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
