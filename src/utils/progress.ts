import type {
  LearningProgress,
  TechnicalTopic,
  WeeklyActivityPoint,
} from '../types/models';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface ConversationCompletionPatch {
  durationSeconds: number;
  newVocabulary: string[];
  mistakeCategories: string[];
  now?: Date;
}

export interface TechnicalCompletionPatch {
  topic: TechnicalTopic;
  durationSeconds: number;
  newVocabulary?: string[];
  mistakeCategories?: string[];
  now?: Date;
}

function mergeWeeklyActivity(
  existing: WeeklyActivityPoint[],
  now: Date,
  addedMinutes: number
): WeeklyActivityPoint[] {
  const todayKey = toLocalDateKey(now);
  const existingByDate = new Map<string, WeeklyActivityPoint>(
    existing.map((point) => [point.date, point])
  );

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - (6 - index));
    const key = toLocalDateKey(date);
    const prev = existingByDate.get(key);
    const base: WeeklyActivityPoint = prev ?? {
      day: WEEKDAYS[date.getDay()],
      date: key,
      speakingMinutes: 0,
      sessionsCompleted: 0,
    };
    if (key === todayKey) {
      return {
        ...base,
        speakingMinutes: base.speakingMinutes + addedMinutes,
        sessionsCompleted: base.sessionsCompleted + 1,
      };
    }
    return base;
  });
}

function mergeVocabularyAndMistakes(
  progress: LearningProgress,
  newVocabulary: string[],
  mistakeCategories: string[]
) {
  const vocabSet = new Set(progress.vocabularyLearned.map((w) => w.toLowerCase()));
  const vocabularyLearned = [...progress.vocabularyLearned];
  for (const term of newVocabulary) {
    const cleaned = term.trim();
    if (cleaned && !vocabSet.has(cleaned.toLowerCase())) {
      vocabSet.add(cleaned.toLowerCase());
      vocabularyLearned.push(cleaned);
    }
  }

  const mistakeMap = new Map<string, number>();
  for (const entry of progress.commonGrammarMistakes) {
    mistakeMap.set(entry.category, entry.count);
  }
  for (const rawCategory of mistakeCategories) {
    const category = rawCategory.trim();
    if (!category || category.toLowerCase() === 'none') continue;
    mistakeMap.set(category, (mistakeMap.get(category) ?? 0) + 1);
  }

  const commonGrammarMistakes = Array.from(mistakeMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  return { vocabularyLearned, commonGrammarMistakes };
}

/**
 * Returns an updated copy of LearningProgress after completing a conversation.
 * Keeps weeklyActivity aligned to the last 7 local calendar days.
 */
export function applyConversationCompletion(
  progress: LearningProgress,
  patch: ConversationCompletionPatch
): LearningProgress {
  const now = patch.now ?? new Date();
  const addedMinutes = Math.max(1, Math.round(patch.durationSeconds / 60));

  const weeklyActivity = mergeWeeklyActivity(
    progress.weeklyActivity,
    now,
    addedMinutes
  );

  const { vocabularyLearned, commonGrammarMistakes } =
    mergeVocabularyAndMistakes(
      progress,
      patch.newVocabulary,
      patch.mistakeCategories
    );

  return {
    ...progress,
    totalSpeakingMinutes: progress.totalSpeakingMinutes + addedMinutes,
    completedConversations: progress.completedConversations + 1,
    vocabularyLearned,
    commonGrammarMistakes,
    weeklyActivity,
    updatedAt: now.toISOString(),
  };
}

export function applyInterviewCompletion(
  progress: LearningProgress,
  durationSeconds: number,
  now: Date = new Date()
): LearningProgress {
  const addedMinutes = Math.max(1, Math.round(durationSeconds / 60));
  return {
    ...progress,
    totalSpeakingMinutes: progress.totalSpeakingMinutes + addedMinutes,
    completedInterviews: progress.completedInterviews + 1,
    weeklyActivity: mergeWeeklyActivity(
      progress.weeklyActivity,
      now,
      addedMinutes
    ),
    updatedAt: now.toISOString(),
  };
}

export function applyTechnicalSessionCompletion(
  progress: LearningProgress,
  patch: TechnicalCompletionPatch
): LearningProgress {
  const now = patch.now ?? new Date();
  const addedMinutes = Math.max(1, Math.round(patch.durationSeconds / 60));

  const technicalTopicsPracticed = progress.technicalTopicsPracticed.includes(
    patch.topic
  )
    ? progress.technicalTopicsPracticed
    : [...progress.technicalTopicsPracticed, patch.topic];

  const { vocabularyLearned, commonGrammarMistakes } =
    mergeVocabularyAndMistakes(
      progress,
      patch.newVocabulary ?? [],
      patch.mistakeCategories ?? []
    );

  return {
    ...progress,
    totalSpeakingMinutes: progress.totalSpeakingMinutes + addedMinutes,
    technicalTopicsPracticed,
    vocabularyLearned,
    commonGrammarMistakes,
    weeklyActivity: mergeWeeklyActivity(
      progress.weeklyActivity,
      now,
      addedMinutes
    ),
    updatedAt: now.toISOString(),
  };
}
