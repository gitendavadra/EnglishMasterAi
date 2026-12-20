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
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Sparkles,
  TrendingUp,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { aiService } from '../services/ai';
import { storageService } from '../services/storage';
import type {
  AccessContext,
  AIFeedback,
  ClarityHint,
  DifficultyLevel,
  InterviewAnswer,
  InterviewQuestion,
  InterviewSession,
  InterviewType,
} from '../types/models';
import {
  buildApproximateClarityHint,
  getDifficultySpeechRate,
} from '../utils/clarity';
import { createId } from '../utils/crypto';
import {
  DIFFICULTY_LABELS,
  INTERVIEW_TYPE_LABELS,
  formatMinutes,
  formatShortDate,
} from '../utils/format';
import { applyInterviewCompletion } from '../utils/progress';
import { InterviewScoreGrid } from '../components/InterviewScoreGrid';

const INTERVIEW_TYPES: InterviewType[] = [
  'hr',
  'technical',
  'internship',
  'fresher',
  'project_explanation',
];

const INTERVIEW_TYPE_HINTS: Record<InterviewType, string> = {
  hr: 'Behavioral questions, teamwork, strengths, and culture fit.',
  technical: 'Core CS concepts, problem-solving approach, and trade-offs.',
  internship: 'Learning mindset, coursework, curiosity, and readiness.',
  fresher: 'Campus-to-corporate transition, fundamentals, and communication.',
  project_explanation: 'Architecture, your role, challenges, and impact.',
};

const DIFFICULTIES: DifficultyLevel[] = [
  'beginner',
  'intermediate',
  'advanced',
];

const QUESTION_COUNTS = [3, 5, 7] as const;

type ViewMode = 'setup' | 'active' | 'report';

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

