import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { TransposeModal } from '../TransposeModal';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('TransposeModal', () => {
  it('allows changing scope, preset interval, slider, key signature update, and applying transpose', () => {
    const onClose = vi.fn();
    const onApply = vi.fn();
    const { container, rerender } = render(
      <TransposeModal
        isOpen={false}
        onClose={onClose}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        onApplyTranspose={onApply}
      />
    );
    expect(container.firstChild).toBeNull();

    rerender(
      <TransposeModal
        isOpen={true}
        onClose={onClose}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        onApplyTranspose={onApply}
      />
    );

    // Switch to selected-measure
    fireEvent.click(screen.getByText('Birama Tertentu'));
    const measureSelect = screen.getByRole('combobox');
    fireEvent.change(measureSelect, { target: { value: '1' } });

    // Switch to active-track-only
    fireEvent.click(screen.getByText('Hanya Jalur Aktif'));

    // Switch back to entire-score and toggle checkbox
    fireEvent.click(screen.getByText('Seluruh Partitur'));
    const checkbox = screen.getByRole('checkbox');
    fireEvent.click(checkbox);
    fireEvent.click(checkbox);

    // Click preset & slider
    fireEvent.click(screen.getByText('+5 Kwart (+5)'));
    const slider = screen.getByRole('slider');
    fireEvent.change(slider, { target: { value: '-3' } });

    fireEvent.click(screen.getByText('Terapkan Transposisi'));
    expect(onApply).toHaveBeenCalledWith({
      semitones: -3,
      scope: 'entire-score',
      selectedMeasureIndex: 1,
      activeTrackId: 'soprano',
      updateKeySignature: true,
    });
    expect(onClose).toHaveBeenCalled();
  });
});
