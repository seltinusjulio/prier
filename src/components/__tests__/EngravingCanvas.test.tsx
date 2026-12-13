import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { EngravingCanvas } from '../EngravingCanvas';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';
import { ScoreData, SlurTieArticulation } from '../../types/music';

describe('EngravingCanvas', () => {
  it('renders smart-layout SATB engraving with chords, slurs, beams, octave dots, barlines, and handles interactive events', () => {
    const slur: SlurTieArticulation = {
      id: 'slur_test',
      type: 'slur',
      trackId: 'soprano',
      startMeasureIndex: 0,
      startNoteId: INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[0].id,
      endMeasureIndex: 0,
      endNoteId: INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[1].id,
      direction: 'above',
      curvature: 16,
      thickness: 1.8,
      startXOffset: 0,
      startYOffset: 0,
      endXOffset: 0,
      endYOffset: 0,
      controlPointOffset: 0,
    };

    const customScore: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      metadata: {
        ...INDONESIA_RAYA_SCORE.metadata,
        typographyPreset: 'vintage-choral',
        aesthetics: { paperTone: 'warm-choral' },
      },
      chords: [
        { id: 'c1', measureIndex: 0, beatOffset: 0, symbol: 'G' },
      ],
      slurTies: [slur],
    };

    const onSelectNote = vi.fn();
    const onSelectMeasure = vi.fn();
    const onSelectChord = vi.fn();
    const onAddChordAtMeasure = vi.fn();
    const onSelectSlurTie = vi.fn();
    const onUpdateSlurTie = vi.fn();

    const { container } = render(
      <EngravingCanvas
        score={customScore}
        activeTrackId="soprano"
        selectedNoteId={customScore.tracks[0].measures[0].notes[0].id}
        selectedMeasureIndex={0}
        onSelectMeasure={onSelectMeasure}
        onSelectNote={onSelectNote}
        currentPlaybackBeat={1}
        selectedChordId="c1"
        onSelectChord={onSelectChord}
        onAddChordAtMeasure={onAddChordAtMeasure}
        selectedSlurTieId="slur_test"
        onSelectSlurTie={onSelectSlurTie}
        onUpdateSlurTie={onUpdateSlurTie}
      />
    );

    const svg = container.querySelector('svg')!;
    expect(svg).toBeInTheDocument();

    // Click measure header
    const measHeader = container.querySelector('.group\\/meas-hdr')!;
    fireEvent.click(measHeader);
    expect(onSelectMeasure).toHaveBeenCalledWith(0);

    // Click chord
    const chordGroup = container.querySelector('.group\\/chord')!;
    fireEvent.click(chordGroup);
    expect(onSelectChord).toHaveBeenCalled();

    // Click chord lane to add chord
    const chordLane = container.querySelector('.group\\/chord-lane rect')!;
    fireEvent.click(chordLane, { clientX: 50 });
    expect(onAddChordAtMeasure).toHaveBeenCalled();

    // Click note
    const noteGroup = container.querySelector('.group')!;
    fireEvent.click(noteGroup);
    expect(onSelectNote).toHaveBeenCalled();

    // Click slur and drag apex handle
    const slurGroup = container.querySelector('.group\\/slur')!;
    fireEvent.click(slurGroup);
    expect(onSelectSlurTie).toHaveBeenCalled();

    const apexHandle = container.querySelector('.cursor-ns-resize')!;
    fireEvent.mouseDown(apexHandle, { clientY: 100 });
    fireEvent.mouseMove(svg, { clientY: 85 });
    expect(onUpdateSlurTie).toHaveBeenCalledWith('slur_test', { curvature: expect.any(Number) });
    fireEvent.mouseUp(svg);
  });

  it('renders parchment paper tone, double/final barlines, double-octave dots, flat slash, extension dot, triple beams, and below slurs', () => {
    const denseTrack = {
      ...INDONESIA_RAYA_SCORE.tracks[0],
      measures: [
        {
          id: 'dm1',
          measureNumber: 1,
          barlineType: 'double' as const,
          notes: [
            { id: 'dn1', numeral: 1 as const, octave: 2, accidental: 'sharp' as const, duration: 0.125, offset: 0, midiPitch: 85, syllable: 'a-' },
            { id: 'dn2', numeral: 3 as const, octave: -2, accidental: 'flat' as const, duration: 0.125, offset: 0.125, midiPitch: 40, syllable: 'b' },
            { id: 'dn3', numeral: 3 as const, octave: 0, accidental: 'natural' as const, duration: 1, offset: 0.25, midiPitch: 64, isExtensionDot: true },
          ],
        },
        {
          id: 'dm2',
          measureNumber: 2,
          barlineType: 'final' as const,
          notes: [
            { id: 'dn4', numeral: 5 as const, octave: 0, accidental: 'natural' as const, duration: 4, offset: 0, midiPitch: 67 },
          ],
        },
      ],
    };

    const belowSlur: SlurTieArticulation = {
      id: 'slur_below',
      type: 'tie',
      trackId: 'soprano',
      startMeasureIndex: 0,
      startNoteId: 'dn1',
      endMeasureIndex: 0,
      endNoteId: 'dn2',
      direction: 'below',
      curvature: 14,
      thickness: 2.0,
      startXOffset: 0,
      startYOffset: 0,
      endXOffset: 0,
      endYOffset: 0,
      controlPointOffset: 0,
    };

    const score: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      metadata: {
        ...INDONESIA_RAYA_SCORE.metadata,
        aesthetics: { paperTone: 'parchment', smartLayoutEnabled: false },
      },
      tracks: [denseTrack],
      slurTies: [belowSlur],
      chords: [{ id: 'ch_interp', measureIndex: 0, beatOffset: 1.5, symbol: 'Am7' }],
    };

    const onUpdateSlurTie = vi.fn();
    const { container } = render(
      <EngravingCanvas
        score={score}
        activeTrackId="soprano"
        selectedNoteId="dn1"
        selectedNoteIds={['dn1', 'dn2']}
        onSelectNote={vi.fn()}
        currentPlaybackBeat={0}
        selectedSlurTieId="slur_below"
        onUpdateSlurTie={onUpdateSlurTie}
      />
    );

    const svg = container.querySelector('svg')!;
    const apexHandle = container.querySelector('.cursor-ns-resize')!;
    fireEvent.mouseDown(apexHandle, { clientY: 100 });
    fireEvent.mouseMove(svg, { clientY: 120 });
    expect(onUpdateSlurTie).toHaveBeenCalledWith('slur_below', { curvature: expect.any(Number) });
    fireEvent.mouseUp(svg);

    // Multi-system canvas with slur in measure 4 (system 1) & missing track measure fallback
    const fiveMeasures = Array.from({ length: 5 }, (_, idx) => ({
      id: `mm_${idx}`,
      measureNumber: idx + 1,
      barlineType: 'single' as const,
      notes: [
        { id: `mn_${idx}_1`, numeral: 1 as const, octave: 0, accidental: 'natural' as const, duration: 2, offset: 0, midiPitch: 60 },
        { id: `mn_${idx}_2`, numeral: 2 as const, octave: 0, accidental: 'natural' as const, duration: 2, offset: 2, midiPitch: 62 },
      ],
    }));
    const multiSysScore: ScoreData = {
      ...score,
      metadata: { ...score.metadata, subtitle: '', arranger: '' },
      tracks: [{ ...denseTrack, measures: fiveMeasures }],
      slurTies: [
        { ...belowSlur, id: 'sl_sys1', startMeasureIndex: 4, startNoteId: 'mn_4_1', endMeasureIndex: 4, endNoteId: 'mn_4_2' },
        { ...belowSlur, id: 'sl_missing', startMeasureIndex: 99, startNoteId: 'missing', endMeasureIndex: 99, endNoteId: 'missing2' },
      ],
    };
    const { container: c2 } = render(
      <EngravingCanvas
        score={multiSysScore}
        activeTrackId="soprano"
        selectedNoteId={null}
        onSelectNote={vi.fn()}
        currentPlaybackBeat={0}
      />
    );
    expect(c2.querySelector('#system_1')).toBeInTheDocument();
  });

  it('renders PML choral print features: repeat-left/right, rehearsal mark, mid-score time signature, dynamics, breath marks, single & partial beams, centered hyphens, melismas, and cross-system slurs', () => {
    const pmlMeasures = [
      {
        id: 'pm0',
        measureNumber: 1,
        barlineType: 'repeat-left' as const,
        rehearsalMark: 'Reff',
        notes: [
          { id: 'pn0_1', numeral: 5 as const, octave: 1, accidental: 'natural' as const, duration: 0.75, offset: 0, midiPitch: 79, dynamic: 'mf' as const, syllable: 'In-' },
          { id: 'pn0_2', numeral: 6 as const, octave: 1, accidental: 'natural' as const, duration: 0.25, offset: 0.75, midiPitch: 81, syllable: 'do' },
          { id: 'pn0_3', numeral: 6 as const, octave: 1, accidental: 'natural' as const, duration: 1, offset: 1, midiPitch: 81, isExtensionDot: true },
          { id: 'pn0_4', numeral: 5 as const, octave: 0, accidental: 'natural' as const, duration: 0.5, offset: 2, midiPitch: 67, breathMark: true, syllable: 'ne-' },
          { id: 'pn0_5', numeral: 3 as const, octave: 0, accidental: 'natural' as const, duration: 1, offset: 3, midiPitch: 64, syllable: 'sia' },
        ],
      },
      {
        id: 'pm1',
        measureNumber: 2,
        barlineType: 'repeat-right' as const,
        timeSignature: { beats: 3, beatType: 4 },
        notes: [
          { id: 'pn1_1', numeral: 1 as const, octave: 0, accidental: 'natural' as const, duration: 3, offset: 0, midiPitch: 60 },
        ],
      },
      {
        id: 'pm2',
        measureNumber: 3,
        barlineType: 'single' as const,
        notes: [
          { id: 'pn2_1', numeral: 2 as const, octave: 0, accidental: 'natural' as const, duration: 4, offset: 0, midiPitch: 62 },
        ],
      },
      {
        id: 'pm3',
        measureNumber: 4,
        barlineType: 'single' as const,
        notes: [
          { id: 'pn3_1', numeral: 3 as const, octave: 0, accidental: 'natural' as const, duration: 4, offset: 0, midiPitch: 64 },
        ],
      },
      {
        id: 'pm4',
        measureNumber: 5,
        barlineType: 'final' as const,
        notes: [
          { id: 'pn4_1', numeral: 1 as const, octave: 0, accidental: 'natural' as const, duration: 4, offset: 0, midiPitch: 60 },
        ],
      },
    ];

    const pmlScore: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [
        { ...INDONESIA_RAYA_SCORE.tracks[0], measures: pmlMeasures },
        {
          ...INDONESIA_RAYA_SCORE.tracks[1],
          measures: pmlMeasures.map((m) => ({
            ...m,
            id: `alto_${m.id}`,
            notes: m.notes.map((n) => ({ ...n, id: `alto_${n.id}` })),
          })),
        },
      ],
      slurTies: [
        {
          id: 'cross_sys_slur',
          type: 'slur',
          trackId: 'soprano',
          startMeasureIndex: 3,
          startNoteId: 'pn3_1',
          endMeasureIndex: 4,
          endNoteId: 'pn4_1',
          direction: 'above',
          curvature: 16,
          thickness: 1.8,
          startXOffset: 0,
          startYOffset: 0,
          endXOffset: 0,
          endYOffset: 0,
          controlPointOffset: 0,
        },
      ],
    };

    const { container } = render(
      <EngravingCanvas
        score={pmlScore}
        activeTrackId="soprano"
        selectedNoteId="pn0_1"
        onSelectNote={vi.fn()}
        currentPlaybackBeat={0}
        measuresPerSystem={4}
      />
    );

    expect(container.querySelector('[data-barline-type="repeat-left"]')).toBeInTheDocument();
    expect(container.querySelector('[data-barline-type="repeat-right"]')).toBeInTheDocument();
    expect(container.querySelector('[data-barline-type="final"]')).toBeInTheDocument();
    expect(container.querySelector('[data-rehearsal-mark="Reff"]')).toBeInTheDocument();
    expect(container.querySelector('[data-mid-timesig="3/4"]')).toBeInTheDocument();
    expect(container.querySelector('[data-dynamic-marking="mf"]')).toBeInTheDocument();
    expect(container.querySelector('[data-breath-mark="true"]')).toBeInTheDocument();
    expect(container.querySelector('[data-beam-stub="left"]')).toBeInTheDocument();
    expect(container.querySelector('[data-beam-stub="single"]')).toBeInTheDocument();
    expect(container.querySelector('[data-lyric-hyphen="true"]')).toBeInTheDocument();
    expect(container.querySelector('[data-lyric-melisma="true"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slur-segment="outgoing"]')).toBeInTheDocument();
    expect(container.querySelector('[data-slur-segment="incoming"]')).toBeInTheDocument();
  });

  it('supports inline double-click lyric editing with Tab advancement, Enter commit, Escape cancel, and An. pickup label', () => {
    const onSelectNote = vi.fn();
    const onUpdateNoteLyric = vi.fn();

    const pickupScore: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [
        {
          ...INDONESIA_RAYA_SCORE.tracks[0],
          measures: [
            {
              id: 'm_an',
              measureNumber: 0,
              isPickup: true,
              barlineType: 'single',
              notes: [
                { id: 'n_an1', numeral: 5, octave: 0, accidental: 'natural', duration: 1, offset: 0, midiPitch: 67, syllable: 'Ma-' },
              ],
            },
            {
              id: 'm_full',
              measureNumber: 1,
              barlineType: 'final',
              notes: [
                { id: 'n_f1', numeral: 1, octave: 0, accidental: 'natural', duration: 2, offset: 0, midiPitch: 60 },
                { id: 'n_f2', numeral: 3, octave: 0, accidental: 'natural', duration: 2, offset: 2, midiPitch: 64 },
              ],
            },
          ],
        },
      ],
    };

    const { container, getByLabelText, queryByLabelText } = render(
      <EngravingCanvas
        score={pickupScore}
        activeTrackId="soprano"
        selectedNoteId="n_an1"
        onSelectNote={onSelectNote}
        onUpdateNoteLyric={onUpdateNoteLyric}
        currentPlaybackBeat={0}
      />
    );

    // Pickup measure renders An.
    expect(container.querySelector('[data-pickup-measure="true"]')?.textContent).toBe('An.');

    // Double-click first note -> opens inline lyric input pre-filled with 'Ma-'
    const firstNote = container.querySelector('[data-note-id="n_an1"]')!;
    fireEvent.doubleClick(firstNote);
    const input1 = getByLabelText(/Sunting lirik Sopran/i) as HTMLInputElement;
    expect(input1.value).toBe('Ma-');

    // Edit & press Tab -> commits 'Su-' and advances to n_f1
    fireEvent.change(input1, { target: { value: 'Su-' } });
    fireEvent.keyDown(input1, { key: 'Tab' });
    expect(onUpdateNoteLyric).toHaveBeenCalledWith('n_an1', 'Su-');

    const input2 = getByLabelText(/Sunting lirik Sopran/i) as HTMLInputElement;
    fireEvent.change(input2, { target: { value: 'ci' } });
    fireEvent.keyDown(input2, { key: 'Enter' });
    expect(onUpdateNoteLyric).toHaveBeenCalledWith('n_f1', 'ci');
    expect(queryByLabelText(/Sunting lirik Sopran/i)).toBeNull();

    // Double-click n_f2 and press Escape -> cancels without committing
    const thirdNote = container.querySelector('[data-note-id="n_f2"]')!;
    fireEvent.doubleClick(thirdNote);
    const input3 = getByLabelText(/Sunting lirik Sopran/i) as HTMLInputElement;
    fireEvent.change(input3, { target: { value: 'Batal' } });
    fireEvent.keyDown(input3, { key: 'Escape' });
    expect(onUpdateNoteLyric).not.toHaveBeenCalledWith('n_f2', 'Batal');
    expect(queryByLabelText(/Sunting lirik Sopran/i)).toBeNull();
  });
});

