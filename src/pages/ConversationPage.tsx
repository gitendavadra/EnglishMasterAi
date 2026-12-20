import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis';
import { aiService, type ConversationHistoryTurn } from '../services/ai';
import { storageService } from '../services/storage';
import type {
  AccessContext,
  AIFeedback,
  ClarityHint,
  Conversation,
  ConversationMessage,
  ConversationTopic,
  DifficultyLevel,
} from '../types/models';
import {
  buildApproximateClarityHint,
  getDifficultySpeechRate,
} from '../utils/clarity';
import { createId } from '../utils/crypto';
import {
  CONVERSATION_TOPIC_LABELS,
  DIFFICULTY_LABELS,
  formatShortDate,
} from '../utils/format';
import { applyConversationCompletion } from '../utils/progress';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { GrammarCorrectionCard } from '../components/GrammarCorrectionCard';

const TOPICS: ConversationTopic[] = [
  'daily_life',
  'travel',
  'college',
  'workplace',
];
const DIFFICULTIES: DifficultyLevel[] = [
  'beginner',
  'intermediate',
  'advanced',
];

function buildConversationTitle(
  topic: ConversationTopic,
  firstText?: string
): string {
  const label = CONVERSATION_TOPIC_LABELS[topic];
  if (!firstText) return `${label} practice`;
  const trimmed = firstText.trim().replace(/\s+/g, ' ');
  return trimmed.length > 36 ? `${trimmed.slice(0, 36)}…` : trimmed;
}

