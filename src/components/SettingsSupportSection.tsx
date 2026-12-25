import { useState } from 'react';
import { Bell, Shield, Smartphone, MessageSquare, CheckCircle2 } from 'lucide-react';
import type { ProvidersStatus, SupportTicket, UserProfile } from '../types/index.ts';
import { formatTimestamp } from '../types/index.ts';
import { createSupportTicket, updateProfileSettings } from '../lib/firestoreService.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';

interface SettingsSupportProps {
  tab: 'settings' | 'support';
  profile: UserProfile;
  tickets: SupportTicket[];
  providers: ProvidersStatus | null;
  onRefresh: () => Promise<void>;
}

export function SettingsSupportSection({ tab, profile, tickets, providers, onRefresh }: SettingsSupportProps) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone || '');
  const [countryCode, setCountryCode] = useState(profile.countryCode || 'KE');
  const [twoFactor, setTwoFactor] = useState(profile.twoFactorEnabled);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [pushStatus, setPushStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<'trading' | 'payment' | 'account' | 'technical'>('payment');
  const [referenceId, setReferenceId] = useState('');
  const [message, setMessage] = useState('');
  const [ticketFeedback, setTicketFeedback] = useState<string | null>(null);

  const handleRequestNotifications = async () => {
    if (typeof Notification === 'undefined') {
      setPushStatus('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setPushStatus(perm);
    if (perm === 'granted') {
      new Notification('LiveMarketHub Alerts Enabled', {
        body: 'You will receive trading, deposit, and security notifications.',
        icon: '/pwa-192x192.png',
      });
    }
  };

  if (tab === 'settings') {
    return (
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center gap-2 text-blue-700">
            <Shield className="w-5 h-5" />
            <h2 className="font-display text-lg font-bold text-[#0F172A]">Profile &amp; Account Security</h2>
          </div>

          {savedMsg && (
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateProfileSettings(profile.uid, {
                fullName: fullName.trim() || profile.fullName,
                phone: phone.trim(),
                countryCode,
                twoFactorEnabled: twoFactor,
              });
              await onRefresh();
              setSavedMsg('Profile and security settings updated.');
            }}
            className="mt-5 space-y-4"
          >
            <div>
              <label className="block text-xs font-medium text-slate-600">Email Address (Verified via Google Auth)</label>
              <input type="text" value={profile.email} disabled className="mt-1 w-full rounded-lg border border-slate-200 bg-[#F5F5F5] px-3.5 py-2.5 text-sm text-slate-600" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Full Legal Name</label>
              <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A]" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">Country</label>
                <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F172A]">
                  <option value="KE">Kenya (+254)</option>
                  <option value="UG">Uganda (+256)</option>
                  <option value="TZ">Tanzania (+255)</option>
                  <option value="NG">Nigeria (+234)</option>
                  <option value="ZA">South Africa (+27)</option>
                  <option value="GB">UK (+44)</option>
                  <option value="US">USA (+1)</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-slate-700">Phone Number</label>
                <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+254712345678" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono text-[#0F172A]" />
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-[#F5F5F5] p-3.5 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">Two-Factor Confirmation Gate</div>
                <div className="text-xs text-slate-600">Require explicit 2FA check before withdrawal and sensitive actions.</div>
              </div>
              <input type="checkbox" checked={twoFactor} onChange={(e) => setTwoFactor(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-blue-600" />
            </label>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-[#F5F5F5] p-3.5 text-xs">
              <div>
                <div className="font-semibold text-[#0F172A]">KYC Verification Status</div>
                <div className="text-slate-600 capitalize mt-0.5">{profile.kycStatus}</div>
              </div>
              {profile.kycStatus === 'unverified' && (
                <button
                  type="button"
                  onClick={async () => {
                    await updateProfileSettings(profile.uid, { kycStatus: 'pending', phone: phone.trim(), countryCode });
                    await onRefresh();
                    setSavedMsg('KYC verification submitted for compliance review.');
                  }}
                  className="rounded-lg border border-blue-600 bg-white px-3 py-1.5 font-semibold text-blue-700 hover:bg-blue-50 cursor-pointer"
                >
                  Request KYC Review
                </button>
              )}
            </div>

            <button type="submit" className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer">
              Save Changes
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
            <div className="flex items-center gap-2 text-blue-700">
              <Bell className="w-5 h-5" />
              <h3 className="font-display text-base font-bold text-[#0F172A]">Push Notifications</h3>
            </div>
            <p className="text-xs text-slate-600">
              Browser notification permission: <span className="text-[#0F172A] font-semibold capitalize">{pushStatus}</span>
            </p>
            <button
              type="button"
              onClick={handleRequestNotifications}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 cursor-pointer"
            >
              Enable Browser Alerts
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 shadow-xs">
            <div className="flex items-center gap-2 text-blue-700">
              <Smartphone className="w-5 h-5" />
              <h3 className="font-display text-base font-bold text-[#0F172A]">Install &amp; Mobile Apps</h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-600">
              Install LiveMarketHub as a standalone PWA or build signed Android APK / AAB and iOS packages using the included Capacitor setup.
            </p>
            <PWAInstallButton variant="primary" label="Install LiveMarketHub App" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2.5 text-xs shadow-xs">
            <h3 className="font-display text-base font-bold text-[#0F172A] mb-3">Connected Providers</h3>
            <div className="flex justify-between">
              <span className="text-slate-600">M-Pesa Daraja</span>
              <span className={providers?.mpesa.configured ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {providers?.mpesa.configured ? providers.mpesa.environment : 'Awaiting credentials'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Crypto Gateway</span>
              <span className={providers?.cryptoGateway.configured ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {providers?.cryptoGateway.configured ? 'Connected' : 'Awaiting credentials'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">MT5 Forex Bridge</span>
              <span className={providers?.mt5Forex.configured ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {providers?.mt5Forex.configured ? 'Connected' : 'Awaiting credentials'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">Binance API</span>
              <span className={providers?.binanceCrypto.configured ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {providers?.binanceCrypto.configured ? providers.binanceCrypto.environment : 'Public prices only'}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2 text-blue-700">
          <MessageSquare className="w-5 h-5" />
          <h2 className="font-display text-lg font-bold text-[#0F172A]">Submit Support Ticket</h2>
        </div>
        {ticketFeedback && (
          <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">{ticketFeedback}</div>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await createSupportTicket({
              uid: profile.uid,
              subject,
              category,
              referenceId,
              message,
            });
            setSubject('');
            setReferenceId('');
            setMessage('');
            await onRefresh();
            setTicketFeedback('Support ticket opened. Our team will respond directly in this panel.');
          }}
          className="mt-4 space-y-3.5"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A]">
              <option value="payment">Payment / Deposit / Withdrawal</option>
              <option value="trading">Trading / Execution / Signals</option>
              <option value="account">Account / KYC / Security</option>
              <option value="technical">Technical / Mobile App</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Subject</label>
            <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} required minLength={3} placeholder="Brief summary of the issue" className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A]" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Reference ID (Optional)</label>
            <input type="text" value={referenceId} onChange={(e) => setReferenceId(e.target.value)} placeholder="e.g. MPESA-SBX-..." className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono text-[#0F172A]" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Message</label>
            <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} required minLength={5} placeholder="Describe the issue clearly..." className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F172A]" />
          </div>
          <button type="submit" className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer">
            Submit Ticket
          </button>
        </form>
      </div>

      <div className="lg:col-span-7 space-y-3">
        <h3 className="font-display text-base font-bold text-[#0F172A]">My Support Tickets ({tickets.length})</h3>
        {tickets.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-xs">
            No support tickets submitted yet.
          </div>
        ) : (
          tickets.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 text-xs shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#0F172A]">{t.subject}</span>
                <span className="capitalize font-semibold text-blue-700">{t.status.replace('_', ' ')}</span>
              </div>
              <div className="text-slate-500 capitalize">
                {t.category} {t.referenceId ? `· Ref ${t.referenceId}` : ''} · {formatTimestamp(t.createdAt)}
              </div>
              <p className="text-slate-700 leading-relaxed">{t.message}</p>
              {t.adminReply && (
                <div className="mt-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-blue-950">
                  <div className="text-[11px] font-semibold text-blue-800 mb-1">Support Response</div>
                  {t.adminReply}
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
