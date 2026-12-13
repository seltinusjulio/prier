import { describe, it, expect } from 'vitest';
import {
  clampBottomPanelHeight,
  computePianoRollInitialScrollTop,
  MIN_BOTTOM_PANEL_HEIGHT,
} from '../workspaceLayout';
import type { VoiceTrack } from '../../types/music';

describe('workspaceLayout helpers', () => {
  it('enforces lower bound and reserves engraving canvas room when clamping bottom panel height', () => {
    expect(clampBottomPanelHeight(80, 700)).toBe(MIN_BOTTOM_PANEL_HEIGHT);
    expect(clampBottomPanelHeight(260, 700)).toBe(260);
    // 62% of 700 is 434, 700 - 220 is 480 -> upper bound 434
    expect(clampBottomPanelHeight(600, 700)).toBe(434);
    // On tight 500px workspace: 500 - 220 = 280 < 62% (310) -> upper bound 280
    expect(clampBottomPanelHeight(400, 500)).toBe(280);
    // Non-finite input falls back cleanly
    expect(clampBottomPanelHeight(Number.NaN, 700)).toBe(240);
  });

  it('centers Piano Roll scrollTop on median note pitch and falls back by clef', () => {
    const bassTrack: VoiceTrack = {
      id: 'bass',
      name: 'Bas',
      shortName: 'B',
      clef: 'bass',
      color: '#0F766E',
      volume: 0.9,
      muted: false,
      solo: false,
      measures: [
        {
          id: 'm1',
          measureNumber: 1,
          barlineType: 'single',
          notes: [
            { id: 'n1', numeral: 1, octave: -1, accidental: 'natural', duration: 1, offset: 0, midiPitch: 48 },
            { id: 'n2', numeral: 5, octave: -1, accidental: 'natural', duration: 1, offset: 1, midiPitch: 55 },
            { id: 'n3', numeral: 1, octave: 0, accidental: 'natural', duration: 1, offset: 2, midiPitch: 60 },
          ],
        },
      ],
    };

    // minMidi=48, maxMidi=84 (37 rows * 22px = 814px), median=55 -> rowIdx=29 -> centerY=649
    // viewport=200 -> 649 - 100 = 549
    const scrollBass = computePianoRollInitialScrollTop({
      track: bassTrack,
      minMidi: 48,
      maxMidi: 84,
      rowHeight: 22,
      viewportHeight: 200,
    });
    expect(scrollBass).toBe(549);

    // Empty treble track falls back to E4 (64) -> rowIdx=20 -> centerY=451 -> scroll=351
    const emptyTreble: VoiceTrack = { ...bassTrack, id: 'soprano', clef: 'treble', measures: [] };
    const scrollTreble = computePianoRollInitialScrollTop({
      track: emptyTreble,
      minMidi: 48,
      maxMidi: 84,
      rowHeight: 22,
      viewportHeight: 200,
    });
    expect(scrollTreble).toBe(351);

    // Empty bass track falls back to F3 (53) -> rowIdx=31 -> centerY=693 -> clamped to maxScroll (614)
    const emptyBass: VoiceTrack = { ...bassTrack, measures: [] };
    const scrollEmptyBass = computePianoRollInitialScrollTop({
      track: emptyBass,
      minMidi: 48,
      maxMidi: 84,
      rowHeight: 22,
      viewportHeight: 200,
    });
    expect(scrollEmptyBass).toBe(593);
  });
});
