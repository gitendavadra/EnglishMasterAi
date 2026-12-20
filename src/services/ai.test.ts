import { describe, expect, it } from 'vitest';
import {
  AIServiceError,
  parseConversationTurnResponse,
  parseInterviewEvaluationResponse,
  parseInterviewQuestionResponse,
  parseInterviewReportResponse,
} from './ai';

describe('parseConversationTurnResponse', () => {
  it('parses a valid starting turn with null correction', () => {
    const parsed = parseConversationTurnResponse({
      reply: 'Hi there! What did you have for breakfast today?',
      correction: null,
    });

    expect(parsed.reply).toBe('Hi there! What did you have for breakfast today?');
    expect(parsed.correction).toBeNull();
  });

  it('parses a conversation turn with full grammar correction', () => {
    const parsed = parseConversationTurnResponse(
      {
        reply: 'Sounds like a busy day! What project are you building?',
        correction: {
          originalSentence: 'Yesterday I go to college library.',
          correctedSentence: 'Yesterday I went to the college library.',
          explanation: 'Use past tense "went" with "yesterday" and add "the".',
          betterVocabulary: ['visited', 'campus library'],
          improvedSentence: 'Yesterday, I visited the campus library to study.',
          mistakeCategory: 'Verb tense',
        },
      },
      'Yesterday I go to college library.'
    );

    expect(parsed.correction?.correctedSentence).toBe(
      'Yesterday I went to the college library.'
    );
    expect(parsed.correction?.mistakeCategory).toBe('Verb tense');
    expect(parsed.correction?.betterVocabulary).toEqual([
      'visited',
      'campus library',
    ]);
  });

  it('throws AIServiceError when reply is missing or invalid', () => {
    expect(() => parseConversationTurnResponse({})).toThrow(AIServiceError);
    expect(() => parseConversationTurnResponse({ reply: '   ' })).toThrow(
      AIServiceError
    );
    expect(() =>
      parseConversationTurnResponse({ reply: 'Hi', correction: 'bad' })
    ).toThrow(AIServiceError);
  });
});

describe('interview response parsers', () => {
  it('parses a valid interview question and defaults focusArea', () => {
    const parsed = parseInterviewQuestionResponse({
      questionText: 'Tell me about a time you resolved a team disagreement.',
      isFollowUp: true,
    });

    expect(parsed.questionText).toBe(
      'Tell me about a time you resolved a team disagreement.'
    );
    expect(parsed.focusArea).toBe('Communication');
    expect(parsed.isFollowUp).toBe(true);
  });

  it('throws AIServiceError when questionText is missing or blank', () => {
    expect(() => parseInterviewQuestionResponse({})).toThrow(AIServiceError);
    expect(() =>
      parseInterviewQuestionResponse({ questionText: '   ' })
    ).toThrow(AIServiceError);
  });

  it('clamps evaluation scores to 1-10, computes averageScore, and parses nextQuestion', () => {
    const parsed = parseInterviewEvaluationResponse(
      {
        evaluation: {
          grammar: { score: 12, reason: 'Clean syntax.' },
          vocabulary: { score: 0, reason: 'Basic word choice.' },
          relevance: { score: 8, reason: 'Directly answers prompt.' },
          clarity: { score: 7.4, reason: 'Easy to follow.' },
          answerStructure: { score: 6, reason: 'Could add outcome.' },
          feedbackSummary: 'Solid foundation with room for stronger vocabulary.',
          improvedAnswerExample: 'Use the STAR format to highlight results.',
        },
        nextQuestion: {
          questionText: 'What did you learn from that disagreement?',
          focusArea: 'Self-awareness',
          isFollowUp: true,
        },
      },
      true
    );

    expect(parsed.evaluation.grammar.score).toBe(10);
    expect(parsed.evaluation.vocabulary.score).toBe(1);
    expect(parsed.evaluation.clarity.score).toBe(7);
    expect(parsed.evaluation.averageScore).toBe(6.4);
    expect(parsed.nextQuestion?.isFollowUp).toBe(true);
    expect(parsed.nextQuestion?.focusArea).toBe('Self-awareness');
  });

  it('omits nextQuestion when expectNextQuestion is false and throws on malformed evaluation', () => {
    const parsed = parseInterviewEvaluationResponse(
      {
        evaluation: {
          grammar: { score: 8, reason: 'Good' },
          vocabulary: { score: 8, reason: 'Good' },
          relevance: { score: 8, reason: 'Good' },
          clarity: { score: 8, reason: 'Good' },
          answerStructure: { score: 8, reason: 'Good' },
          feedbackSummary: 'Strong final answer.',
          improvedAnswerExample: 'Keep this structure.',
        },
        nextQuestion: {
          questionText: 'Should be ignored.',
          focusArea: 'Extra',
          isFollowUp: false,
        },
      },
      false
    );

    expect(parsed.nextQuestion).toBeNull();
    expect(parsed.evaluation.averageScore).toBe(8);
    expect(() => parseInterviewEvaluationResponse({}, true)).toThrow(
      AIServiceError
    );
    expect(() =>
      parseInterviewEvaluationResponse(
        {
          evaluation: {
            grammar: { score: 'not-a-number', reason: 'Bad' },
            vocabulary: { score: 7, reason: 'Ok' },
            relevance: { score: 7, reason: 'Ok' },
            clarity: { score: 7, reason: 'Ok' },
            answerStructure: { score: 7, reason: 'Ok' },
          },
        },
        false
      )
    ).toThrow(AIServiceError);
  });

  it('parses interview final report and clamps overallScore', () => {
    const report = parseInterviewReportResponse(
      {
        overallSummary: 'Clear communicator with concrete project stories.',
        strengths: ['Clear structure', '', 123, 'Good ownership'],
        weaknesses: ['Occasional filler phrasing'],
        improvementPlan: ['Practice concise 90-second answers'],
      },
      8.36
    );

    expect(report.overallScore).toBe(8.4);
    expect(report.strengths).toEqual(['Clear structure', 'Good ownership']);
    expect(report.weaknesses).toEqual(['Occasional filler phrasing']);
    expect(report.improvementPlan).toEqual([
      'Practice concise 90-second answers',
    ]);
    expect(() => parseInterviewReportResponse({}, 7)).toThrow(AIServiceError);
  });
});
