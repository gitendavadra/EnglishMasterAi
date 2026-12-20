import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GrammarCorrectionCard } from './GrammarCorrectionCard';

describe('GrammarCorrectionCard', () => {
  it('expands to show original, corrected, explanation, vocabulary, and approximate clarity hint', () => {
    render(
      <GrammarCorrectionCard
        correction={{
          originalSentence: 'I am study computer science.',
          correctedSentence: 'I am studying computer science.',
          explanation: 'Use the -ing form after "am" for ongoing study.',
          betterVocabulary: ['majoring in'],
          improvedSentence: 'I am majoring in computer science.',
          mistakeCategory: 'Verb tense',
        }}
        clarityHint={{
          level: 'clear',
          message: 'Approximate hint: transcript recognised clearly.',
          isApproximate: true,
        }}
      />
    );

    expect(screen.queryByText('I am studying computer science.')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /grammar & phrasing tip/i }));

    expect(screen.getByText('I am study computer science.')).toBeInTheDocument();
    expect(screen.getByText('I am studying computer science.')).toBeInTheDocument();
    expect(screen.getByText('majoring in')).toBeInTheDocument();
    expect(
      screen.getByText(/Approximate hint: transcript recognised clearly/i)
    ).toBeInTheDocument();
  });
});
