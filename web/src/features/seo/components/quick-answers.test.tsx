import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QuickAnswers } from './quick-answers';

describe('QuickAnswers', () => {
  it('shows each answer with a link to its source, and marks Hindi as Hindi', () => {
    render(
      <QuickAnswers
        id="answers"
        title="Uttarakhand in brief"
        entries={[
          {
            question: 'What is the area of Uttarakhand?',
            answer: '53,483 square kilometres.',
            source: { label: 'Government of Uttarakhand', url: 'https://des.uk.gov.in/' },
          },
          { question: 'उत्तराखंड में कितने जिले हैं?', answer: '13 जिले।', lang: 'hi' },
        ]}
      />
    );

    expect(screen.getByRole('heading', { name: 'Uttarakhand in brief' })).toBeTruthy();
    expect(screen.getByText('53,483 square kilometres.')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Government of Uttarakhand' }).getAttribute('href')
    ).toBe('https://des.uk.gov.in/');
    expect(
      screen.getByText('उत्तराखंड में कितने जिले हैं?').closest('[lang]')?.getAttribute('lang')
    ).toBe('hi');
  });

  it('renders nothing when there is nothing to answer', () => {
    const { container } = render(<QuickAnswers id="answers" title="Quick answers" entries={[]} />);

    expect(container.innerHTML).toBe('');
  });
});
