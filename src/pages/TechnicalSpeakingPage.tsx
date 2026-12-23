import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Code2,
  ListChecks,
  Loader2,
  MessageSquareText,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { aiService, type TechnicalPromptPayload } from '../services/ai';
import { storageService } from '../services/storage';
import type {
  AccessContext,
  AIFeedback,
  ClarityHint,
  DifficultyLevel,
  GrammarCorrection,
  SpeakingSession,
  TechnicalTopic,
} from '../types/models';
import {
  buildApproximateClarityHint,
  getDifficultySpeechRate,
} from '../utils/clarity';
import { createId } from '../utils/crypto';
import {
  DIFFICULTY_LABELS,
  TECHNICAL_TOPIC_LABELS,
  formatMinutes,
  formatShortDate,
} from '../utils/format';
import { applyTechnicalSessionCompletion } from '../utils/progress';
import { GrammarCorrectionCard } from '../components/GrammarCorrectionCard';

const TECHNICAL_TOPICS: TechnicalTopic[] = [
  'python',
  'java',
  'c',
  'sql',
  'dbms',
  'data_structures',
  'ai_ml',
  'react',
  'software_development',
  'personal_projects',
];

const DIFFICULTIES: DifficultyLevel[] = [
  'beginner',
  'intermediate',
  'advanced',
];

type ViewMode = 'setup' | 'practice' | 'result';

interface ActiveResultExtras {
  correction: GrammarCorrection | null;
  recommendations: string[];
}

function scoreBarClass(score: number): string {
  if (score >= 8) return 'bg-emerald-600 dark:bg-emerald-500';
  if (score >= 5) return 'bg-blue-600 dark:bg-blue-500';
  return 'bg-amber-600 dark:bg-amber-500';
}

