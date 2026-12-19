import { useAuth } from '../hooks/useAuth';
import { storageService } from '../services/storage';
import { formatShortDate, ROLE_LABELS } from '../utils/format';

export function HistoryPage() {
  const { user } = useAuth();
  if (!user) return null;

  const ctx = { userId: user.id, role: user.role };
  const conversations = storageService.conversations.list(ctx);
  const interviews = storageService.interviews.list(ctx);
  const speakingSessions = storageService.speakingSessions.list(ctx);
  const visibleUsers = storageService.users.list(ctx);

  const totalSessions =
    conversations.length + interviews.length + speakingSessions.length;

  return (
    <div className="space-y-6">
      <section className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Learning History
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Access scope:{' '}
          <strong className="font-medium text-slate-900 dark:text-slate-100">
            {user.role === 'admin'
              ? 'All local accounts (Admin view)'
              : 'Your account only (Student view)'}
          </strong>
          <span aria-hidden="true"> · </span>
          <span className="tabular-nums">{totalSessions}</span> recorded
          sessions
        </p>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Conversations
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {conversations.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Mock interviews
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {interviews.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Technical explanations
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {speakingSessions.length}
          </p>
        </div>
      </div>

      {totalSessions === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            No sessions saved yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Completed conversations, mock interviews, and technical speaking
            sessions will appear here with filters and replay options once those
            features are enabled.
          </p>
        </div>
      ) : null}

      {user.role === 'admin' && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Registered local accounts
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Visible because you are signed in with the admin role.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-2.5 pr-4 font-medium">Name</th>
                  <th className="py-2.5 pr-4 font-medium">Email</th>
                  <th className="py-2.5 pr-4 font-medium">Role</th>
                  <th className="py-2.5 text-right font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {visibleUsers.map((account) => (
                  <tr
                    key={account.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-slate-100">
                      {account.fullName}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-400">
                      {account.email}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-400">
                      {ROLE_LABELS[account.role]}
                    </td>
                    <td className="py-3 text-right font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatShortDate(account.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
