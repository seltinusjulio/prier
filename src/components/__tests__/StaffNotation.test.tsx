import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StaffNotation } from '../StaffNotation';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('StaffNotation', () => {
  it('renders treble clef staff notation for soprano and bass clef for bass track', () => {
    const { container, rerender } = render(
      <StaffNotation score={INDONESIA_RAYA_SCORE} activeTrackId="soprano" />
    );

    expect(screen.getByText(/Partitur Not Balok/i)).toBeInTheDocument();
    expect(screen.getByText(/Kunci G \(Treble\)/i)).toBeInTheDocument();
    expect(container.querySelectorAll('ellipse').length).toBeGreaterThan(0);

    rerender(<StaffNotation score={INDONESIA_RAYA_SCORE} activeTrackId="bass" />);
    expect(screen.getByText(/Kunci F \(Bas\)/i)).toBeInTheDocument();
  });
});