function clarityBadgeStyle(level: ClarityHint['level']): string {
  switch (level) {
    case 'clear':
      return 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300';
    case 'moderate':
      return 'border-blue-200 dark:border-blue-900/60 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300';
    case 'needs_review':
      return 'border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300';
  }
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function TechnicalSpeakingPage() {
  const { user, updatePreferences } = useAuth();
  const speech = useSpeechRecognition();
  const tts = useSpeechSynthesis();

  const ctx = useMemo<AccessContext | null>(
    () => (user ? { userId: user.id, role: user.role } : null),
    [user]
  );

  const [sessions, setSessions] = useState<SpeakingSession[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('setup');

  // Setup state
  const [topic, setTopic] = useState<TechnicalTopic>('react');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(
    user?.preferences.difficulty ?? 'intermediate'
  );
  const [useCustomPrompt, setUseCustomPrompt] = useState(false);
  const [customPrompt, setCustomPrompt] = useState('');

  // Active practice state
  const [activePrompt, setActivePrompt] =
    useState<TechnicalPromptPayload | null>(null);
  const [transcript, setTranscript] = useState('');
  const [inputMode, setInputMode] = useState<'speech' | 'typed'>('typed');
  const [pendingClarity, setPendingClarity] = useState<ClarityHint | null>(
    null
  );

  // Result state
  const [activeSession, setActiveSession] = useState<SpeakingSession | null>(
    null
  );
  const [resultExtras, setResultExtras] = useState<ActiveResultExtras>({
    correction: null,
    recommendations: [],
  });

  // Loading & error state
  const [loadingPrompt, setLoadingPrompt] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryAction, setRetryAction] = useState<'prompt' | 'evaluate' | null>(
    null
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const practiceStartRef = useRef<number>(Date.now());
  const topRef = useRef<HTMLDivElement>(null);

  const ttsMuted = Boolean(user?.preferences.ttsMuted);
  const activeDifficulty =
    viewMode === 'result' && activeSession
      ? activeSession.difficulty
      : difficulty;
  const effectiveRate = getDifficultySpeechRate(
    user?.preferences.ttsRate ?? 1.0,
    activeDifficulty
  );

  const refreshSessions = useCallback(() => {
    if (!ctx) return;
    setSessions(storageService.speakingSessions.list(ctx));
  }, [ctx]);

  useEffect(() => {
    refreshSessions();
  }, [refreshSessions]);

  useEffect(() => {
    return () => {
      speech.stop();
      tts.stop();
    };
  }, [speech.stop, tts.stop]);

  const speakText = useCallback(
    (text: string, level: DifficultyLevel) => {
      if (!tts.supported || ttsMuted || !text.trim()) return;
      tts.speak(text, {
        voiceURI: user?.preferences.ttsVoiceURI,
        rate: getDifficultySpeechRate(user?.preferences.ttsRate ?? 1.0, level),
        muted: ttsMuted,
      });
    },
    [tts, ttsMuted, user?.preferences.ttsRate, user?.preferences.ttsVoiceURI]
  );

  const toggleMute = async () => {
    if (!user) return;
    const nextMuted = !ttsMuted;
    if (nextMuted) {
      tts.stop();
    }
    await updatePreferences({ ttsMuted: nextMuted });
  };

  const resetComposer = useCallback(() => {
    speech.stop();
    speech.resetConfidence();
    setTranscript('');
    setInputMode('typed');
    setPendingClarity(null);
  }, [speech]);

  const openSetup = () => {
    speech.stop();
    tts.stop();
    setError(null);
    setRetryAction(null);
    setStatusMessage(null);
    setViewMode('setup');
  };

  const handleGeneratePrompt = async (excludeTitle?: string) => {
    if (!ctx) return;
    setError(null);
    setRetryAction(null);
    setStatusMessage(null);
    tts.stop();

    if (useCustomPrompt && viewMode === 'setup') {
      const cleaned = customPrompt.trim();
      if (!cleaned) {
        setError('Please enter your custom prompt or switch to AI-generated prompt.');
        return;
      }
      setActivePrompt({
        conceptTitle: `${TECHNICAL_TOPIC_LABELS[topic]} prompt`,
        prompt: cleaned,
        hintKeywords: [],
      });
      resetComposer();
      practiceStartRef.current = Date.now();
      setViewMode('practice');
      speakText(cleaned, difficulty);
      return;
    }

    setLoadingPrompt(true);
    try {
      const promptPayload = await aiService.generateTechnicalPrompt(
        topic,
        difficulty,
        excludeTitle
      );
      setActivePrompt(promptPayload);
      resetComposer();
      practiceStartRef.current = Date.now();
      setViewMode('practice');
      speakText(promptPayload.prompt, difficulty);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not generate a speaking prompt. Please try again.';
      setError(message);
      setRetryAction('prompt');
    } finally {
      setLoadingPrompt(false);
    }
  };

  const toggleRecording = () => {
    if (!speech.supported) return;
    if (speech.listening) {
      speech.stop();
      return;
    }
    tts.stop();
    speech.clearError();
    speech.start((finalText, avgConfidence) => {
      setTranscript((prev) => {
        const prefix = prev.trim();
        return prefix ? `${prefix} ${finalText}` : finalText;
      });
      setInputMode('speech');
      setPendingClarity(buildApproximateClarityHint(avgConfidence, finalText));
    });
  };

  const handleEvaluate = async (event?: FormEvent) => {
    if (event) event.preventDefault();
    if (!ctx || !user || !activePrompt) return;

    const cleanedExplanation = transcript.trim();
    if (!cleanedExplanation) {
      setError('Please speak or type your explanation before evaluating.');
      setRetryAction(null);
      return;
    }

    speech.stop();
    tts.stop();
    setEvaluating(true);
    setError(null);
    setRetryAction(null);
    setStatusMessage(null);

    try {
      const result = await aiService.evaluateTechnicalExplanation({
        topic,
        difficulty,
        prompt: activePrompt.prompt,
        explanation: cleanedExplanation,
      });

      const now = new Date();
      const durationSeconds = Math.max(
        30,
        Math.round((now.getTime() - practiceStartRef.current) / 1000)
      );
      const computedClarity =
        inputMode === 'speech'
          ? (pendingClarity ??
            buildApproximateClarityHint(
              speech.averageConfidence,
              cleanedExplanation
            ))
          : undefined;

      const sessionRecord: SpeakingSession = {
        id: createId('tech'),
        userId: user.id,
        topic,
        prompt: activePrompt.prompt,
        difficulty,
        transcript: cleanedExplanation,
        inputMode,
        durationSeconds,
        technicalCorrectnessScore: result.technicalCorrectnessScore,
        technicalFeedback: result.technicalFeedback,
        communicationScore: result.communicationScore,
        communicationFeedback: result.communicationFeedback,
        missingKeyPoints: result.missingKeyPoints,
        clarityHint: computedClarity,
        createdAt: now.toISOString(),
      };

      storageService.speakingSessions.save(ctx, sessionRecord);

      const feedbackRecord: AIFeedback = {
        id: createId('fb'),
        userId: user.id,
        sourceType: 'technical',
        sourceId: sessionRecord.id,
        title: `${TECHNICAL_TOPIC_LABELS[topic]} — ${activePrompt.conceptTitle}`,
        corrections: result.correction ? [result.correction] : [],
        vocabularySuggestions: result.correction?.betterVocabulary ?? [],
        recommendations: result.recommendations,
        clarityHints: computedClarity ? [computedClarity] : [],
        createdAt: now.toISOString(),
      };
      storageService.feedback.save(ctx, feedbackRecord);

      const currentProgress = storageService.progress.getForUser(ctx, user.id);
      const updatedProgress = applyTechnicalSessionCompletion(currentProgress, {
        topic,
        durationSeconds,
        newVocabulary: result.correction?.betterVocabulary ?? [],
        mistakeCategories: result.correction?.mistakeCategory
          ? [result.correction.mistakeCategory]
          : [],
        now,
      });
      storageService.progress.save(ctx, updatedProgress);

      setActiveSession(sessionRecord);
      setResultExtras({
        correction: result.correction,
        recommendations: result.recommendations,
      });
      setViewMode('result');
      setStatusMessage('Technical explanation evaluated and saved to your history.');
      refreshSessions();
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not evaluate your explanation. Please retry.';
      setError(message);
      setRetryAction('evaluate');
    } finally {
      setEvaluating(false);
    }
  };

  const openSavedSession = (session: SpeakingSession) => {
    if (!ctx) return;
    speech.stop();
    tts.stop();
    setError(null);
    setRetryAction(null);
    setStatusMessage(null);

    const feedbackList = storageService.feedback.list(ctx);
    const linked = feedbackList.find(
      (item) => item.sourceType === 'technical' && item.sourceId === session.id
    );

    setTopic(session.topic);
    setDifficulty(session.difficulty);
    setActivePrompt({
      conceptTitle: linked?.title.split(' — ')[1] ?? TECHNICAL_TOPIC_LABELS[session.topic],
      prompt: session.prompt,
      hintKeywords: [],
    });
    setActiveSession(session);
    setResultExtras({
      correction: linked?.corrections[0] ?? null,
      recommendations: linked?.recommendations ?? [],
    });
    setViewMode('result');
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleRetrySamePrompt = () => {
    if (!activePrompt) return;
    setError(null);
    setRetryAction(null);
    setStatusMessage(null);
    resetComposer();
    practiceStartRef.current = Date.now();
    setViewMode('practice');
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleRetryAction = () => {
    if (retryAction === 'prompt') {
      void handleGeneratePrompt(activePrompt?.conceptTitle);
    } else if (retryAction === 'evaluate') {
      void handleEvaluate();
    }
  };

  const wordCount = countWords(transcript);

  return (
    <div ref={topRef} className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Technical Speaking Practice
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Explain core CS concepts or your personal projects aloud and get
            scored on both technical correctness and English clarity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tts.supported && (
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={ttsMuted}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {ttsMuted ? (
                <>
                  <VolumeX className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>Voice muted</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                  <span>Voice on · {effectiveRate.toFixed(1)}×</span>
                </>
              )}
            </button>
          )}
          {viewMode !== 'setup' && (
            <button
              type="button"
              onClick={openSetup}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-slate-950"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Choose Topic</span>
            </button>
          )}
        </div>
      </div>

      {/* Alerts */}
      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-sm text-red-800 dark:text-red-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
          {retryAction && (
            <button
              type="button"
              onClick={handleRetryAction}
              disabled={loadingPrompt || evaluating}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        {/* Main Column */}
        <div className="min-w-0 space-y-6">
          {viewMode === 'setup' && (
            <section
              aria-labelledby="tech-setup-heading"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-6"
            >
              <div>
                <h2
                  id="tech-setup-heading"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Pick a technical topic
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Gemini generates a focused 60–90 second explanation prompt, or
                  you can type your own question below.
                </p>
              </div>

              <fieldset className="space-y-2.5">
                <legend className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Topic
                </legend>
                <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                  {TECHNICAL_TOPICS.map((item) => {
                    const selected = topic === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setTopic(item)}
                        aria-pressed={selected}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 text-blue-800 dark:border-blue-500 dark:bg-blue-950/30 dark:text-blue-200'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <span className="truncate">{TECHNICAL_TOPIC_LABELS[item]}</span>
                        {selected && (
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Difficulty
                </legend>
                <div className="flex flex-wrap gap-2">
                  {DIFFICULTIES.map((level) => {
                    const selected = difficulty === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => setDifficulty(level)}
                        aria-pressed={selected}
                        className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                          selected
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {DIFFICULTY_LABELS[level]}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="space-y-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomPrompt}
                    onChange={(e) => setUseCustomPrompt(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>Use my own custom prompt (e.g., my personal project)</span>
                </label>

                {useCustomPrompt && (
                  <textarea
                    rows={2}
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder="e.g., Explain the architecture of my final-year attendance tracker app and why I chose PostgreSQL over MongoDB."
                    aria-label="Custom speaking prompt"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Evaluates technical accuracy, English clarity, missing key
                  points, and grammar tips.
                </p>
                <button
                  type="button"
                  onClick={() => void handleGeneratePrompt()}
                  disabled={loadingPrompt}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-60 dark:focus:ring-offset-slate-900"
                >
                  {loadingPrompt ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Generating prompt…</span>
                    </>
                  ) : (
                    <>
                      <Code2 className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {useCustomPrompt ? 'Start Practice' : 'Get Speaking Prompt'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </section>
          )}

          {viewMode === 'practice' && activePrompt && (
            <div className="space-y-5">
              {/* Prompt Card */}
              <section
                aria-label="Technical speaking prompt"
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-blue-700 dark:text-blue-400">
                      {TECHNICAL_TOPIC_LABELS[topic]}
                    </span>
                    <span>·</span>
                    <span>{DIFFICULTY_LABELS[difficulty]}</span>
                    <span>·</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {activePrompt.conceptTitle}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {tts.supported && (
                      <button
                        type="button"
                        onClick={() => {
                          if (tts.speaking) {
                            tts.stop();
                          } else {
                            speakText(activePrompt.prompt, difficulty);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {tts.speaking ? (
                          <>
                            <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Listen</span>
                          </>
                        )}
                      </button>
                    )}

                    {!useCustomPrompt && (
                      <button
                        type="button"
                        onClick={() =>
                          void handleGeneratePrompt(activePrompt.conceptTitle)
                        }
                        disabled={loadingPrompt || evaluating}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${loadingPrompt ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>New prompt</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-lg font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                  {activePrompt.prompt}
                </p>

                {activePrompt.hintKeywords.length > 0 && (
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Key terms to consider
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {activePrompt.hintKeywords.map((kw) => (
                        <span
                          key={kw}
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300"
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>

              {/* Explanation Workspace */}
              <form
                onSubmit={(e) => void handleEvaluate(e)}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="tech-explanation-input"
                    className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                  >
                    Your explanation
                  </label>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {wordCount} {wordCount === 1 ? 'word' : 'words'}
                    {inputMode === 'speech' ? ' · from mic (editable)' : ''}
                  </span>
                </div>

                {!speech.supported && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                    Voice input (Web Speech API) is not supported in this
                    browser. Please type your technical explanation below.
                  </div>
                )}

                {speech.error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300"
                  >
                    {speech.error}
                  </div>
                )}

                <textarea
                  id="tech-explanation-input"
                  rows={6}
                  value={transcript}
                  onChange={(e) => {
                    setTranscript(e.target.value);
                    if (!e.target.value.trim()) {
                      setInputMode('typed');
                      setPendingClarity(null);
                    }
                  }}
                  disabled={evaluating}
                  placeholder="Start with a clear one-sentence definition, walk through how it works or a quick example, and mention trade-offs or use cases…"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-3 text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-60"
                />

                {speech.listening && (
                  <div className="flex items-center gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/30 px-3.5 py-2 text-xs text-red-700 dark:text-red-300">
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-red-500 animate-mic-pulse shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      Listening…{' '}
                      {speech.interimTranscript
                        ? `"${speech.interimTranscript}"`
                        : 'Explain the concept at a natural pace.'}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={toggleRecording}
                    disabled={!speech.supported || evaluating}
                    aria-pressed={speech.listening}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50 ${
                      speech.listening
                        ? 'border-red-500 bg-red-600 text-white hover:bg-red-700'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {speech.listening ? (
                      <>
                        <MicOff className="h-4 w-4" aria-hidden="true" />
                        <span>Stop Recording</span>
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4" aria-hidden="true" />
                        <span>Speak Explanation</span>
                      </>
                    )}
                  </button>

                  <button
                    type="submit"
                    disabled={evaluating || !transcript.trim()}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-60 dark:focus:ring-offset-slate-900"
                  >
                    {evaluating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Evaluating…</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        <span>Evaluate Explanation</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {viewMode === 'result' && activeSession && (
            <div className="space-y-5">
              {/* Dual Evaluation Card */}
              <section
                aria-label="Technical speaking evaluation"
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
              >
                <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Evaluated
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{TECHNICAL_TOPIC_LABELS[activeSession.topic]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{DIFFICULTY_LABELS[activeSession.difficulty]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatMinutes(activeSession.durationSeconds)}</span>
                  </div>
                  <p className="mt-2 text-base font-semibold leading-relaxed text-slate-900 dark:text-slate-100">
                    {activeSession.prompt}
                  </p>
                </div>

                {/* Dual Scores */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Code2
                          className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                          Technical Correctness
                        </h3>
                      </div>
                      <span className="shrink-0 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {activeSession.technicalCorrectnessScore}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          /10
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full ${scoreBarClass(
                          activeSession.technicalCorrectnessScore
                        )}`}
                        style={{
                          width: `${activeSession.technicalCorrectnessScore * 10}%`,
                        }}
                      />
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {activeSession.technicalFeedback}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <MessageSquareText
                          className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                          aria-hidden="true"
                        />
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                          English Communication
                        </h3>
                      </div>
                      <span className="shrink-0 font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {activeSession.communicationScore}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          /10
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full ${scoreBarClass(
                          activeSession.communicationScore
                        )}`}
                        style={{
                          width: `${activeSession.communicationScore * 10}%`,
                        }}
                      />
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      {activeSession.communicationFeedback}
                    </p>
                  </div>
                </div>

                {/* Missing Key Points */}
                <div
                  className={`rounded-lg border p-4 ${
                    activeSession.missingKeyPoints.length > 0
                      ? 'border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20'
                      : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20'
                  }`}
                >
                  <h3
                    className={`flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${
                      activeSession.missingKeyPoints.length > 0
                        ? 'text-amber-800 dark:text-amber-300'
                        : 'text-emerald-800 dark:text-emerald-300'
                    }`}
                  >
                    <ListChecks className="h-4 w-4" aria-hidden="true" />
                    <span>Missing key points to cover next time</span>
                  </h3>
                  {activeSession.missingKeyPoints.length > 0 ? (
                    <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 list-disc pl-4">
                      {activeSession.missingKeyPoints.map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-xs text-emerald-800 dark:text-emerald-300">
                      Great coverage — no major missing key points were flagged.
                    </p>
                  )}
                </div>

                {/* Transcript */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Your explanation ({activeSession.inputMode})
                  </p>
                  <p className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    {activeSession.transcript}
                  </p>
                </div>

                {activeSession.clarityHint && (
                  <div
                    className={`rounded-lg border px-3.5 py-2.5 text-xs ${clarityBadgeStyle(
                      activeSession.clarityHint.level
                    )}`}
                  >
                    <span className="font-semibold">
                      Clarity hint (approximate — speech recognition only):
                    </span>{' '}
                    {activeSession.clarityHint.message}
                  </div>
                )}

                {resultExtras.correction && (
                  <GrammarCorrectionCard
                    correction={resultExtras.correction}
                    defaultExpanded
                  />
                )}

                {resultExtras.recommendations.length > 0 && (
                  <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                      <TrendingUp className="h-4 w-4" aria-hidden="true" />
                      <span>Next steps</span>
                    </h3>
                    <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 list-decimal pl-4">
                      {resultExtras.recommendations.map((rec, idx) => (
                        <li key={idx}>{rec}</li>
                      ))}
                    </ol>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <button
                    type="button"
                    onClick={handleRetrySamePrompt}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry same prompt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleGeneratePrompt(activePrompt?.conceptTitle)
                    }
                    disabled={loadingPrompt}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
                  >
                    {loadingPrompt ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>New prompt</span>
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Saved Sessions Sidebar */}
        <aside
          aria-label="Saved technical explanations"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 h-fit space-y-3"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Your explanations
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {sessions.length}
            </span>
          </div>

          {sessions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No technical speaking sessions yet. Pick a topic to begin.
            </p>
          ) : (
            <ul className="space-y-2">
              {sessions.map((item) => {
                const isActive =
                  viewMode === 'result' && activeSession?.id === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openSavedSession(item)}
                      className={`w-full rounded-lg border p-3 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                        isActive
                          ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {TECHNICAL_TOPIC_LABELS[item.topic]}
                        </span>
                        <ChevronRight
                          className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                        {item.prompt}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatShortDate(item.createdAt)}
                        </span>
                        <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          T:{item.technicalCorrectnessScore} · C:
                          {item.communicationScore}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
}
