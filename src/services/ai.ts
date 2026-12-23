import type {
  ConversationTopic,
  DifficultyLevel,
  GrammarCorrection,
  InterviewEvaluation,
  InterviewFinalReport,
  InterviewType,
  ScoreCriterion,
  TechnicalTopic,
} from '../types/models';

/**
 * Centralized Gemini AI client service.
 *
 * IMPORTANT ARCHITECTURE NOTE:
 * All AI requests go through this single module and call the Express backend
 * proxy (`/api/ai/*`). API keys are NEVER hardcoded or exposed in the browser
 * bundle. In production, every AI request must be proxied through an
 * authenticated backend server with rate limiting and quota controls.
 */

export const DEFAULT_GEMINI_MODEL = 'gemini-helium';

export class AIServiceError extends Error {
  public readonly status: number;
  public readonly retryable: boolean;

  constructor(message: string, status = 500, retryable = false) {
    super(message);
    this.name = 'AIServiceError';
    this.status = status;
    this.retryable = retryable;
  }
}

export interface AIHealthStatus {
  available: boolean;
  model: string;
}

export interface ConversationHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ConversationTurnRequest {
  mode: 'start' | 'turn';
  topic: ConversationTopic;
  difficulty: DifficultyLevel;
  userMessage?: string;
  history: ConversationHistoryTurn[];
}

export interface ValidatedGrammarCorrection extends GrammarCorrection {
  mistakeCategory: string;
}

export interface ConversationTurnResponse {
  reply: string;
  correction: ValidatedGrammarCorrection | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseGrammarCorrection(
  raw: unknown,
  fallbackOriginal = ''
): ValidatedGrammarCorrection | null {
  if (raw === null || raw === undefined) return null;
  if (!isRecord(raw)) {
    throw new AIServiceError(
      'Received malformed grammar feedback from the AI coach. Please retry.',
      502,
      true
    );
  }

  const originalSentence =
    typeof raw.originalSentence === 'string' && raw.originalSentence.trim()
      ? raw.originalSentence.trim()
      : fallbackOriginal;
  const correctedSentence =
    typeof raw.correctedSentence === 'string' && raw.correctedSentence.trim()
      ? raw.correctedSentence.trim()
      : originalSentence;
  const explanation =
    typeof raw.explanation === 'string' && raw.explanation.trim()
      ? raw.explanation.trim()
      : 'No major grammatical issues detected.';
  const improvedSentence =
    typeof raw.improvedSentence === 'string' && raw.improvedSentence.trim()
      ? raw.improvedSentence.trim()
      : correctedSentence;
  const betterVocabulary = Array.isArray(raw.betterVocabulary)
    ? raw.betterVocabulary
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, 6)
    : [];
  const mistakeCategory =
    typeof raw.mistakeCategory === 'string' && raw.mistakeCategory.trim()
      ? raw.mistakeCategory.trim()
      : 'General';

  return {
    originalSentence,
    correctedSentence,
    explanation,
    betterVocabulary,
    improvedSentence,
    mistakeCategory,
  };
}

export function parseConversationTurnResponse(
  raw: unknown,
  fallbackOriginal = ''
): ConversationTurnResponse {
  if (!isRecord(raw) || typeof raw.reply !== 'string' || !raw.reply.trim()) {
    throw new AIServiceError(
      'Received an invalid reply from the AI coach. Please try again.',
      502,
      true
    );
  }

  return {
    reply: raw.reply.trim(),
    correction: parseGrammarCorrection(raw.correction, fallbackOriginal),
  };
}

async function parseErrorResponse(response: Response): Promise<AIServiceError> {
  let message = 'The AI service could not complete your request.';
  try {
    const body = (await response.json()) as { error?: string };
    if (body && typeof body.error === 'string' && body.error.trim()) {
      message = body.error;
    }
  } catch {
    // Keep generic friendly message if response body is not JSON
  }

  const retryable = response.status === 429 || response.status >= 500;
  return new AIServiceError(message, response.status, retryable);
}

