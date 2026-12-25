import { useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import type { ProvidersStatus } from '../types/index.ts';

interface LiveModeModalProps {
  open: boolean;
  providers: ProvidersStatus | null;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export function LiveModeModal({ open, providers, onCancel, onConfirm }: LiveModeModalProps) {
  const [ack1, setAck1] = useState(false);
  const [ack2, setAck2] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const canProceed = ack1 && ack2 && !busy;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2.5 text-amber-600">
            <ShieldAlert className="w-5 h-5 shrink-0" />
            <h3 className="font-display text-lg font-semibold text-slate-900">Confirm Live Trading Mode</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-3 text-sm text-slate-600 leading-relaxed">
          Switching to Live Mode separates your real-money broker view from your virtual demo balance. Live orders carry risk of capital loss and require verified broker API credentials on the server.
        </p>

        <div className="mt-4 rounded-lg border border-slate-200 bg-[#F5F5F5] p-3.5 text-xs space-y-1.5 text-slate-700">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">MT5 Forex Bridge</span>
            <span className={providers?.mt5Forex.configured ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
              {providers?.mt5Forex.configured ? 'Configured' : 'Not configured (orders locked)'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Binance Crypto API</span>
            <span className={providers?.binanceCrypto.configured ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
              {providers?.binanceCrypto.configured ? `Configured (${providers.binanceCrypto.environment})` : 'Not configured (orders locked)'}
            </span>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={ack1}
              onChange={(e) => setAck1(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-blue-600"
            />
            <span>I understand Forex and cryptocurrency trading involves substantial risk of loss and no profits are guaranteed.</span>
          </label>
          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={ack2}
              onChange={(e) => setAck2(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-blue-600"
            />
            <span>I confirm Demo Mode and Live Mode balances remain strictly separated and real orders stay disabled without verified brokers.</span>
          </label>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            Stay in Demo
          </button>
          <button
            type="button"
            disabled={!canProceed}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            {busy ? 'Confirming...' : 'Enable Live View'}
          </button>
        </div>
      </div>
    </div>
  );
}
