export type UserRole = 'student' | 'admin';

export type DifficultyLevel = 'beginner' | 'intermediate' | 'advanced';

export type ThemePreference = 'light' | 'dark' | 'system';

export type ConversationTopic = 'daily_life' | 'travel' | 'college' | 'workplace';

export type InterviewType =
  | 'hr'
  | 'technical'
  | 'internship'
  | 'fresher'
  | 'project_explanation';

export type TechnicalTopic =
  | 'python'
  | 'java'
  | 'c'
  | 'sql'
  | 'dbms'
  | 'data_structures'
  | 'ai_ml'
  | 'react'
  | 'software_development'
  | 'personal_projects';

export type FeedbackSourceType = 'conversation' | 'interview' | 'technical';

export interface UserPreferences {
  theme: ThemePreference;
  difficulty: DifficultyLevel;
  ttsVoiceURI: string | null;
  ttsRate: number;
  ttsMuted: boolean;
}

export interface User {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  role: UserRole;
  college?: string;
  targetRole?: string;
  preferences: UserPreferences;
  createdAt: string;
  updatedAt: string;
}

/** Public view of a user without password credentials */
export type PublicUser = Omit<User, 'passwordHash' | 'passwordSalt'>;

export interface AuthSession {
  userId: string;
  email: string;
  role: UserRole;
  issuedAt: string;
  expiresAt: string;
}

export interface GrammarCorrection {
  originalSentence: string;
  correctedSentence: string;
  explanation: string;
  betterVocabulary: string[];
  improvedSentence: string;
  mistakeCategory?: string;
}

export interface ClarityHint {
  level: 'clear' | 'moderate' | 'needs_review';
  message: string;
  isApproximate: true;
}

export interface ConversationMessage {
  id: string;
  userId: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  inputMode?: 'speech' | 'typed';
  correction?: GrammarCorrection;
  clarityHint?: ClarityHint;
  createdAt: string;
}

export interface Conversation {
  id: string;
  userId: string;
  title: string;
  topic: ConversationTopic;
  difficulty: DifficultyLevel;
  messageCount: number;
  durationSeconds: number;
  status: 'active' | 'completed';
  createdAt: string;
  updatedAt: string;
}

export interface ScoreCriterion {
  score: number;
  reason: string;
}

export interface InterviewQuestion {
  id: string;
  userId: string;
  sessionId: string;
  orderIndex: number;
  questionText: string;
  isFollowUp: boolean;
  focusArea: string;
  createdAt: string;
}

export interface InterviewEvaluation {
  grammar: ScoreCriterion;
  vocabulary: ScoreCriterion;
  relevance: ScoreCriterion;
  clarity: ScoreCriterion;
  answerStructure: ScoreCriterion;
  averageScore: number;
  feedbackSummary: string;
  improvedAnswerExample: string;
}

export interface InterviewAnswer {
  id: string;
  userId: string;
  sessionId: string;
  questionId: string;
  answerText: string;
  inputMode: 'speech' | 'typed';
  evaluation: InterviewEvaluation;
  clarityHint?: ClarityHint;
  createdAt: string;
}

export interface InterviewFinalReport {
  overallSummary: string;
  overallScore: number;
  strengths: string[];
  weaknesses: string[];
  improvementPlan: string[];
}

export interface InterviewSession {
  id: string;
  userId: string;
  type: InterviewType;
  difficulty: DifficultyLevel;
  targetRole: string;
  totalQuestions: number;
  completedQuestions: number;
  status: 'in_progress' | 'completed';
  durationSeconds: number;
  finalReport?: InterviewFinalReport;
  createdAt: string;
  updatedAt: string;
}

export interface SpeakingSession {
  id: string;
  userId: string;
  topic: TechnicalTopic;
  prompt: string;
  difficulty: DifficultyLevel;
  transcript: string;
  inputMode: 'speech' | 'typed';
  durationSeconds: number;
  technicalCorrectnessScore: number;
  technicalFeedback: string;
  communicationScore: number;
  communicationFeedback: string;
  missingKeyPoints: string[];
  clarityHint?: ClarityHint;
  createdAt: string;
}

export interface AIFeedback {
  id: string;
  userId: string;
  sourceType: FeedbackSourceType;
  sourceId: string;
  title: string;
  corrections: GrammarCorrection[];
  vocabularySuggestions: string[];
  recommendations: string[];
  clarityHints: ClarityHint[];
  createdAt: string;
}

export interface CommonMistakeCount {
  category: string;
  count: number;
}

export interface WeeklyActivityPoint {
  day: string;
  date: string;
  speakingMinutes: number;
  sessionsCompleted: number;
}

export interface LearningProgress {
  id: string;
  userId: string;
  totalSpeakingMinutes: number;
  completedConversations: number;
  completedInterviews: number;
  technicalTopicsPracticed: TechnicalTopic[];
  vocabularyLearned: string[];
  commonGrammarMistakes: CommonMistakeCount[];
  weeklyActivity: WeeklyActivityPoint[];
  updatedAt: string;
}

export type AccessContext = {
  userId: string;
  role: UserRole;
};