export async function postToAIProxy<TRequest extends object, TResponse>(
  endpoint: string,
  payload: TRequest
): Promise<TResponse> {
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new AIServiceError(
      'Unable to reach the server. Check your connection and try again.',
      0,
      true
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as TResponse;
}

export interface InterviewQuestionPayload {
  questionText: string;
  focusArea: string;
  isFollowUp: boolean;
}

export interface InterviewEvaluateResponse {
  evaluation: InterviewEvaluation;
  nextQuestion: InterviewQuestionPayload | null;
}

function parseScoreCriterion(raw: unknown, label: string): ScoreCriterion {
  if (!isRecord(raw)) {
    throw new AIServiceError(`Missing ${label} evaluation from AI.`, 502, true);
  }
  const numeric = Number(raw.score);
  if (!Number.isFinite(numeric)) {
    throw new AIServiceError(`Invalid ${label} score from AI.`, 502, true);
  }
  const score = Math.min(10, Math.max(1, Math.round(numeric)));
  const reason =
    typeof raw.reason === 'string' && raw.reason.trim()
      ? raw.reason.trim()
      : 'No explanation provided.';
  return { score, reason };
}

export function parseInterviewQuestionResponse(
  raw: unknown
): InterviewQuestionPayload {
  if (
    !isRecord(raw) ||
    typeof raw.questionText !== 'string' ||
    !raw.questionText.trim()
  ) {
    throw new AIServiceError(
      'Received an invalid interview question from AI. Please retry.',
      502,
      true
    );
  }
  return {
    questionText: raw.questionText.trim(),
    focusArea:
      typeof raw.focusArea === 'string' && raw.focusArea.trim()
        ? raw.focusArea.trim()
        : 'Communication',
    isFollowUp: Boolean(raw.isFollowUp),
  };
}

export function parseInterviewEvaluationResponse(
  raw: unknown,
  expectNextQuestion: boolean
): InterviewEvaluateResponse {
  if (!isRecord(raw) || !isRecord(raw.evaluation)) {
    throw new AIServiceError(
      'Received an invalid interview evaluation from AI. Please retry.',
      502,
      true
    );
  }
  const ev = raw.evaluation;
  const grammar = parseScoreCriterion(ev.grammar, 'grammar');
  const vocabulary = parseScoreCriterion(ev.vocabulary, 'vocabulary');
  const relevance = parseScoreCriterion(ev.relevance, 'relevance');
  const clarity = parseScoreCriterion(ev.clarity, 'clarity');
  const answerStructure = parseScoreCriterion(
    ev.answerStructure,
    'answer structure'
  );
  const averageScore =
    Math.round(
      ((grammar.score +
        vocabulary.score +
        relevance.score +
        clarity.score +
        answerStructure.score) /
        5) *
        10
    ) / 10;

  const feedbackSummary =
    typeof ev.feedbackSummary === 'string' && ev.feedbackSummary.trim()
      ? ev.feedbackSummary.trim()
      : 'Answer evaluated.';
  const improvedAnswerExample =
    typeof ev.improvedAnswerExample === 'string' &&
    ev.improvedAnswerExample.trim()
      ? ev.improvedAnswerExample.trim()
      : 'Try organizing your answer with a clear opening, concrete example, and concise takeaway.';

  let nextQuestion: InterviewQuestionPayload | null = null;
  if (expectNextQuestion && raw.nextQuestion !== null && raw.nextQuestion !== undefined) {
    nextQuestion = parseInterviewQuestionResponse(raw.nextQuestion);
  }

  return {
    evaluation: {
      grammar,
      vocabulary,
      relevance,
      clarity,
      answerStructure,
      averageScore,
      feedbackSummary,
      improvedAnswerExample,
    },
    nextQuestion,
  };
}

export function parseInterviewReportResponse(
  raw: unknown,
  overallScore: number
): InterviewFinalReport {
  if (
    !isRecord(raw) ||
    typeof raw.overallSummary !== 'string' ||
    !raw.overallSummary.trim()
  ) {
    throw new AIServiceError(
      'Received an invalid interview report from AI. Please retry.',
      502,
      true
    );
  }
  const toStringList = (val: unknown): string[] =>
    Array.isArray(val)
      ? val
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim())
          .slice(0, 8)
      : [];

  return {
    overallSummary: raw.overallSummary.trim(),
    overallScore: Math.min(10, Math.max(1, Math.round(overallScore * 10) / 10)),
    strengths: toStringList(raw.strengths),
    weaknesses: toStringList(raw.weaknesses),
    improvementPlan: toStringList(raw.improvementPlan),
  };
}

