import type { InterviewEvaluation } from '../types/models';

interface InterviewScoreGridProps {
  evaluation: InterviewEvaluation;
  compact?: boolean;
}

function scoreColor(score: number): string {
  if (score >= 8) return 'bg-emerald-600 dark:bg-emerald-500';
  if (score >= 5) return 'bg-blue-600 dark:bg-blue-500';
  return 'bg-amber-600 dark:bg-amber-500';
}

export function InterviewScoreGrid({
  evaluation,
  compact = false,
}: InterviewScoreGridProps) {
  const rows = [
    { key: 'grammar', label: 'Grammar', data: evaluation.grammar },
    { key: 'vocabulary', label: 'Vocabulary', data: evaluation.vocabulary },
    { key: 'relevance', label: 'Relevance', data: evaluation.relevance },
    { key: 'clarity', label: 'Clarity', data: evaluation.clarity },
    {
      key: 'answerStructure',
      label: 'Answer Structure',
      data: evaluation.answerStructure,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Answer average
          </p>
          <p className="mt-0.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {evaluation.feedbackSummary}
          </p>
        </div>
        <span className="shrink-0 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
          {evaluation.averageScore.toFixed(1)}
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
            /10
          </span>
        </span>
      </div>

      <div className={`grid gap-3 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
        {rows.map((row) => (
          <div
            key={row.key}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {row.label}
              </span>
              <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {row.data.score}/10
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full ${scoreColor(row.data.score)}`}
                style={{ width: `${row.data.score * 10}%` }}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {row.data.reason}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 p-3.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
        <p className="font-semibold text-blue-800 dark:text-blue-300 uppercase tracking-wide text-[10px]">
          Stronger example answer
        </p>
        <p className="mt-1">{evaluation.improvedAnswerExample}</p>
      </div>
    </div>
  );
}
