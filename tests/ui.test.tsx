import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App.tsx';

describe('SFN Educator UI (BDD Acceptance Scenarios)', () => {
  it('switches pillars and updates Concept Reader and SVG telemetry', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /Multibanking Architecture & Prudential Segmentation/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Payments & Open Finance/i }));

    expect(
      screen.getByRole('heading', {
        name: /Payments & Open Finance: SPB, RSFN, SPI\/DICT & Pix/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('step-badge')).toHaveTextContent('STEP 0 / 5');
  });

  it('updates step telemetry when clicking node 3 in Multibanking SVG diagram', () => {
    const { container } = render(<App />);

    const node3 = container.querySelector('[data-svg-step="3"]');
    expect(node3).not.toBeNull();
    fireEvent.click(node3!);

    expect(screen.getByTestId('step-badge')).toHaveTextContent('STEP 3 / 5');
    expect(screen.getByTestId('step-metric')).toHaveTextContent('RPO = 0');
  });

  it('scores Quick Knowledge Check quiz answers with instant rationale', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('tab', { name: /Quick Knowledge Check/i }));
    expect(screen.getByTestId('quiz-score-pill')).toHaveTextContent('Score: 0 / 3');

    fireEvent.click(screen.getByRole('button', { name: /S1 \(Systemically Important >10% GDP\)/i }));
    expect(screen.getByTestId('quiz-score-pill')).toHaveTextContent('Score: 1 / 3');
    expect(screen.getByText(/Correct:/i)).toBeInTheDocument();
  });

  it('navigates to Page 2 Client Defense Simulator and inserts a strong draft', () => {
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Page 2: Client Defense Simulator/i }));
    expect(
      screen.getByRole('heading', { name: /FSI Client Defense & Consulting Simulator/i }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Insert Strong Draft/i }));
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(textarea.value).toContain('Cloud Spanner');
  });
});
