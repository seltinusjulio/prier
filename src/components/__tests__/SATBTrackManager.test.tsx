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

  it('displays dynamic ensemble headers and supports inline rename, clef toggle, add preset, and delete', () => {
    const onAddTrack = vi.fn();
    const onRenameTrack = vi.fn();
    const onToggleTrackClef = vi.fn();
    const onDeleteTrack = vi.fn();

    render(
      <SATBTrackManager
        {...baseProps}
        tracks={baseProps.tracks.slice(0, 3)}
        onAddTrack={onAddTrack}
        onRenameTrack={onRenameTrack}
        onToggleTrackClef={onToggleTrackClef}
        onDeleteTrack={onDeleteTrack}
      />
    );

    expect(screen.getByText('3 Jalur Suara')).toBeInTheDocument();

    // Toggle clef on Soprano
    fireEvent.click(screen.getByRole('button', { name: 'Ubah kunci Sopran' }));
    expect(onToggleTrackClef).toHaveBeenCalledWith('soprano');

    // Inline rename: Escape cancels, Enter commits
    fireEvent.click(screen.getByRole('button', { name: 'Ubah nama jalur Sopran' }));
    const renameInput = screen.getByLabelText('Nama jalur Sopran');
    fireEvent.change(renameInput, { target: { value: 'Sopran Solo' } });
    fireEvent.keyDown(renameInput, { key: 'Escape' });
    expect(onRenameTrack).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Ubah nama jalur Sopran' }));
    const renameInput2 = screen.getByLabelText('Nama jalur Sopran');
    fireEvent.change(renameInput2, { target: { value: 'Sopran 1' } });
    fireEvent.keyDown(renameInput2, { key: 'Enter' });
    expect(onRenameTrack).toHaveBeenCalledWith('soprano', 'Sopran 1');

    // Delete Alto track
    fireEvent.click(screen.getByRole('button', { name: 'Hapus jalur Alto' }));
    expect(onDeleteTrack).toHaveBeenCalledWith('alto');

    // Open Add Track preset drawer and pick Bas
    fireEvent.click(screen.getByRole('button', { name: /Tambah Jalur/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Bas' }));
    expect(onAddTrack).toHaveBeenCalledWith(expect.objectContaining({ idPrefix: 'bass', name: 'Bas' }));
  });

  it('hides delete button when only a single track remains', () => {
    render(
      <SATBTrackManager
        {...baseProps}
        tracks={[baseProps.tracks[0]]}
        onDeleteTrack={vi.fn()}
      />
    );

    expect(screen.getByText('Vokal Solo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hapus jalur/i })).toBeNull();
  });
});
