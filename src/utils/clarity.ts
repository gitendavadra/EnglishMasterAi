import type { ClarityHint, DifficultyLevel } from '../types/models';

/**
 * Computes an approximate speech-recognition clarity hint ONLY from browser
 * recognition confidence and transcript text. Never claims to measure exact
 * pronunciation or speaking confidence.
 */
export function buildApproximateClarityHint(
  averageConfidence: number | null,
  transcript: string
): ClarityHint {
  const wordCount = transcript.trim().split(/\s+/).filter(Boolean).length;

  if (averageConfidence !== null && Number.isFinite(averageConfidence) && averageConfidence > 0) {
    if (averageConfidence >= 0.85) {
      return {
        level: 'clear',
        message:
          'Approximate hint: Your speech was recognised clearly by the browser (not a pronunciation score).',
        isApproximate: true,
      };
    }
    if (averageConfidence >= 0.65) {
      return {
        level: 'moderate',
        message:
          'Approximate hint: Most words were recognised well; double-check the transcript for any minor mismatches (not a pronunciation score).',
        isApproximate: true,
      };
    }
    return {
      level: 'needs_review',
      message:
        'Approximate hint: Speech recognition had lower confidence—review the editable transcript before sending (not a pronunciation score).',
      isApproximate: true,
    };
  }

  if (wordCount <= 2) {
    return {
      level: 'moderate',
      message:
        'Approximate hint: Only a short phrase was captured by speech recognition—check that nothing was missed (not a pronunciation score).',
      isApproximate: true,
    };
  }

  return {
    level: 'clear',
    message:
      'Approximate hint: Transcript captured via browser speech recognition; review wording before sending (not a pronunciation score).',
    isApproximate: true,
  };
}

/**
 * Adjusts TTS playback rate based on selected difficulty level while respecting
 * the user's preferred baseline speed.
 */
export function getDifficultySpeechRate(
  baseRate: number,
  difficulty: DifficultyLevel
): number {
  const safeBase = Number.isFinite(baseRate)
    ? Math.min(1.5, Math.max(0.6, baseRate))
    : 1.0;

  if (difficulty === 'beginner') {
    return Math.round(Math.min(safeBase, 0.8) * 10) / 10;
  }
  if (difficulty === 'advanced') {
    return Math.round(Math.max(safeBase, 1.1) * 10) / 10;
  }
  return Math.round(safeBase * 10) / 10;
}
