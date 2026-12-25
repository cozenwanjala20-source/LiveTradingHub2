interface LogoProps {
  compact?: boolean;
  className?: string;
}

export function Logo({ compact = false, className = '' }: LogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width={compact ? 26 : 30}
        height={compact ? 26 : 30}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="36" height="36" rx="9" fill="#0F172A" />
        <rect x="7" y="20" width="4" height="9" rx="1.2" fill="#1D4ED8" />
        <rect x="13" y="16" width="4" height="13" rx="1.2" fill="#2563EB" />
        <rect x="19" y="12" width="4" height="17" rx="1.2" fill="#3B82F6" />
        <rect x="25" y="7" width="4" height="22" rx="1.2" fill="#10B981" />
        <path
          d="M8.5 17L15 12.5L21 8.5L27 5"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span className="font-display text-[17px] font-bold tracking-tight text-[#0F172A]">
          Live<span className="text-blue-600">Market</span>Hub
        </span>
      )}
    </span>
  );
}