export function InterviewPage() {
  const { user, updatePreferences } = useAuth();
  const speech = useSpeechRecognition();
  const tts = useSpeechSynthesis();

  const ctx = useMemo<AccessContext | null>(
    () => (user ? { userId: user.id, role: user.role } : null),
    [user]
  );

  const [sessions, setSessions] = useState<InterviewSession[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('setup');
  const [activeSession, setActiveSession] = useState<InterviewSession | null>(
    null
  );
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [answers, setAnswers] = useState<InterviewAnswer[]>([]);
  const [reviewingAnswerId, setReviewingAnswerId] = useState<string | null>(
    null
  );

  // Setup state
  const [interviewType, setInterviewType] = useState<InterviewType>('hr');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(
    user?.preferences.difficulty ?? 'intermediate'
  );
  const [targetRole, setTargetRole] = useState<string>(
    user?.targetRole?.trim() || 'Software Engineer Fresher'
  );
  const [totalQuestions, setTotalQuestions] = useState<number>(5);

  // Answer composer state
  const [draft, setDraft] = useState('');
  const [inputMode, setInputMode] = useState<'speech' | 'typed'>('typed');
  const [pendingClarity, setPendingClarity] = useState<ClarityHint | null>(
    null
  );

  // Async & feedback state
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [generatingReport, setGeneratingReport] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryAction, setRetryAction] = useState<
    'start' | 'evaluate' | 'report' | null
  >(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const sessionStartRef = useRef<number>(Date.now());
  const topCardRef = useRef<HTMLDivElement>(null);

  const effectiveRate = getDifficultySpeechRate(
    user?.preferences.ttsRate ?? 1.0,
    activeSession?.difficulty ?? difficulty
  );
  const ttsMuted = Boolean(user?.preferences.ttsMuted);

  const refreshSessions = useCallback(() => {
    if (!ctx) return;
    setSessions(storageService.interviews.list(ctx));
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
    setDraft('');
    setInputMode('typed');
    setPendingClarity(null);
  }, [speech]);

  const openSetup = () => {
    speech.stop();
    tts.stop();
    setError(null);
    setRetryAction(null);
    setStatusMessage(null);
    setReviewingAnswerId(null);
    setViewMode('setup');
  };

  const openSession = (session: InterviewSession) => {
    if (!ctx) return;
    speech.stop();
    tts.stop();
    resetComposer();
    setError(null);
    setRetryAction(null);
    setStatusMessage(null);

    const loadedQuestions = storageService.interviews.listQuestions(
      ctx,
      session.id
    );
    const loadedAnswers = storageService.interviews.listAnswers(
      ctx,
      session.id
    );

    setActiveSession(session);
    setQuestions(loadedQuestions);
    setAnswers(loadedAnswers);
    sessionStartRef.current = Date.now();

    if (session.status === 'completed' && session.finalReport) {
      setReviewingAnswerId(null);
      setViewMode('report');
      return;
    }

    const answerByQuestionId = new Map(
      loadedAnswers.map((a) => [a.questionId, a])
    );
    const firstUnanswered = loadedQuestions.find(
      (q) => !answerByQuestionId.has(q.id)
    );

    if (!firstUnanswered && loadedAnswers.length > 0) {
      // Every saved question is already answered (likely final question ready for report)
      const lastAnswer = loadedAnswers[loadedAnswers.length - 1];
      setReviewingAnswerId(lastAnswer.id);
    } else {
      setReviewingAnswerId(null);
    }

    setViewMode('active');
  };

  const handleStartInterview = async () => {
    if (!ctx || !user) return;
    const role = targetRole.trim() || 'Software Engineer Fresher';

    setStarting(true);
    setError(null);
    setRetryAction(null);
    setStatusMessage(null);
    resetComposer();
    tts.stop();

    try {
      const firstQuestionPayload = await aiService.startInterview(
        interviewType,
        difficulty,
        role
      );

      const now = new Date().toISOString();
      const sessionId = createId('int');
      const newSession: InterviewSession = {
        id: sessionId,
        userId: user.id,
        type: interviewType,
        difficulty,
        targetRole: role,
        totalQuestions,
        completedQuestions: 0,
        status: 'in_progress',
        durationSeconds: 0,
        createdAt: now,
        updatedAt: now,
      };

      const firstQuestion: InterviewQuestion = {
        id: createId('iq'),
        userId: user.id,
        sessionId,
        orderIndex: 0,
        questionText: firstQuestionPayload.questionText,
        focusArea: firstQuestionPayload.focusArea,
        isFollowUp: firstQuestionPayload.isFollowUp,
        createdAt: now,
      };

      storageService.interviews.save(ctx, newSession);
      storageService.interviews.saveQuestion(ctx, firstQuestion);

      setActiveSession(newSession);
      setQuestions([firstQuestion]);
      setAnswers([]);
      setReviewingAnswerId(null);
      sessionStartRef.current = Date.now();
      setViewMode('active');
      refreshSessions();

      speakText(firstQuestion.questionText, difficulty);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not start the mock interview. Please try again.';
      setError(message);
      setRetryAction('start');
    } finally {
      setStarting(false);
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
      setDraft((prev) => {
        const prefix = prev.trim();
        return prefix ? `${prefix} ${finalText}` : finalText;
      });
      setInputMode('speech');
      setPendingClarity(
        buildApproximateClarityHint(avgConfidence, finalText)
      );
    });
  };

  const answerByQuestionId = useMemo(
    () => new Map(answers.map((item) => [item.questionId, item])),
    [answers]
  );

  const currentQuestion = useMemo(() => {
    if (reviewingAnswerId) {
      const reviewed = answers.find((a) => a.id === reviewingAnswerId);
      if (reviewed) {
        return questions.find((q) => q.id === reviewed.questionId) ?? null;
      }
    }
    return (
      questions.find((q) => !answerByQuestionId.has(q.id)) ??
      questions[questions.length - 1] ??
      null
    );
  }, [answers, answerByQuestionId, questions, reviewingAnswerId]);

  const reviewingAnswer = useMemo(() => {
    if (!reviewingAnswerId) return null;
    return answers.find((a) => a.id === reviewingAnswerId) ?? null;
  }, [answers, reviewingAnswerId]);

  const handleSubmitAnswer = async (event?: FormEvent) => {
    if (event) event.preventDefault();
    if (!ctx || !user || !activeSession || !currentQuestion) return;

    const trimmed = draft.trim();
    if (!trimmed) {
      setError('Please enter or speak your answer before submitting.');
      setRetryAction(null);
      return;
    }

    speech.stop();
    tts.stop();
    setSubmitting(true);
    setError(null);
    setRetryAction(null);

    const currentIndex = currentQuestion.orderIndex + 1;
    const previousTurns = answers.map((ans) => {
      const q = questions.find((item) => item.id === ans.questionId);
      return {
        question: q?.questionText ?? '',
        answer: ans.answerText,
      };
    });

    try {
      const result = await aiService.evaluateInterviewAnswer({
        type: activeSession.type,
        difficulty: activeSession.difficulty,
        targetRole: activeSession.targetRole,
        questionText: currentQuestion.questionText,
        answerText: trimmed,
        currentIndex,
        totalQuestions: activeSession.totalQuestions,
        previousTurns,
      });

      const needsNext = currentIndex < activeSession.totalQuestions;
      if (needsNext && !result.nextQuestion) {
        throw new Error(
          'The AI coach evaluated your answer but did not return the next question. Please retry submitting.'
        );
      }

      const now = new Date().toISOString();
      const computedClarity =
        inputMode === 'speech'
          ? (pendingClarity ??
            buildApproximateClarityHint(speech.averageConfidence, trimmed))
          : undefined;

      const savedAnswer: InterviewAnswer = {
        id: createId('ia'),
        userId: user.id,
        sessionId: activeSession.id,
        questionId: currentQuestion.id,
        answerText: trimmed,
        inputMode,
        evaluation: result.evaluation,
        clarityHint: computedClarity,
        createdAt: now,
      };

      storageService.interviews.saveAnswer(ctx, savedAnswer);

      let updatedQuestions = questions;
      if (needsNext && result.nextQuestion) {
        const nextQuestionRecord: InterviewQuestion = {
          id: createId('iq'),
          userId: user.id,
          sessionId: activeSession.id,
          orderIndex: currentIndex,
          questionText: result.nextQuestion.questionText,
          focusArea: result.nextQuestion.focusArea,
          isFollowUp: result.nextQuestion.isFollowUp,
          createdAt: now,
        };
        storageService.interviews.saveQuestion(ctx, nextQuestionRecord);
        updatedQuestions = [...questions, nextQuestionRecord];
      }

      const elapsedSeconds = Math.max(
        1,
        Math.round((Date.now() - sessionStartRef.current) / 1000)
      );
      sessionStartRef.current = Date.now();

      const updatedSession: InterviewSession = {
        ...activeSession,
        completedQuestions: Math.min(
          activeSession.totalQuestions,
          answers.length + 1
        ),
        durationSeconds: activeSession.durationSeconds + elapsedSeconds,
        updatedAt: now,
      };
      storageService.interviews.save(ctx, updatedSession);

      setAnswers((prev) => [...prev, savedAnswer]);
      setQuestions(updatedQuestions);
      setActiveSession(updatedSession);
      setReviewingAnswerId(savedAnswer.id);
      resetComposer();
      refreshSessions();
      topCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not evaluate your answer. Please retry.';
      setError(message);
      setRetryAction('evaluate');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvanceToNextQuestion = () => {
    if (!activeSession) return;
    setError(null);
    setRetryAction(null);
    setReviewingAnswerId(null);
    const nextUnanswered = questions.find(
      (q) => !answerByQuestionId.has(q.id)
    );
    if (nextUnanswered) {
      speakText(nextUnanswered.questionText, activeSession.difficulty);
    }
    topCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleGenerateReport = async () => {
    if (!ctx || !user || !activeSession || answers.length === 0) return;

    setGeneratingReport(true);
    setError(null);
    setRetryAction(null);
    tts.stop();

    try {
      const entries = answers.map((ans) => {
        const q = questions.find((item) => item.id === ans.questionId);
        return {
          question: q?.questionText ?? 'Interview question',
          answer: ans.answerText,
          averageScore: ans.evaluation.averageScore,
          feedbackSummary: ans.evaluation.feedbackSummary,
        };
      });

      const finalReport = await aiService.generateInterviewReport({
        type: activeSession.type,
        difficulty: activeSession.difficulty,
        targetRole: activeSession.targetRole,
        entries,
      });

      const now = new Date();
      const elapsedSeconds = Math.max(
        1,
        Math.round((now.getTime() - sessionStartRef.current) / 1000)
      );
      const totalDuration = Math.max(
        60,
        activeSession.durationSeconds + elapsedSeconds
      );

      const completedSession: InterviewSession = {
        ...activeSession,
        completedQuestions: activeSession.totalQuestions,
        status: 'completed',
        durationSeconds: totalDuration,
        finalReport,
        updatedAt: now.toISOString(),
      };
      storageService.interviews.save(ctx, completedSession);

      const clarityHints = answers
        .map((ans) => ans.clarityHint)
        .filter((hint): hint is ClarityHint => Boolean(hint));

      const feedbackRecord: AIFeedback = {
        id: createId('fb'),
        userId: user.id,
        sourceType: 'interview',
        sourceId: completedSession.id,
        title: `${INTERVIEW_TYPE_LABELS[completedSession.type]} — ${completedSession.targetRole}`,
        corrections: [],
        vocabularySuggestions: [],
        recommendations: finalReport.improvementPlan,
        clarityHints,
        createdAt: now.toISOString(),
      };
      storageService.feedback.save(ctx, feedbackRecord);

      const currentProgress = storageService.progress.getForUser(ctx, user.id);
      const updatedProgress = applyInterviewCompletion(
        currentProgress,
        totalDuration,
        now
      );
      storageService.progress.save(ctx, updatedProgress);

      setActiveSession(completedSession);
      setReviewingAnswerId(null);
      setViewMode('report');
      setStatusMessage('Final interview report saved to your history.');
      refreshSessions();
      topCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'Could not generate the final interview report. Please retry.';
      setError(message);
      setRetryAction('report');
    } finally {
      setGeneratingReport(false);
    }
  };

  const handleRetry = () => {
    if (retryAction === 'start') {
      void handleStartInterview();
    } else if (retryAction === 'evaluate') {
      void handleSubmitAnswer();
    } else if (retryAction === 'report') {
      void handleGenerateReport();
    }
  };

  const progressIndex = currentQuestion
    ? currentQuestion.orderIndex + 1
    : Math.min(activeSession?.totalQuestions ?? 1, answers.length + 1);
  const totalCount = activeSession?.totalQuestions ?? totalQuestions;
  const progressPercent = Math.min(
    100,
    Math.round(
      ((reviewingAnswer ? answers.length : Math.max(0, progressIndex - 1)) /
        Math.max(1, totalCount)) *
        100
    )
  );
  const isFinalAnswerReadyForReport =
    Boolean(activeSession) &&
    Boolean(reviewingAnswer) &&
    answers.length >= (activeSession?.totalQuestions ?? 0);

  return (
    <div ref={topCardRef} className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI Mock Interview Simulator
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Practice one question at a time with real-time follow-ups, scored
            5-part evaluations, and a saved final report.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tts.supported && (
            <button
              type="button"
              onClick={toggleMute}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              aria-pressed={ttsMuted}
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
              <span>New Interview</span>
            </button>
          )}
        </div>
      </div>

      {/* Status & Error alerts */}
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
              onClick={handleRetry}
              disabled={starting || submitting || generatingReport}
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
              aria-labelledby="interview-setup-heading"
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs space-y-6"
            >
              <div>
                <h2
                  id="interview-setup-heading"
                  className="text-base font-semibold text-slate-900 dark:text-slate-100"
                >
                  Configure your interview
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Every question and rubric evaluation is generated live using
                  Gemini structured output.
                </p>
              </div>

              {/* Interview type */}
              <fieldset className="space-y-2.5">
                <legend className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Interview type
                </legend>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {INTERVIEW_TYPES.map((typeOption) => {
                    const selected = interviewType === typeOption;
                    return (
                      <button
                        key={typeOption}
                        type="button"
                        onClick={() => setInterviewType(typeOption)}
                        aria-pressed={selected}
                        className={`rounded-lg border p-3.5 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                          selected
                            ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {INTERVIEW_TYPE_LABELS[typeOption]}
                          </span>
                          {selected && (
                            <CheckCircle2
                              className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                          {INTERVIEW_TYPE_HINTS[typeOption]}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {/* Target role */}
              <div className="space-y-1.5">
                <label
                  htmlFor="interview-target-role"
                  className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                >
                  Target role
                </label>
                <input
                  id="interview-target-role"
                  type="text"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                  maxLength={80}
                  placeholder="e.g., Frontend Developer Intern, Data Analyst Fresher"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              {/* Difficulty & Question count */}
              <div className="grid gap-5 sm:grid-cols-2">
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

                <fieldset className="space-y-2">
                  <legend className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Number of questions
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {QUESTION_COUNTS.map((count) => {
                      const selected = totalQuestions === count;
                      return (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setTotalQuestions(count)}
                          aria-pressed={selected}
                          className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                            selected
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {count} questions
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tip: Speak your answer or type it—clarity hints based on
                  speech recognition are approximate only.
                </p>
                <button
                  type="button"
                  onClick={() => void handleStartInterview()}
                  disabled={starting}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-60 dark:focus:ring-offset-slate-900"
                >
                  {starting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Preparing interview…</span>
                    </>
                  ) : (
                    <>
                      <Briefcase className="h-4 w-4" aria-hidden="true" />
                      <span>Start Mock Interview</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          )}

          {viewMode === 'active' && activeSession && currentQuestion && (
            <div className="space-y-5">
              {/* Session Progress Bar */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {INTERVIEW_TYPE_LABELS[activeSession.type]}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {activeSession.targetRole}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {DIFFICULTY_LABELS[activeSession.difficulty]}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-blue-700 dark:text-blue-400 tabular-nums">
                    Question {progressIndex} of {activeSession.totalQuestions}
                  </span>
                </div>
                <div
                  className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
                  role="progressbar"
                  aria-valuenow={progressPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Interview progress: question ${progressIndex} of ${activeSession.totalQuestions}`}
                >
                  <div
                    className="h-full rounded-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {/* Current Question Card */}
              <section
                aria-label="Current interview question"
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Interviewer · {currentQuestion.focusArea}
                    </span>
                    {currentQuestion.isFollowUp && (
                      <span className="rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                        Follow-up
                      </span>
                    )}
                  </div>

                  {tts.supported && (
                    <button
                      type="button"
                      onClick={() => {
                        if (tts.speaking) {
                          tts.stop();
                        } else {
                          speakText(
                            currentQuestion.questionText,
                            activeSession.difficulty
                          );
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
                </div>

                <p className="text-lg font-medium leading-relaxed text-slate-900 dark:text-slate-100">
                  {currentQuestion.questionText}
                </p>
              </section>

              {/* Answer Composer OR Evaluation Review */}
              {!reviewingAnswer ? (
                <form
                  onSubmit={(e) => void handleSubmitAnswer(e)}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="interview-answer-input"
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100"
                    >
                      Your answer
                    </label>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {inputMode === 'speech'
                        ? 'Transcribed from mic — edit freely before submitting'
                        : 'Type your answer or use the microphone'}
                    </span>
                  </div>

                  {!speech.supported && (
                    <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                      Voice input (Web Speech API) is not supported in this
                      browser. You can type your interview answers below.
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
                    id="interview-answer-input"
                    rows={5}
                    value={draft}
                    onChange={(e) => {
                      setDraft(e.target.value);
                      if (!e.target.value.trim()) {
                        setInputMode('typed');
                        setPendingClarity(null);
                      }
                    }}
                    disabled={submitting}
                    placeholder="Structure your answer clearly (e.g., situation, your action, and outcome)…"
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
                          : 'Speak your answer clearly.'}
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={toggleRecording}
                      disabled={!speech.supported || submitting}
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
                          <span>Speak Answer</span>
                        </>
                      )}
                    </button>

                    <button
                      type="submit"
                      disabled={submitting || !draft.trim()}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-60 dark:focus:ring-offset-slate-900"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>Evaluating answer…</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>Submit Answer</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <section
                  aria-label="Answer evaluation"
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
                >
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Your submitted answer
                    </p>
                    <p className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                      {reviewingAnswer.answerText}
                    </p>
                  </div>

                  {reviewingAnswer.clarityHint && (
                    <div
                      className={`rounded-lg border px-3.5 py-2.5 text-xs ${clarityBadgeStyle(
                        reviewingAnswer.clarityHint.level
                      )}`}
                    >
                      <span className="font-semibold">
                        Clarity hint (approximate — speech recognition only):
                      </span>{' '}
                      {reviewingAnswer.clarityHint.message}
                    </div>
                  )}

                  <InterviewScoreGrid evaluation={reviewingAnswer.evaluation} />

                  <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
                    {isFinalAnswerReadyForReport ? (
                      <button
                        type="button"
                        onClick={() => void handleGenerateReport()}
                        disabled={generatingReport}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:opacity-60 dark:focus:ring-offset-slate-900"
                      >
                        {generatingReport ? (
                          <>
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                            <span>Generating Final Report…</span>
                          </>
                        ) : (
                          <>
                            <FileText className="h-4 w-4" aria-hidden="true" />
                            <span>Generate Final Report</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleAdvanceToNextQuestion}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 dark:focus:ring-offset-slate-900"
                      >
                        <span>Next Question</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}

          {viewMode === 'report' &&
            activeSession &&
            activeSession.finalReport && (
              <div className="space-y-6">
                {/* Summary Header */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Completed Report
                        </span>
                        <span>·</span>
                        <span>{INTERVIEW_TYPE_LABELS[activeSession.type]}</span>
                        <span>·</span>
                        <span>{DIFFICULTY_LABELS[activeSession.difficulty]}</span>
                        <span>·</span>
                        <span>{formatMinutes(activeSession.durationSeconds)}</span>
                      </div>
                      <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                        {activeSession.targetRole}
                      </h2>
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 text-right">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Overall score
                      </p>
                      <p className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                        {activeSession.finalReport.overallScore.toFixed(1)}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                          /10
                        </span>
                      </p>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                    {activeSession.finalReport.overallSummary}
                  </p>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-4">
                      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                        <Award className="h-4 w-4" aria-hidden="true" />
                        <span>Strengths</span>
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {activeSession.finalReport.strengths.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-4">
                      <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                        <AlertCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Areas to improve</span>
                      </h3>
                      <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {activeSession.finalReport.weaknesses.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-4">
                    <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-800 dark:text-blue-300">
                      <TrendingUp className="h-4 w-4" aria-hidden="true" />
                      <span>Actionable improvement plan</span>
                    </h3>
                    <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 list-decimal pl-4">
                      {activeSession.finalReport.improvementPlan.map(
                        (item, i) => (
                          <li key={i}>{item}</li>
                        )
                      )}
                    </ol>
                  </div>
                </section>

                {/* Per-question breakdown */}
                <section
                  aria-label="Per-question breakdown"
                  className="space-y-4"
                >
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Per-question breakdown ({answers.length} questions)
                  </h3>
                  {answers.map((ans, index) => {
                    const q = questions.find(
                      (item) => item.id === ans.questionId
                    );
                    return (
                      <article
                        key={ans.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                              Q{index + 1}
                            </span>
                            {q?.focusArea && <span>· {q.focusArea}</span>}
                            {q?.isFollowUp && (
                              <span className="rounded border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:text-blue-300">
                                Follow-up
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {q?.questionText ?? 'Interview question'}
                          </p>
                        </div>

                        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            Your answer:{' '}
                          </span>
                          {ans.answerText}
                        </div>

                        {ans.clarityHint && (
                          <div
                            className={`rounded-lg border px-3 py-2 text-xs ${clarityBadgeStyle(
                              ans.clarityHint.level
                            )}`}
                          >
                            <span className="font-semibold">
                              Clarity hint (approximate):
                            </span>{' '}
                            {ans.clarityHint.message}
                          </div>
                        )}

                        <InterviewScoreGrid evaluation={ans.evaluation} compact />
                      </article>
                    );
                  })}
                </section>
              </div>
            )}
        </div>

        {/* Saved Sessions Sidebar */}
        <aside
          aria-label="Saved mock interviews"
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 h-fit space-y-3"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Your interviews
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {sessions.length}
            </span>
          </div>

          {sessions.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No mock interviews yet. Configure your first session to begin.
            </p>
          ) : (
            <ul className="space-y-2">
              {sessions.map((item) => {
                const isActive =
                  viewMode !== 'setup' && activeSession?.id === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => openSession(item)}
                      className={`w-full rounded-lg border p-3 text-left transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                        isActive
                          ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                          {item.targetRole}
                        </span>
                        <ChevronRight
                          className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {INTERVIEW_TYPE_LABELS[item.type]} ·{' '}
                        {DIFFICULTY_LABELS[item.difficulty]}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {formatShortDate(item.updatedAt)}
                        </span>
                        {item.status === 'completed' && item.finalReport ? (
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {item.finalReport.overallScore.toFixed(1)}/10
                          </span>
                        ) : (
                          <span className="font-mono font-medium text-blue-700 dark:text-blue-400 tabular-nums">
                            {item.completedQuestions}/{item.totalQuestions} done
                          </span>
                        )}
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
