import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Briefcase,
  Code2,
  MessageSquare,
  Settings,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { storageService } from '../services/storage';
import { DIFFICULTY_LABELS, ROLE_LABELS } from '../utils/format';

export function DashboardPage() {
  const { user } = useAuth();
  if (!user) return null;

  const progress = storageService.progress.getForUser(
    { userId: user.id, role: user.role },
    user.id
  );

  const metrics = [
    {
      label: 'Speaking minutes',
      value: progress.totalSpeakingMinutes.toString(),
      hint: 'Total recorded time',
    },
    {
      label: 'Conversations',
      value: progress.completedConversations.toString(),
      hint: 'Completed chats',
    },
    {
      label: 'Mock interviews',
      value: progress.completedInterviews.toString(),
      hint: 'Finished sessions',
    },
    {
      label: 'Technical topics',
      value: progress.technicalTopicsPracticed.length.toString(),
      hint: 'Out of 10 subjects',
    },
  ];

  const practiceModules = [
    {
      to: '/conversation',
      title: 'AI Conversation Partner',
      description: 'Daily life, travel, college, and workplace speaking practice.',
      icon: MessageSquare,
    },
    {
      to: '/interview',
      title: 'AI Mock Interview',
      description: 'HR, technical, internship, fresher, and project questions.',
      icon: Briefcase,
    },
    {
      to: '/technical',
      title: 'Technical Speaking',
      description: 'Explain CS concepts aloud and review technical clarity.',
      icon: Code2,
    },
  ];

  const firstName = user.fullName.split(' ')[0] || user.fullName;

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-slate-200 dark:border-slate-800 pb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Welcome, {firstName}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {ROLE_LABELS[user.role]} account
            <span aria-hidden="true"> · </span>
            Default difficulty: {DIFFICULTY_LABELS[user.preferences.difficulty]}
            {user.targetRole ? (
              <>
                <span aria-hidden="true"> · </span>
                Goal: {user.targetRole}
              </>
            ) : null}
          </p>
        </div>
        <Link
          to="/settings"
          className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap self-start sm:self-auto"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          Preferences
        </Link>
      </section>

      {/* Key metrics from real storage (empty until practice modules are run) */}
      <section aria-label="Progress summary">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
            >
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {metric.label}
              </p>
              <p className="mt-2 font-mono text-3xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {metric.value}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {metric.hint}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Practice workspaces */}
      <section aria-label="Practice workspaces">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Practice modules
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {practiceModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.to}
                to={mod.to}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
              >
                <div>
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {mod.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {mod.description}
                  </p>
                </div>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-blue-700 dark:text-blue-400">
                  Open module
                  <ArrowRight
                    className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Honest empty state for charts & recent activity */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Recent activity &amp; weekly chart
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          No practice sessions have been recorded yet. Your weekly speaking
          chart, common grammar mistakes, vocabulary learned, and recent activity
          will populate automatically once the AI practice modules are built and
          you complete a session.
        </p>
      </section>
    </div>
  );
}
