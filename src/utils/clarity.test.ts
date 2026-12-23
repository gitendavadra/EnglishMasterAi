import { describe, expect, it } from 'vitest';
import {
  buildApproximateClarityHint,
  getDifficultySpeechRate,
} from './clarity';
import {
  applyConversationCompletion,
  applyInterviewCompletion,
  applyTechnicalSessionCompletion,
} from './progress';
import { createEmptyProgress } from '../services/storage';

describe('clarity hints & difficulty speech rates', () => {
  it('always marks clarity hints as approximate and avoids claiming exact pronunciation', () => {
    const clear = buildApproximateClarityHint(0.92, 'I practiced interviewing today');
    const low = buildApproximateClarityHint(0.5, 'I go library');

    expect(clear.isApproximate).toBe(true);
    expect(clear.level).toBe('clear');
    expect(low.isApproximate).toBe(true);
    expect(low.level).toBe('needs_review');
  });

  it('scales TTS rate gently by difficulty level', () => {
    expect(getDifficultySpeechRate(1.0, 'beginner')).toBe(0.8);
    expect(getDifficultySpeechRate(1.0, 'intermediate')).toBe(1.0);
    expect(getDifficultySpeechRate(1.0, 'advanced')).toBe(1.1);
  });

  it('updates learning progress cleanly without duplicating vocabulary or counting None mistakes', () => {
    const base = createEmptyProgress('u1');
    const fixedDate = new Date(2026, 11, 19, 12, 0, 0);
    const next = applyConversationCompletion(base, {
      durationSeconds: 150,
      newVocabulary: ['collaborate', 'Collaborate', 'deadline'],
      mistakeCategories: ['Verb tense', 'None', 'Verb tense', 'Articles'],
      now: fixedDate,
    });

    expect(next.completedConversations).toBe(1);
    expect(next.totalSpeakingMinutes).toBe(3);
    expect(next.vocabularyLearned).toEqual(['collaborate', 'deadline']);
    expect(next.commonGrammarMistakes).toEqual([
      { category: 'Verb tense', count: 2 },
      { category: 'Articles', count: 1 },
    ]);
    expect(next.weeklyActivity[6].date).toBe('2026-12-19');
    expect(next.weeklyActivity[6].sessionsCompleted).toBe(1);
  });

  it('increments completedInterviews, speaking minutes, and today weeklyActivity on interview completion', () => {
    const base = createEmptyProgress('u2');
    const fixedDate = new Date(2026, 11, 19, 15, 30, 0);
    const next = applyInterviewCompletion(base, 240, fixedDate);

    expect(next.completedInterviews).toBe(1);
    expect(next.totalSpeakingMinutes).toBe(4);
    expect(next.weeklyActivity[6].date).toBe('2026-12-19');
    expect(next.weeklyActivity[6].speakingMinutes).toBe(4);
    expect(next.weeklyActivity[6].sessionsCompleted).toBe(1);
    expect(next.updatedAt).toBe(fixedDate.toISOString());
  });

  it('deduplicates technicalTopicsPracticed and updates minutes, vocab, and mistakes on technical completion', () => {
    const base = {
      ...createEmptyProgress('u3'),
      technicalTopicsPracticed: ['sql'] as ['sql'],
    };
    const fixedDate = new Date(2026, 11, 22, 10, 0, 0);
    const first = applyTechnicalSessionCompletion(base, {
      topic: 'react',
      durationSeconds: 180,
      newVocabulary: ['reconciliation'],
      mistakeCategories: ['Articles', 'None'],
      now: fixedDate,
    });
    const second = applyTechnicalSessionCompletion(first, {
      topic: 'react',
      durationSeconds: 120,
      newVocabulary: ['Reconciliation', 'memoization'],
      mistakeCategories: ['Articles'],
      now: fixedDate,
    });

    expect(second.technicalTopicsPracticed).toEqual(['sql', 'react']);
    expect(second.totalSpeakingMinutes).toBe(5);
    expect(second.vocabularyLearned).toEqual(['reconciliation', 'memoization']);
    expect(second.commonGrammarMistakes).toEqual([
      { category: 'Articles', count: 2 },
    ]);
    expect(second.weeklyActivity[6].date).toBe('2026-12-22');
    expect(second.weeklyActivity[6].sessionsCompleted).toBe(2);
  });
});