export interface TechnicalPromptPayload {
  conceptTitle: string;
  prompt: string;
  hintKeywords: string[];
}

export interface TechnicalEvaluationResponse {
  technicalCorrectnessScore: number;
  technicalFeedback: string;
  communicationScore: number;
  communicationFeedback: string;
  missingKeyPoints: string[];
  recommendations: string[];
  correction: ValidatedGrammarCorrection | null;
}

function clampScore(value: unknown, label: string): number {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    throw new AIServiceError(`Invalid ${label} score from AI.`, 502, true);
  }
  return Math.min(10, Math.max(1, Math.round(numeric)));
}

function toCleanStringList(value: unknown, maxItems = 8): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim())
        .slice(0, maxItems)
    : [];
}

export function parseTechnicalPromptResponse(raw: unknown): TechnicalPromptPayload {
  if (!isRecord(raw) || typeof raw.prompt !== 'string' || !raw.prompt.trim()) {
    throw new AIServiceError(
      'Received an invalid technical speaking prompt from AI. Please retry.',
      502,
      true
    );
  }
  return {
    conceptTitle:
      typeof raw.conceptTitle === 'string' && raw.conceptTitle.trim()
        ? raw.conceptTitle.trim()
        : 'Core Concept',
    prompt: raw.prompt.trim(),
    hintKeywords: toCleanStringList(raw.hintKeywords, 6),
  };
}

export function parseTechnicalEvaluationResponse(
  raw: unknown,
  fallbackExplanation = ''
): TechnicalEvaluationResponse {
  if (!isRecord(raw)) {
    throw new AIServiceError(
      'Received an invalid technical evaluation from AI. Please retry.',
      502,
      true
    );
  }
  const technicalCorrectnessScore = clampScore(
    raw.technicalCorrectnessScore,
    'technical correctness'
  );
  const communicationScore = clampScore(
    raw.communicationScore,
    'communication'
  );
  const technicalFeedback =
    typeof raw.technicalFeedback === 'string' && raw.technicalFeedback.trim()
      ? raw.technicalFeedback.trim()
      : 'Technical explanation reviewed.';
  const communicationFeedback =
    typeof raw.communicationFeedback === 'string' && raw.communicationFeedback.trim()
      ? raw.communicationFeedback.trim()
      : 'Communication clarity reviewed.';

  return {
    technicalCorrectnessScore,
    technicalFeedback,
    communicationScore,
    communicationFeedback,
    missingKeyPoints: toCleanStringList(raw.missingKeyPoints, 8),
    recommendations: toCleanStringList(raw.recommendations, 6),
    correction: parseGrammarCorrection(raw.correction, fallbackExplanation),
  };
}