export function ConversationPage() {
  const { user, updatePreferences } = useAuth();
  const speech = useSpeechRecognition();
  const tts = useSpeechSynthesis();

  const ctx = useMemo<AccessContext | null>(
    () => (user ? { userId: user.id, role: user.role } : null),
    [user]
  );

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null
  );
  const [messages, setMessages] = useState<ConversationMessage[]>([]);

  const [topic, setTopic] = useState<ConversationTopic>('daily_life');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(
    user?.preferences.difficulty ?? 'intermediate'
  );

  const [draft, setDraft] = useState('');
  const [draftInputMode, setDraftInputMode] = useState<'speech' | 'typed'>('typed');
  const [sending, setSending] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [lastFailedDraft, setLastFailedDraft] = useState<{
    text: string;
    mode: 'speech' | 'typed';
    clarity?: ClarityHint;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  const sessionStartRef = useRef<number>(Date.now());
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  const loadConversations = useCallback(() => {
    if (!ctx) return;
    const list = storageService.conversations.list(ctx);
    setConversations(list);
    return list;
  }, [ctx]);

  useEffect(() => {
    const list = loadConversations();
    if (list && list.length > 0 && !activeConversationId) {
      setActiveConversationId(list[0].id);
      setTopic(list[0].topic);
      setDifficulty(list[0].difficulty);
    }
    // Load once when user changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx?.userId]);

  useEffect(() => {
    if (!ctx || !activeConversationId) {
      setMessages([]);
      return;
    }
    const items = storageService.messages.listByConversation(
      ctx,
      activeConversationId
    );
    setMessages(items);
  }, [ctx, activeConversationId]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending, starting]);

  useEffect(() => {
    if (!tts.speaking) {
      setSpeakingMessageId(null);
    }
  }, [tts.speaking]);

  if (!user || !ctx) return null;

  const activeConversation =
    conversations.find((item) => item.id === activeConversationId) ?? null;

  const effectiveRate = getDifficultySpeechRate(
    user.preferences.ttsRate,
    difficulty
  );

  const speakReply = (text: string, messageId: string) => {
    if (user.preferences.ttsMuted || !tts.supported) return;
    setSpeakingMessageId(messageId);
    tts.speak(text, {
      voiceURI: user.preferences.ttsVoiceURI,
      rate: effectiveRate,
      muted: false,
    });
  };

  const handleToggleMute = () => {
    const nextMuted = !user.preferences.ttsMuted;
    if (nextMuted) {
      tts.stop();
      setSpeakingMessageId(null);
    }
    updatePreferences({ ttsMuted: nextMuted });
  };

  const handleToggleMic = () => {
    speech.clearError();
    if (speech.listening) {
      speech.stop();
      return;
    }
    setDraftInputMode('speech');
    speech.start((finalChunk) => {
      setDraft((prev) => (prev.trim() ? `${prev.trim()} ${finalChunk}` : finalChunk));
      setDraftInputMode('speech');
    });
  };

  const handleStartNewSession = async () => {
    speech.stop();
    speech.resetConfidence();
    tts.stop();
    setError(null);
    setStatusNote(null);
    setLastFailedDraft(null);
    setDraft('');
    setDraftInputMode('typed');
    setStarting(true);

    try {
      const response = await aiService.startConversation(topic, difficulty);
      const now = new Date().toISOString();
      const conversationId = createId('conv');
      const newConversation: Conversation = {
        id: conversationId,
        userId: user.id,
        title: buildConversationTitle(topic),
        topic,
        difficulty,
        messageCount: 1,
        durationSeconds: 0,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      const openingMessage: ConversationMessage = {
        id: createId('msg'),
        userId: user.id,
        conversationId,
        role: 'assistant',
        content: response.reply,
        createdAt: now,
      };

      storageService.conversations.save(ctx, newConversation);
      storageService.messages.save(ctx, openingMessage);

      sessionStartRef.current = Date.now();
      loadConversations();
      setActiveConversationId(conversationId);
      setMessages([openingMessage]);
      speakReply(response.reply, openingMessage.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not start a new conversation. Please try again.'
      );
    } finally {
      setStarting(false);
    }
  };

  const submitTurn = async (
    textToSend: string,
    mode: 'speech' | 'typed',
    existingClarity?: ClarityHint
  ) => {
    const cleaned = textToSend.trim();
    if (!cleaned) {
      setError('Please speak or type a message before sending.');
      return;
    }

    speech.stop();
    setError(null);
    setStatusNote(null);
    setLastFailedDraft(null);
    setSending(true);

    const clarityHint =
      existingClarity ??
      (mode === 'speech'
        ? buildApproximateClarityHint(speech.averageConfidence, cleaned)
        : undefined);

    try {
      const history: ConversationHistoryTurn[] = messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const response = await aiService.sendConversationTurn(
        topic,
        difficulty,
        cleaned,
        history
      );

      const now = new Date().toISOString();
      const elapsedSeconds = Math.max(
        15,
        Math.round((Date.now() - sessionStartRef.current) / 1000)
      );

      let conversation = activeConversation;
      if (!conversation || conversation.status === 'completed') {
        const newId = createId('conv');
        conversation = {
          id: newId,
          userId: user.id,
          title: buildConversationTitle(topic, cleaned),
          topic,
          difficulty,
          messageCount: 0,
          durationSeconds: 0,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        };
        sessionStartRef.current = Date.now();
      }

      const userMessage: ConversationMessage = {
        id: createId('msg'),
        userId: user.id,
        conversationId: conversation.id,
        role: 'user',
        content: cleaned,
        inputMode: mode,
        correction: response.correction ?? undefined,
        clarityHint,
        createdAt: now,
      };

      const assistantCreatedAt = new Date(Date.now() + 1).toISOString();
      const assistantMessage: ConversationMessage = {
        id: createId('msg'),
        userId: user.id,
        conversationId: conversation.id,
        role: 'assistant',
        content: response.reply,
        createdAt: assistantCreatedAt,
      };

      const updatedConversation: Conversation = {
        ...conversation,
        title:
          conversation.messageCount <= 1 &&
          conversation.title === `${CONVERSATION_TOPIC_LABELS[conversation.topic]} practice`
            ? buildConversationTitle(conversation.topic, cleaned)
            : conversation.title,
        topic,
        difficulty,
        messageCount: conversation.messageCount + 2,
        durationSeconds: Math.max(conversation.durationSeconds, elapsedSeconds),
        updatedAt: assistantCreatedAt,
      };

      storageService.conversations.save(ctx, updatedConversation);
      storageService.messages.save(ctx, userMessage);
      storageService.messages.save(ctx, assistantMessage);

      loadConversations();
      setActiveConversationId(updatedConversation.id);
      setMessages((prev) =>
        activeConversation && activeConversation.id === updatedConversation.id
          ? [...prev, userMessage, assistantMessage]
          : [userMessage, assistantMessage]
      );
      setDraft('');
      setDraftInputMode('typed');
      speech.resetConfidence();
      speakReply(response.reply, assistantMessage.id);
    } catch (err) {
      setLastFailedDraft({ text: cleaned, mode, clarity: clarityHint });
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to send your message right now. Please try again.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submitTurn(draft, draftInputMode);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!sending && !starting) {
        void submitTurn(draft, draftInputMode);
      }
    }
  };

  const handleSelectConversation = (selected: Conversation) => {
    speech.stop();
    speech.resetConfidence();
    tts.stop();
    setError(null);
    setStatusNote(null);
    setLastFailedDraft(null);
    setActiveConversationId(selected.id);
    setTopic(selected.topic);
    setDifficulty(selected.difficulty);
    sessionStartRef.current = Date.now();
  };

  const handleFinishSession = () => {
    if (!activeConversation || activeConversation.status === 'completed') return;
    speech.stop();
    tts.stop();

    const userMessages = messages.filter((m) => m.role === 'user');
    if (userMessages.length === 0) {
      setError('Send at least one message before finishing the session.');
      return;
    }

    const now = new Date().toISOString();
    const durationSeconds = Math.max(
      activeConversation.durationSeconds,
      Math.round((Date.now() - sessionStartRef.current) / 1000)
    );

    const completed: Conversation = {
      ...activeConversation,
      status: 'completed',
      durationSeconds,
      updatedAt: now,
    };
    storageService.conversations.save(ctx, completed);

    const corrections = userMessages
      .map((m) => m.correction)
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
    const vocabularySuggestions = Array.from(
      new Set(corrections.flatMap((c) => c.betterVocabulary))
    );
    const mistakeCategories = corrections
      .map((c) => c.mistakeCategory ?? '')
      .filter(Boolean);
    const clarityHints = userMessages
      .map((m) => m.clarityHint)
      .filter((h): h is ClarityHint => Boolean(h));

    const feedbackRecord: AIFeedback = {
      id: createId('fbk'),
      userId: user.id,
      sourceType: 'conversation',
      sourceId: completed.id,
      title: completed.title,
      corrections,
      vocabularySuggestions,
      recommendations: [
        `Re-read the ${corrections.length} corrected ${corrections.length === 1 ? 'turn' : 'turns'} aloud using the improved phrasing.`,
        vocabularySuggestions.length > 0
          ? `Try using ${vocabularySuggestions.slice(0, 3).join(', ')} in your next practice chat.`
          : 'Continue practicing longer answers (2–3 sentences) on this topic.',
      ],
      clarityHints,
      createdAt: now,
    };
    storageService.feedback.save(ctx, feedbackRecord);

    const currentProgress = storageService.progress.getForUser(ctx, user.id);
    const updatedProgress = applyConversationCompletion(currentProgress, {
      durationSeconds,
      newVocabulary: vocabularySuggestions,
      mistakeCategories,
    });
    storageService.progress.save(ctx, updatedProgress);

    loadConversations();
    setStatusNote(
      'Session saved to your history and feedback. Start a new chat whenever you are ready.'
    );
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    storageService.conversations.remove(ctx, deleteTarget.id);
    const updatedList = loadConversations() ?? [];
    if (activeConversationId === deleteTarget.id) {
      if (updatedList.length > 0) {
        setActiveConversationId(updatedList[0].id);
        setTopic(updatedList[0].topic);
        setDifficulty(updatedList[0].difficulty);
      } else {
        setActiveConversationId(null);
        setMessages([]);
      }
    }
    setDeleteTarget(null);
    setStatusNote('Conversation deleted.');
  };

  const isCompleted = activeConversation?.status === 'completed';

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <section className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            AI Conversation Practice
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Speak or type in context, listen to Gemini replies, and review
            sentence-level grammar improvements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-pressed={user.preferences.ttsMuted}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {user.preferences.ttsMuted ? (
              <>
                <VolumeX className="h-4 w-4" aria-hidden="true" />
                Muted
              </>
            ) : (
              <>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                Voice {effectiveRate.toFixed(1)}×
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleStartNewSession()}
            disabled={starting || sending}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors dark:bg-blue-600 dark:hover:bg-blue-500"
          >
            {starting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            New Chat
          </button>
        </div>
      </section>

      {/* Topic & Difficulty Bar */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="conv-topic"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400"
          >
            Topic
          </label>
          <select
            id="conv-topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value as ConversationTopic)}
            disabled={sending || starting}
            className="mt-1.5 block w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-blue-400"
          >
            {TOPICS.map((item) => (
              <option key={item} value={item}>
                {CONVERSATION_TOPIC_LABELS[item]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Difficulty (vocabulary &amp; speech speed)
          </span>
          <div
            role="radiogroup"
            aria-label="Conversation difficulty"
            className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1"
          >
            {DIFFICULTIES.map((level) => (
              <button
                key={level}
                type="button"
                role="radio"
                aria-checked={difficulty === level}
                disabled={sending || starting}
                onClick={() => setDifficulty(level)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  difficulty === level
                    ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {DIFFICULTY_LABELS[level]}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Main Split: History + Active Chat */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Saved Conversations */}
        <aside className="lg:col-span-4 xl:col-span-3 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Saved conversations
            </h2>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {conversations.length}
            </span>
          </div>

          {conversations.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              No saved conversations yet. Start a new chat or send your first
              message to save it automatically.
            </div>
          ) : (
            <ul className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {conversations.map((item) => {
                const isActive = item.id === activeConversationId;
                return (
                  <li
                    key={item.id}
                    className={`rounded-xl border transition-colors ${
                      isActive
                        ? 'border-blue-300 bg-blue-50/70 dark:border-blue-800 dark:bg-blue-950/40'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-2 p-3">
                      <button
                        type="button"
                        onClick={() => handleSelectConversation(item)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {item.title}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {CONVERSATION_TOPIC_LABELS[item.topic]} ·{' '}
                          {DIFFICULTY_LABELS[item.difficulty]}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {formatShortDate(item.updatedAt)} ·{' '}
                          {item.status === 'completed' ? 'Completed' : 'Active'}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(item)}
                        aria-label={`Delete conversation ${item.title}`}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Active Conversation Panel */}
        <section
          aria-label="Conversation transcript"
          className="lg:col-span-8 xl:col-span-9 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
        >
          {/* Active Session Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-3 bg-slate-50/70 dark:bg-slate-900">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {activeConversation
                  ? activeConversation.title
                  : `${CONVERSATION_TOPIC_LABELS[topic]} — Ready`}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {CONVERSATION_TOPIC_LABELS[topic]} · {DIFFICULTY_LABELS[difficulty]}
                {isCompleted ? ' · Completed' : ''}
              </p>
            </div>
            {activeConversation && !isCompleted && (
              <button
                type="button"
                onClick={handleFinishSession}
                disabled={sending || messages.filter((m) => m.role === 'user').length === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 disabled:opacity-50 transition-colors"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Finish &amp; Save Feedback
              </button>
            )}
          </div>

          {/* Alerts */}
          {!speech.supported && (
            <div
              role="note"
              className="mx-4 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              Browser speech recognition (SpeechRecognition) is not supported in
              this browser. You can type your answers below—typed input works
              with full Gemini feedback.
            </div>
          )}

          {speech.error && (
            <div
              role="alert"
              className="mx-4 mt-4 flex items-start justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <span className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                {speech.error}
              </span>
              <button
                type="button"
                onClick={speech.clearError}
                className="font-medium underline underline-offset-2 shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              <span className="flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                {error}
              </span>
              {lastFailedDraft && (
                <button
                  type="button"
                  onClick={() =>
                    void submitTurn(
                      lastFailedDraft.text,
                      lastFailedDraft.mode,
                      lastFailedDraft.clarity
                    )
                  }
                  disabled={sending}
                  className="inline-flex items-center gap-1 rounded-md border border-red-300 dark:border-red-800 bg-white dark:bg-red-950 px-2.5 py-1 font-medium hover:bg-red-100 dark:hover:bg-red-900/40"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Retry
                </button>
              )}
            </div>
          )}

          {statusNote && (
            <div
              role="status"
              className="mx-4 mt-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              {statusNote}
            </div>
          )}

          {/* Transcript */}
          <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5 min-h-[320px] max-h-[520px]">
            {messages.length === 0 && !starting ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center px-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                  <MessageSquare className="h-6 w-6" aria-hidden="true" />
                </div>
                <h3 className="mt-4 font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Start speaking about {CONVERSATION_TOPIC_LABELS[topic]}
                </h3>
                <p className="mt-1.5 max-w-md text-sm text-slate-600 dark:text-slate-400">
                  Tap <strong>New Chat</strong> for an AI opening question, or
                  speak/type your own message below to begin immediately.
                </p>
              </div>
            ) : (
              messages.map((message) => {
                const isUser = message.role === 'user';
                const isSpeakingThis = speakingMessageId === message.id;

                return (
                  <div
                    key={message.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <span className="mb-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {isUser
                        ? `You${message.inputMode === 'speech' ? ' · Speech' : ''}`
                        : 'EnglishMaster AI'}
                    </span>

                    <div
                      className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? 'bg-blue-700 text-white dark:bg-blue-600 rounded-tr-sm'
                          : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100 rounded-tl-sm'
                      }`}
                    >
                      <p className="whitespace-pre-wrap">{message.content}</p>
                      {!isUser && tts.supported && (
                        <div className="mt-2 flex items-center gap-2 border-t border-slate-200/70 dark:border-slate-700/70 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (isSpeakingThis) {
                                tts.stop();
                                setSpeakingMessageId(null);
                              } else {
                                speakReply(message.content, message.id);
                              }
                            }}
                            aria-label={
                              isSpeakingThis
                                ? 'Stop reading AI reply'
                                : 'Play AI reply aloud'
                            }
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:underline underline-offset-2"
                          >
                            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {isSpeakingThis ? 'Stop' : 'Listen'}
                          </button>
                        </div>
                      )}
                    </div>

                    {isUser && message.correction && (
                      <div className="w-full max-w-[88%] sm:max-w-[78%]">
                        <GrammarCorrectionCard
                          correction={message.correction}
                          clarityHint={message.clarityHint}
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {(starting || sending) && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"
              >
                <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
                {starting
                  ? 'Gemini is starting your conversation…'
                  : 'Gemini is replying and checking your grammar…'}
              </div>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={handleFormSubmit}
            className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 p-4 space-y-2.5"
          >
            {speech.listening && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-800 dark:text-red-300"
              >
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  <span className="animate-mic-pulse absolute inline-flex h-full w-full rounded-full bg-red-500" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
                </span>
                <span>
                  Listening…{' '}
                  {speech.interimTranscript
                    ? `“${speech.interimTranscript}”`
                    : 'Speak clearly; you can edit the transcript before sending.'}
                </span>
              </div>
            )}

            <label htmlFor="conv-input" className="sr-only">
              Your message (editable transcript or typed reply)
            </label>
            <textarea
              id="conv-input"
              rows={2}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (!speech.listening && draftInputMode !== 'speech') {
                  setDraftInputMode('typed');
                }
              }}
              onKeyDown={handleKeyDown}
              disabled={sending || starting}
              placeholder={
                isCompleted
                  ? 'This chat is completed. Type here to start a fresh chat…'
                  : 'Speak with the microphone or type your message here…'
              }
              className="block w-full resize-none rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 dark:focus:border-blue-400"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleMic}
                  disabled={!speech.supported || sending || starting}
                  aria-pressed={speech.listening}
                  aria-label={
                    speech.listening ? 'Stop recording' : 'Start voice input'
                  }
                  className={`inline-flex h-10 items-center gap-2 rounded-lg px-3.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                    speech.listening
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {speech.listening ? (
                    <>
                      <MicOff className="h-4 w-4" aria-hidden="true" />
                      Stop Mic
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      Speak
                    </>
                  )}
                </button>
                <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400">
                  Press Enter to send · Shift+Enter for new line
                </span>
              </div>

              <button
                type="submit"
                disabled={sending || starting || !draft.trim()}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50 transition-colors dark:bg-blue-600 dark:hover:bg-blue-500"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4 w-4" aria-hidden="true" />
                )}
                Send
              </button>
            </div>
          </form>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this conversation?"
        description="This permanently removes this conversation and its messages from local storage."
        confirmLabel="Delete conversation"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
