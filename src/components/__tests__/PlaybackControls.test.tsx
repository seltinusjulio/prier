import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PlaybackControls } from '../PlaybackControls';

describe('PlaybackControls', () => {
  const baseProps = {
    isPlaying: false,
    onPlay: vi.fn(),
    onPause: vi.fn(),
    onStop: vi.fn(),
    bpm: 96,
    onChangeBpm: vi.fn(),
    metronome: false,
    onToggleMetronome: vi.fn(),
    keyRoot: 'G' as const,
    onChangeKeyRoot: vi.fn(),
    currentBeat: 5,
    beatsPerMeasure: 4,
    typographyPreset: 'classic-serif' as const,
    onChangeTypographyPreset: vi.fn(),
    onOpenAestheticsModal: vi.fn(),
    viewMode: 'dual' as const,
    onChangeViewMode: vi.fn(),
    zoomLevel: 1.0,
    onChangeZoom: vi.fn(),
  };

  it('handles play, pause, stop, metronome, keyRoot, bpm, typography, view mode, and zoom controls', () => {
    const { rerender } = render(<PlaybackControls {...baseProps} />);

    // Measure 2, Beat 2 from beat 5 with 4 beats per measure
    expect(screen.getByText('Birama')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Putar'));
    expect(baseProps.onPlay).toHaveBeenCalled();

    rerender(<PlaybackControls {...baseProps} isPlaying={true} metronome={true} />);
    fireEvent.click(screen.getByText('Jeda'));
    expect(baseProps.onPause).toHaveBeenCalled();

    fireEvent.click(screen.getByTitle(/Hentikan/i));
    expect(baseProps.onStop).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Metronom'));
    expect(baseProps.onToggleMetronome).toHaveBeenCalled();

    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'C' } });
    expect(baseProps.onChangeKeyRoot).toHaveBeenCalledWith('C');

    fireEvent.change(selects[1], { target: { value: 'modern-sans' } });
    expect(baseProps.onChangeTypographyPreset).toHaveBeenCalledWith('modern-sans');

    fireEvent.click(screen.getByTitle(/Kustomisasi Estetika/i));
    expect(baseProps.onOpenAestheticsModal).toHaveBeenCalled();

    const numInput = screen.getByRole('spinbutton');
    fireEvent.change(numInput, { target: { value: '120' } });
    expect(baseProps.onChangeBpm).toHaveBeenCalledWith(120);

    const slider = screen.getByRole('slider');
    fireEvent.change(slider, { target: { value: '110' } });
    expect(baseProps.onChangeBpm).toHaveBeenCalledWith(110);

    fireEvent.click(screen.getByText('Hanya Not Angka'));
    expect(baseProps.onChangeViewMode).toHaveBeenCalledWith('not-angka-only');

    fireEvent.click(screen.getByTitle('Perbesar Tampilan'));
    expect(baseProps.onChangeZoom).toHaveBeenCalledWith(0.1);

    fireEvent.click(screen.getByTitle('Perkecil Tampilan'));
    expect(baseProps.onChangeZoom).toHaveBeenCalledWith(-0.1);
  });
});
