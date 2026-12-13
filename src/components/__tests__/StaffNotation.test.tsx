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

  it('renders synchronized playback playhead, active measure highlight, and pickup An. label', () => {
    const scoreWithPickup = {
      ...INDONESIA_RAYA_SCORE,
      tracks: INDONESIA_RAYA_SCORE.tracks.map((trk) => ({
        ...trk,
        measures: [
          {
            id: `${trk.id}_pickup`,
            measureNumber: 0,
            isPickup: true,
            barlineType: 'single' as const,
            notes: [
              {
                id: `${trk.id}_p0`,
                numeral: 5 as const,
                octave: 0,
                accidental: 'natural' as const,
                duration: 1,
                offset: 0,
                midiPitch: 67,
              },
            ],
          },
          ...trk.measures,
        ],
      })),
    };

    const { container, rerender } = render(
      <StaffNotation
        score={scoreWithPickup}
        activeTrackId="soprano"
        currentPlaybackBeat={0}
        isPlaying={false}
      />
    );

    expect(screen.getByText('An.')).toBeInTheDocument();
    expect(screen.queryByTestId('staff-playhead')).toBeNull();

    rerender(
      <StaffNotation
        score={scoreWithPickup}
        activeTrackId="soprano"
        currentPlaybackBeat={0.5}
        isPlaying={true}
      />
    );

    expect(screen.getByTestId('staff-playhead')).toBeInTheDocument();
    expect(screen.getByTestId('staff-active-measure')).toBeInTheDocument();
    expect(container.querySelector('[data-active-staff-note="true"]')).toBeInTheDocument();
  });
});
