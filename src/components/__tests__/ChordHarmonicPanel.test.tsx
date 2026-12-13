import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ChordHarmonicPanel } from '../ChordHarmonicPanel';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('ChordHarmonicPanel', () => {
  const baseProps = {
    score: INDONESIA_RAYA_SCORE,
    selectedChord: { id: 'c1', measureIndex: 0, beatOffset: 0, symbol: 'G' },
    onUpdateChord: vi.fn(),
    onDeleteChord: vi.fn(),
    onAddChord: vi.fn(),
    onApplyProgression: vi.fn(),
    onClose: vi.fn(),
  };

  it('edits chord symbol, auditions, applies voicings, deletes chord, and applies progressions', () => {
    const { rerender } = render(<ChordHarmonicPanel {...baseProps} />);

    expect(screen.getByText(/Birama 1, Ketuk 1/i)).toBeInTheDocument();

    const input = screen.getByPlaceholderText(/Contoh: C, G7/i);
    fireEvent.change(input, { target: { value: 'D7' } });
    expect(baseProps.onUpdateChord).toHaveBeenCalledWith('c1', expect.objectContaining({ symbol: 'D7' }));

    fireEvent.click(screen.getByTitle('Dengarkan Akor Ini'));
    fireEvent.click(screen.getByText('Em'));
    expect(baseProps.onUpdateChord).toHaveBeenCalledWith('c1', expect.objectContaining({ symbol: 'Em' }));

    const selectBtns = screen.getAllByText('Pilih');
    fireEvent.click(selectBtns[0]);
    expect(baseProps.onUpdateChord).toHaveBeenCalledWith('c1', expect.objectContaining({ notes: expect.any(Array) }));

    const listenBtns = screen.getAllByTitle('Dengarkan Suara Voicing Ini');
    fireEvent.click(listenBtns[0]);

    const presetSelect = screen.getByRole('combobox');
    fireEvent.change(presetSelect, { target: { value: 'pop-indonesia' } });
    fireEvent.click(screen.getByText('Terapkan ke Partitur'));
    expect(baseProps.onApplyProgression).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Hapus Akor'));
    expect(baseProps.onDeleteChord).toHaveBeenCalledWith('c1');

    // Invalid chord symbol empty voicings state & slash bass chord
    rerender(<ChordHarmonicPanel {...baseProps} selectedChord={null} />);
    fireEvent.change(screen.getByPlaceholderText(/Contoh: C, G7/i), { target: { value: 'C/E' } });
    expect(screen.getByText(/\/ E/)).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Contoh: C, G7/i), { target: { value: 'INVALID' } });
    expect(screen.getByText(/Masukkan lambang akor yang valid/i)).toBeInTheDocument();

    const closeBtn = screen.getAllByRole('button').find(b => b.querySelector('svg.lucide-x'));
    if (closeBtn) fireEvent.click(closeBtn);
    expect(baseProps.onClose).toHaveBeenCalled();
  });
});
