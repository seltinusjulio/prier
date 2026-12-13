import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PianoRoll } from '../PianoRoll';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';

describe('PianoRoll', () => {
  it('renders piano keys, grid notes, handles note selection, context-menu delete, duration toggle, and grid click insert', () => {
    const onSelectNote = vi.fn();
    const onAddNoteAtMidi = vi.fn();
    const onDeleteNote = vi.fn();

    const onCollapse = vi.fn();
    const { container } = render(
      <PianoRoll
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        selectedNoteId={INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[0].id}
        onSelectNote={onSelectNote}
        onAddNoteAtMidi={onAddNoteAtMidi}
        onDeleteNote={onDeleteNote}
        currentPlaybackBeat={1.5}
        onCollapse={onCollapse}
      />
    );

    expect(screen.getByText(/Gulungan Piano/i)).toBeInTheDocument();

    // Collapse button inside unified Piano Roll header
    fireEvent.click(screen.getByRole('button', { name: /Sembunyikan Piano Roll/i }));
    expect(onCollapse).toHaveBeenCalled();

    // Change note duration
    fireEvent.click(screen.getByText('1/2 Ketuk'));

    // Click a piano key
    fireEvent.click(screen.getByText('C4'));

    // Click and right-click on an existing note block
    const noteBlock = screen.getAllByText('In-')[0].closest('div[title]')!;
    fireEvent.click(noteBlock);
    expect(onSelectNote).toHaveBeenCalled();

    fireEvent.contextMenu(noteBlock);
    expect(onDeleteNote).toHaveBeenCalled();

    // Click on the grid container to insert a note
    const grid = container.querySelector('.cursor-crosshair') as HTMLElement;
    vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 1000,
      height: 800,
      right: 1000,
      bottom: 800,
      x: 0,
      y: 0,
      toJSON: () => {},
    });
    fireEvent.click(grid, { clientX: 60, clientY: 220 });
    expect(onAddNoteAtMidi).toHaveBeenCalled();
  });

  it('allows dragging the right edge of a note block to adjust duration and triggers Quantize with selected grid', () => {
    const onUpdateNoteDuration = vi.fn();
    const onQuantizeTrack = vi.fn();

    render(
      <PianoRoll
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        selectedNoteId={null}
        onSelectNote={vi.fn()}
        onAddNoteAtMidi={vi.fn()}
        onDeleteNote={vi.fn()}
        onUpdateNoteDuration={onUpdateNoteDuration}
        onQuantizeTrack={onQuantizeTrack}
        currentPlaybackBeat={0}
      />
    );

    // Select 0.25 grid step (1/16) and click Quantize
    fireEvent.click(screen.getByText('0.25'));
    fireEvent.click(screen.getByRole('button', { name: /Quantize/i }));
    expect(onQuantizeTrack).toHaveBeenCalledWith('soprano', 0.25);

    // Switch grid to 0.5 and drag right edge of the first pitched note in measure 0
    fireEvent.click(screen.getByText('0.5'));
    const firstPitched = INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes.find(
      (n) => n.numeral !== 0 && !n.isExtensionDot
    )!;
    const handle = screen.getByTestId(`note-resize-handle-${firstPitched.id}`);

    // Drag right by 52px (+1.0 beat, since beatWidth = 52)
    fireEvent.mouseDown(handle, { clientX: 100 });
    fireEvent.mouseMove(window, { clientX: 152 });
    fireEvent.mouseUp(window);

    expect(onUpdateNoteDuration).toHaveBeenCalledTimes(1);
    expect(onUpdateNoteDuration).toHaveBeenCalledWith(
      'soprano',
      0,
      firstPitched.id,
      expect.any(Number)
    );
    const committedDuration = onUpdateNoteDuration.mock.calls[0][3];
    expect(committedDuration).toBeGreaterThan(firstPitched.duration);
  });
});
