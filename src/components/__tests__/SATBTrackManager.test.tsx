import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SATBTrackManager } from '../SATBTrackManager';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('SATBTrackManager', () => {
  const baseProps = {
    tracks: INDONESIA_RAYA_SCORE.tracks.map((t, i) => ({
      ...t,
      muted: i === 1,
      solo: i === 2,
    })),
    activeTrackId: 'soprano',
    onSelectTrack: vi.fn(),
    onToggleMute: vi.fn(),
    onToggleSolo: vi.fn(),
    onChangeVolume: vi.fn(),
    isCollapsed: false,
    onToggleCollapse: vi.fn(),
  };

  it('handles expanded track selection, volume, mute, solo, and collapse', () => {
    render(<SATBTrackManager {...baseProps} />);

    fireEvent.click(screen.getByText('Alto'));
    expect(baseProps.onSelectTrack).toHaveBeenCalledWith('alto');

    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[0], { target: { value: '0.5' } });
    expect(baseProps.onChangeVolume).toHaveBeenCalledWith('soprano', 0.5);

    const muteBtns = screen.getAllByText('M');
    fireEvent.click(muteBtns[0]);
    expect(baseProps.onToggleMute).toHaveBeenCalledWith('soprano');

    const soloBtns = screen.getAllByText('S').filter(el => el.tagName === 'BUTTON');
    fireEvent.click(soloBtns[0]);
    expect(baseProps.onToggleSolo).toHaveBeenCalledWith('soprano');

    fireEvent.click(screen.getByTitle(/Lipat Bilah Jalur/i));
    expect(baseProps.onToggleCollapse).toHaveBeenCalled();
  });

  it('handles collapsed view with status dots and expand button', () => {
    render(<SATBTrackManager {...baseProps} isCollapsed={true} />);

    fireEvent.click(screen.getByTitle(/Buka Bilah Paduan Suara/i));
    expect(baseProps.onToggleCollapse).toHaveBeenCalled();

    fireEvent.click(screen.getByText('T'));
    expect(baseProps.onSelectTrack).toHaveBeenCalledWith('tenor');
  });
});
