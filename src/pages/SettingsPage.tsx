import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { DemoAuthNotice } from '../components/DemoAuthNotice';
import type { DifficultyLevel, ThemePreference } from '../types/models';
import { ROLE_LABELS } from '../utils/format';

const SAMPLE_SENTENCE =
  'Hello! Welcome to EnglishMaster AI. Let us practice speaking clearly today.';

export function SettingsPage() {
  const { user, updateProfile, updatePreferences, deleteMyData } = useAuth();
  const { theme, setTheme } = useTheme();
  const tts = useSpeechSynthesis();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [college, setCollege] = useState(user?.college ?? '');
  const [targetRole, setTargetRole] = useState(user?.targetRole ?? '');
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [prefMessage, setPrefMessage] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [confirmDeleteAccountOpen, setConfirmDeleteAccountOpen] = useState(false);

  if (!user) return null;

  const handleSaveProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileError(null);
    setProfileMessage(null);
    try {
      updateProfile({ fullName, college, targetRole });
      setProfileMessage('Profile saved.');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to save profile.'
      );
    }
  };

  const handleThemeChange = (next: ThemePreference) => {
    setTheme(next);
    updatePreferences({ theme: next });
    setPrefMessage('Theme preference updated.');
  };

  const handleDifficultyChange = (next: DifficultyLevel) => {
    updatePreferences({ difficulty: next });
    setPrefMessage(`Default difficulty set to ${next}.`);
  };

  const handleVoiceChange = (voiceURI: string) => {
    updatePreferences({ ttsVoiceURI: voiceURI || null });
    setPrefMessage('Speech voice preference updated.');
  };

  const handleRateChange = (rate: number) => {
    updatePreferences({ ttsRate: rate });
  };

  const handleToggleMute = () => {
    const nextMuted = !user.preferences.ttsMuted;
    if (nextMuted) tts.stop();
    updatePreferences({ ttsMuted: nextMuted });
    setPrefMessage(nextMuted ? 'Text-to-speech muted.' : 'Text-to-speech unmuted.');
  };

  const handlePreviewVoice = () => {
    if (tts.speaking) {
      tts.stop();
      return;
    }
    tts.speak(SAMPLE_SENTENCE, {
      voiceURI: user.preferences.ttsVoiceURI,
      rate: user.preferences.ttsRate,
      muted: false,
    });
  };

  const handleConfirmClearData = () => {
    deleteMyData({ deleteAccount: false });
    setConfirmClearOpen(false);
    setPrefMessage('All saved practice records for your account were deleted.');
  };

  const handleConfirmDeleteAccount = () => {
    deleteMyData({ deleteAccount: true });
    setConfirmDeleteAccountOpen(false);
    navigate('/', { replace: true });
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Profile &amp; Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Manage your profile, theme, speaking difficulty, voice playback, and
          local data.
        </p>
      </div>

      {/* Profile section */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Profile
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {user.email}
          <span aria-hidden="true"> · </span>
          {ROLE_LABELS[user.role]} account
        </p>

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="settings-name"
              className="block text-sm font-medium text-slate-800 dark:text-slate-200"
            >
              Full name
            </label>
            <input
              id="settings-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-blue-400"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-college"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                College
              </label>
              <input
                id="settings-college"
                type="text"
                value={college}
                onChange={(e) => setCollege(e.target.value)}
                placeholder="Optional"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-blue-400"
              />
            </div>

            <div>
              <label
                htmlFor="settings-role"
                className="block text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Target role
              </label>
              <input
                id="settings-role"
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g., Frontend Intern"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-blue-400"
              />
            </div>
          </div>

          {profileError && (
            <p role="alert" className="text-sm text-red-600 dark:text-red-400">
              {profileError}
            </p>
          )}
          {profileMessage && (
            <p
              role="status"
              className="inline-flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              {profileMessage}
            </p>
          )}

          <div>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 transition-colors dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              Save Profile
            </button>
          </div>
        </form>
      </section>

      {/* Theme & Difficulty */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Appearance &amp; Practice Preferences
          </h2>
          {prefMessage && (
            <span
              role="status"
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400"
            >
              {prefMessage}
            </span>
          )}
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
            Theme
          </span>
          <div
            role="radiogroup"
            aria-label="Theme preference"
            className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 max-w-sm"
          >
            {(['light', 'dark', 'system'] as const).map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={theme === option}
                onClick={() => handleThemeChange(option)}
                className={`rounded-md px-3 py-2 text-sm font-medium capitalize transition-colors ${
                  theme === option
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-800 dark:text-slate-200">
            Default speaking difficulty
          </span>
          <div
            role="radiogroup"
            aria-label="Default speaking difficulty"
            className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1 max-w-sm"
          >
            {(['beginner', 'intermediate', 'advanced'] as const).map((level) => (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={user.preferences.difficulty === level}
                onClick={() => handleDifficultyChange(level)}
                className={`rounded-md px-3 py-2 text-sm font-medium capitalize transition-colors ${
                  user.preferences.difficulty === level
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {level}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            Adjusts vocabulary level and pacing inside conversation and
            interview practice.
          </p>
        </div>

        {/* Text-to-speech controls */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Voice &amp; Text-to-Speech
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Uses your browser&apos;s built-in speechSynthesis voices.
              </p>
            </div>
            <button
              type="button"
              onClick={handleToggleMute}
              aria-pressed={user.preferences.ttsMuted}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {user.preferences.ttsMuted ? (
                <>
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                  Muted
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  Audio enabled
                </>
              )}
            </button>
          </div>

          {!tts.supported ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              Your browser does not support speechSynthesis. Text replies will
              still display normally.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="settings-voice"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                >
                  Voice
                </label>
                <select
                  id="settings-voice"
                  value={user.preferences.ttsVoiceURI ?? ''}
                  onChange={(e) => handleVoiceChange(e.target.value)}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-blue-400"
                >
                  <option value="">Browser default voice</option>
                  {tts.voices.map((voice) => (
                    <option key={voice.voiceURI} value={voice.voiceURI}>
                      {voice.name} ({voice.lang})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="settings-rate"
                    className="block text-sm font-medium text-slate-800 dark:text-slate-200"
                  >
                    Playback speed
                  </label>
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {user.preferences.ttsRate.toFixed(1)}×
                  </span>
                </div>
                <input
                  id="settings-rate"
                  type="range"
                  min="0.6"
                  max="1.5"
                  step="0.1"
                  value={user.preferences.ttsRate}
                  onChange={(e) => handleRateChange(Number(e.target.value))}
                  className="mt-3 w-full accent-blue-700 dark:accent-blue-500"
                />
              </div>
            </div>
          )}

          {tts.supported && (
            <button
              type="button"
              onClick={handlePreviewVoice}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              {tts.speaking ? 'Stop preview' : 'Preview voice'}
            </button>
          )}
        </div>
      </section>

      {/* Privacy & Delete Data */}
      <section className="rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
          Your Data
        </h2>
        <DemoAuthNotice compact />
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="rounded-lg border border-red-300 dark:border-red-800 px-4 py-2 text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          >
            Delete my practice data
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteAccountOpen(true)}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors"
          >
            Delete my account
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Delete all practice data?"
        description="This permanently removes your saved conversations, interviews, feedback, technical explanations, and progress counters from this browser. Your account sign-in will stay active."
        confirmLabel="Delete practice data"
        destructive
        onConfirm={handleConfirmClearData}
        onCancel={() => setConfirmClearOpen(false)}
      />

      <ConfirmDialog
        open={confirmDeleteAccountOpen}
        title="Delete your account?"
        description="This permanently removes your demo account and all practice records stored in this browser. You will be signed out immediately."
        confirmLabel="Delete account"
        destructive
        onConfirm={handleConfirmDeleteAccount}
        onCancel={() => setConfirmDeleteAccountOpen(false)}
      />
    </div>
  );
}
