import { useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles } from 'lucide-react';
import type { ClarityHint, GrammarCorrection } from '../types/models';

interface GrammarCorrectionCardProps {
  correction: GrammarCorrection;
  clarityHint?: ClarityHint;
  defaultExpanded?: boolean;
}

export function GrammarCorrectionCard({
  correction,
  clarityHint,
  defaultExpanded = false,
}: GrammarCorrectionCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const hasChange =
    correction.originalSentence.trim().toLowerCase() !==
    correction.correctedSentence.trim().toLowerCase();

  return (
    <div className="mt-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-left text-xs text-slate-700 dark:text-slate-300">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60 rounded-lg transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <Sparkles
            className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400"
            aria-hidden="true"
          />
          <span className="truncate">
            {hasChange ? 'Grammar & phrasing tip' : 'Great sentence — polish options'}
          </span>
          {correction.mistakeCategory &&
            correction.mistakeCategory.toLowerCase() !== 'none' && (
              <span className="shrink-0 rounded border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                {correction.mistakeCategory}
              </span>
            )}
        </span>
        {expanded ? (
          <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 px-3 py-3 leading-relaxed">
          <div>
            <p className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide text-[10px]">
              Original sentence
            </p>
            <p className="mt-0.5 text-slate-700 dark:text-slate-300">
              {correction.originalSentence}
            </p>
          </div>

          <div>
            <p className="font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide text-[10px]">
              Corrected sentence
            </p>
            <p className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">
              {correction.correctedSentence}
            </p>
          </div>

          <div>
            <p className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide text-[10px]">
              Why
            </p>
            <p className="mt-0.5">{correction.explanation}</p>
          </div>

          {correction.betterVocabulary.length > 0 && (
            <div>
              <p className="font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide text-[10px]">
                Better vocabulary
              </p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {correction.betterVocabulary.map((word) => (
                  <span
                    key={word}
                    className="rounded border border-blue-200 dark:border-blue-900/60 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 text-[11px] font-medium text-blue-800 dark:text-blue-300"
                  >
                    {word}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="font-semibold text-blue-700 dark:text-blue-400 uppercase tracking-wide text-[10px]">
              Improved natural phrasing
            </p>
            <p className="mt-0.5 italic text-slate-800 dark:text-slate-200">
              “{correction.improvedSentence}”
            </p>
          </div>

          {clarityHint && (
            <div className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 px-2.5 py-2 text-[11px] text-slate-600 dark:text-slate-400">
              <strong className="font-semibold text-slate-700 dark:text-slate-200">
                Recognition clarity (approximate):
              </strong>{' '}
              {clarityHint.message}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
