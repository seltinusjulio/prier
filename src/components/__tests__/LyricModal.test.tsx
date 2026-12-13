import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LyricModal } from '../LyricModal';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('LyricModal', () => {
  it('renders existing lyrics, syllabifies text live, and applies to active or all tracks', () => {
    const onClose = vi.fn();
    const onApplyLyrics = vi.fn();

    const { container, rerender } = render(
      <LyricModal
        isOpen={false}
        onClose={onClose}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        onApplyLyrics={onApplyLyrics}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <LyricModal
        isOpen={true}
        onClose={onClose}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        onApplyLyrics={onApplyLyrics}
      />
    );

    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Tanah airku merdeka selamanya' } });
    expect(screen.getByText('Ta-')).toBeInTheDocument();

    // Apply to all tracks
    fireEvent.click(screen.getByText(/Semua Jalur/i));
    fireEvent.click(screen.getByText('Terapkan Suku Kata ke Partitur'));

    expect(onApplyLyrics).toHaveBeenCalledTimes(INDONESIA_RAYA_SCORE.tracks.length);
    expect(onClose).toHaveBeenCalled();

    // Clear text and test empty state + active track only
    fireEvent.change(textarea, { target: { value: '' } });
    expect(screen.getByText(/Belum ada lirik yang dimasukkan/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Hanya Jalur Sopran/i));
    fireEvent.click(screen.getByText('Terapkan Suku Kata ke Partitur'));
    expect(onApplyLyrics).toHaveBeenCalledWith('soprano', expect.any(Array));
  });
});
