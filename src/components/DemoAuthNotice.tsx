import { Info } from 'lucide-react';

interface DemoAuthNoticeProps {
  compact?: boolean;
}

export function DemoAuthNotice({ compact = false }: DemoAuthNoticeProps) {
  return (
    <div
      role="note"
      className={`flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200 ${
        compact ? 'px-3 py-2 text-xs' : 'px-4 py-3 text-sm'
      }`}
    >
      <Info
        className={`shrink-0 mt-0.5 text-amber-700 dark:text-amber-400 ${
          compact ? 'h-3.5 w-3.5' : 'h-4 w-4'
        }`}
        aria-hidden="true"
      />
      <p className="leading-relaxed">
        <strong className="font-semibold">Demo auth — not production-secure.</strong>{' '}
        Accounts are hashed with Web Crypto PBKDF2 and stored locally in your
        browser. Do not reuse a real password.
      </p>
    </div>
  );
}
