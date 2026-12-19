import { Link } from 'react-router-dom';
import { ArrowRight, type LucideIcon } from 'lucide-react';

interface ModuleReadyPlaceholderProps {
  icon: LucideIcon;
  title: string;
  description: string;
  plannedItems: string[];
  secondaryNote?: string;
}

export function ModuleReadyPlaceholder({
  icon: Icon,
  title,
  description,
  plannedItems,
  secondaryNote,
}: ModuleReadyPlaceholderProps) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>

      <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
        {title}
      </h1>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
        {description}
      </p>

      <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-5">
        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Scheduled in the next build step
        </p>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 text-sm text-slate-600 dark:text-slate-400">
          {plannedItems.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600 dark:bg-blue-400"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {secondaryNote && (
        <p className="mt-5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {secondaryNote}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 transition-colors dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap"
        >
          Back to Dashboard
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <Link
          to="/settings"
          className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          Configure Preferences
        </Link>
      </div>
    </div>
  );
}