export const aiService = {
  model: DEFAULT_GEMINI_MODEL,

  async checkHealth(): Promise<AIHealthStatus> {
    try {
      const response = await fetch('/api/health');
      if (!response.ok) {
        return { available: false, model: DEFAULT_GEMINI_MODEL };
      }
      const data = (await response.json()) as {
        geminiConfigured?: boolean;
        model?: string;
      };
      return {
        available: Boolean(data.geminiConfigured),
        model: data.model || DEFAULT_GEMINI_MODEL,
      };
    } catch {
      return { available: false, model: DEFAULT_GEMINI_MODEL };
    }
  },

  async startConversation(
    topic: ConversationTopic,
    difficulty: DifficultyLevel
  ): Promise<ConversationTurnResponse> {
    const raw = await postToAIProxy<ConversationTurnRequest, unknown>(
      '/api/ai/conversation',
      {
        mode: 'start',
        topic,
        difficulty,
        history: [],
      }
    );
    return parseConversationTurnResponse(raw);
  },

  async sendConversationTurn(
    topic: ConversationTopic,
    difficulty: DifficultyLevel,
    userMessage: string,
    history: ConversationHistoryTurn[]
  ): Promise<ConversationTurnResponse> {
    const trimmed = userMessage.trim();
    if (!trimmed) {
      throw new AIServiceError('Please enter or speak a message before sending.', 400, false);
    }
    const raw = await postToAIProxy<ConversationTurnRequest, unknown>(
      '/api/ai/conversation',
      {
        mode: 'turn',
        topic,
        difficulty,
        userMessage: trimmed,
        history,
      }
    );
    return parseConversationTurnResponse(raw, trimmed);
  },

  async startInterview(
    type: InterviewType,
    difficulty: DifficultyLevel,
    targetRole: string
  ): Promise<InterviewQuestionPayload> {
    const raw = await postToAIProxy<
      { type: InterviewType; difficulty: DifficultyLevel; targetRole: string },
      unknown
    >('/api/ai/interview/start', {
      type,
      difficulty,
      targetRole: targetRole.trim() || 'Software Engineer Fresher',
    });
    return parseInterviewQuestionResponse(raw);
  },

  async evaluateInterviewAnswer(params: {
    type: InterviewType;
    difficulty: DifficultyLevel;
    targetRole: string;
    questionText: string;
    answerText: string;
    currentIndex: number;
    totalQuestions: number;
    previousTurns: Array<{ question: string; answer: string }>;
  }): Promise<InterviewEvaluateResponse> {
    const answerText = params.answerText.trim();
    if (!answerText) {
      throw new AIServiceError('Please enter or speak your answer before submitting.', 400, false);
    }
    const raw = await postToAIProxy<typeof params, unknown>(
      '/api/ai/interview/evaluate',
      { ...params, answerText }
    );
    return parseInterviewEvaluationResponse(
      raw,
      params.currentIndex < params.totalQuestions
    );
  },

  async generateInterviewReport(params: {
    type: InterviewType;
    difficulty: DifficultyLevel;
    targetRole: string;
    entries: Array<{
      question: string;
      answer: string;
      averageScore: number;
      feedbackSummary: string;
    }>;
  }): Promise<InterviewFinalReport> {
    const overallScore =
      params.entries.reduce((sum, item) => sum + item.averageScore, 0) /
      Math.max(1, params.entries.length);
    const raw = await postToAIProxy<typeof params, unknown>(
      '/api/ai/interview/report',
      params
    );
    return parseInterviewReportResponse(raw, overallScore);
  },

  async generateTechnicalPrompt(
    topic: TechnicalTopic,
    difficulty: DifficultyLevel,
    excludeTitle?: string
  ): Promise<TechnicalPromptPayload> {
    const raw = await postToAIProxy<
      { topic: TechnicalTopic; difficulty: DifficultyLevel; excludeTitle?: string },
      unknown
    >('/api/ai/technical/prompt', {
      topic,
      difficulty,
      ...(excludeTitle ? { excludeTitle } : {}),
    });
    return parseTechnicalPromptResponse(raw);
  },

  async evaluateTechnicalExplanation(params: {
    topic: TechnicalTopic;
    difficulty: DifficultyLevel;
    prompt: string;
    explanation: string;
  }): Promise<TechnicalEvaluationResponse> {
    const prompt = params.prompt.trim();
    const explanation = params.explanation.trim();
    if (!prompt || !explanation) {
      throw new AIServiceError(
        'Please provide both a prompt and your explanation before evaluating.',
        400,
        false
      );
    }
    const raw = await postToAIProxy<typeof params, unknown>(
      '/api/ai/technical/evaluate',
      { ...params, prompt, explanation }
    );
    return parseTechnicalEvaluationResponse(raw, explanation);
  },
};
