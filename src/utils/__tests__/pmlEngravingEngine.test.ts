import { describe, it, expect } from 'vitest';
import {
  getNoteBeamLevel,
  computePmlBeamGroups,
  computeBeamPrimaryY,
  computeDynamicY,
  getEffectiveMeasureTimeSignature,
  getMidScoreTimeSignatureChange,
  formatDisplaySyllable,
  computeTrackSystemLyricDecorations,
  computeSlurSegmentForSystem,
  NoteCoordLookupEntry,
} from '../pmlEngravingEngine';
import { NoteItem, ScoreMetadata, SlurTieArticulation, VoiceTrack } from '../../types/music';

function makeNote(overrides: Partial<NoteItem> & { id: string }): NoteItem {
  return {
    numeral: 1,
    octave: 0,
    accidental: 'natural',
    duration: 1,
    offset: 0,
    midiPitch: 60,
    ...overrides,
  };
}

const SAMPLE_METRICS = {
  beamClearanceWithoutDot: 18,
  beamClearanceWithDot: 25,
  upperDot2ndOffsetY: 23,
};

const BASE_META: ScoreMetadata = {
  title: 'Test',
  subtitle: '',
  composer: '',
  arranger: '',
  lyricist: '',
  keyRoot: 'C',
  keyMode: 'major',
  timeSignature: { beats: 4, beatType: 4 },
  bpm: 100,
  tempoMarking: 'Moderato',
  typographyPreset: 'vintage-choral',
  fontSize: 16,
  lineSpacing: 1.25,
};

describe('pmlEngravingEngine', () => {
  it('computes single isolated 1/8 and 1/16 note beams and multi-level partial/stub beams accurately', () => {
    // 1. Isolated single 1/8 note and isolated single 1/16 note
    const singleEighth = makeNote({ id: 'n1', duration: 0.5, offset: 0 });
    const quarter = makeNote({ id: 'n2', duration: 1, offset: 1 });
    const singleSixteenth = makeNote({ id: 'n3', duration: 0.25, offset: 2 });

    expect(getNoteBeamLevel(quarter)).toBe(0);
    expect(getNoteBeamLevel(singleEighth)).toBe(1);
    expect(getNoteBeamLevel(singleSixteenth)).toBe(2);
    expect(getNoteBeamLevel(makeNote({ id: 'n32', duration: 0.125, offset: 0 }))).toBe(3);

    const groups = computePmlBeamGroups([singleEighth, quarter, singleSixteenth]);
    expect(groups).toHaveLength(2);
    expect(groups[0].segments).toEqual([
      { level: 1, startNoteId: 'n1', endNoteId: 'n1', startIndex: 0, endIndex: 0, stub: 'single' },
    ]);
    expect(groups[1].segments).toHaveLength(2);
    expect(groups[1].segments[0]).toMatchObject({ level: 1, stub: 'single' });
    expect(groups[1].segments[1]).toMatchObject({ level: 2, stub: 'single' });

    // 2. Dotted 1/8 (0.75) + 1/16 (0.25) -> full level-1 span + left-facing level-2 stub on the 1/16 note
    const dottedGroup = computePmlBeamGroups([
      makeNote({ id: 'd1', duration: 0.75, offset: 0 }),
      makeNote({ id: 'd2', duration: 0.25, offset: 0.75 }),
    ]);
    expect(dottedGroup).toHaveLength(1);
    expect(dottedGroup[0].segments).toEqual([
      { level: 1, startNoteId: 'd1', endNoteId: 'd2', startIndex: 0, endIndex: 1, stub: null },
      { level: 2, startNoteId: 'd2', endNoteId: 'd2', startIndex: 1, endIndex: 1, stub: 'left' },
    ]);

    // 3. Reverse Scotch snap: 1/16 (0.25) + dotted 1/8 (0.75) -> right-facing level-2 stub on first note
    const snapGroup = computePmlBeamGroups([
      makeNote({ id: 's1', duration: 0.25, offset: 0 }),
      makeNote({ id: 's2', duration: 0.75, offset: 0.25 }),
    ]);
    expect(snapGroup[0].segments[1]).toMatchObject({ level: 2, startNoteId: 's1', stub: 'right' });

    // 4. Mixed 1/8 + 1/16 + 1/16 -> full level-1 span + partial level-2 span over last two notes
    const mixedGroup = computePmlBeamGroups([
      makeNote({ id: 'm1', duration: 0.5, offset: 0 }),
      makeNote({ id: 'm2', duration: 0.25, offset: 0.5 }),
      makeNote({ id: 'm3', duration: 0.25, offset: 0.75 }),
    ]);
    expect(mixedGroup[0].segments).toEqual([
      { level: 1, startNoteId: 'm1', endNoteId: 'm3', startIndex: 0, endIndex: 2, stub: null },
      { level: 2, startNoteId: 'm2', endNoteId: 'm3', startIndex: 1, endIndex: 2, stub: null },
    ]);

    // 5. Middle isolated 1/16 inside 3-note group + extension dot participating inside a beat beam
    const middleAndDot = computePmlBeamGroups([
      makeNote({ id: 'x1', duration: 0.5, offset: 0, octave: 2 }),
      makeNote({ id: 'x2', duration: 0.25, offset: 0.5, isExtensionDot: true }),
      makeNote({ id: 'x3', duration: 0.5, offset: 0.75 }),
    ]);
    expect(middleAndDot[0].maxUpperOctave).toBe(2);
    expect(middleAndDot[0].segments[0]).toMatchObject({ level: 1, startNoteId: 'x1', endNoteId: 'x3', stub: null });
    expect(middleAndDot[0].segments[1]).toMatchObject({ level: 2, startNoteId: 'x2', stub: 'right' });
  });

  it('computes optical beam clearance and dynamic Y coordinates for 0, 1, and 2+ upper octave dots', () => {
    const baseY = 100;
    const y0 = computeBeamPrimaryY(baseY, 0, SAMPLE_METRICS);
    const y1 = computeBeamPrimaryY(baseY, 1, SAMPLE_METRICS);
    const y2 = computeBeamPrimaryY(baseY, 2, SAMPLE_METRICS);
    expect(y0).toBe(82);
    expect(y1).toBe(75);
    expect(y2).toBeLessThan(y1);

    // Dynamic sits higher above beams and upper octave dots
    expect(computeDynamicY(baseY, 0, 0, SAMPLE_METRICS)).toBeLessThan(y0);
    expect(computeDynamicY(baseY, 1, 0, SAMPLE_METRICS)).toBeLessThan(y1);
    expect(computeDynamicY(baseY, 2, 0, SAMPLE_METRICS)).toBeLessThan(y2 + 4);
    expect(computeDynamicY(baseY, 2, 2, SAMPLE_METRICS)).toBeLessThan(y2 - 4);
  });

  it('resolves per-measure time signatures and detects mid-score time signature changes', () => {
    const track: VoiceTrack = {
      id: 'soprano',
      name: 'Sopran',
      shortName: 'S',
      clef: 'treble',
      color: '#1E4E79',
      volume: 1,
      muted: false,
      solo: false,
      measures: [
        { id: 'm1', measureNumber: 1, barlineType: 'single', notes: [makeNote({ id: 'n1' })] },
        { id: 'm2', measureNumber: 2, barlineType: 'single', timeSignature: { beats: 3, beatType: 4 }, notes: [makeNote({ id: 'n2' })] },
        { id: 'm3', measureNumber: 3, barlineType: 'single', timeSignature: { beats: 3, beatType: 4 }, notes: [makeNote({ id: 'n3' })] },
      ],
    };

    expect(getEffectiveMeasureTimeSignature([track], 0, BASE_META)).toEqual({ beats: 4, beatType: 4 });
    expect(getEffectiveMeasureTimeSignature([track], 1, BASE_META)).toEqual({ beats: 3, beatType: 4 });
    expect(getMidScoreTimeSignatureChange([track], 0, BASE_META)).toBeNull();
    expect(getMidScoreTimeSignatureChange([track], 1, BASE_META)).toEqual({ beats: 3, beatType: 4 });
    expect(getMidScoreTimeSignatureChange([track], 2, BASE_META)).toBeNull();

    // Measure 0 explicit override differing from metadata triggers indicator
    track.measures[0].timeSignature = { beats: 6, beatType: 8 };
    expect(getMidScoreTimeSignatureChange([track], 0, BASE_META)).toEqual({ beats: 6, beatType: 8 });
  });

  it('formats display syllables, centers inter-syllable hyphens, handles system-break hyphens, and generates melisma extenders', () => {
    expect(formatDisplaySyllable('In-')).toEqual({ displayText: 'In', hasTrailingHyphen: true });
    expect(formatDisplaySyllable('sia')).toEqual({ displayText: 'sia', hasTrailingHyphen: false });
    expect(formatDisplaySyllable('-')).toEqual({ displayText: '-', hasTrailingHyphen: false });
    expect(formatDisplaySyllable(undefined)).toEqual({ displayText: '', hasTrailingHyphen: false });

    const n1 = makeNote({ id: 'n1', offset: 0, syllable: 'In-' });
    const n2 = makeNote({ id: 'n2', offset: 1, syllable: 'do' });
    const n3 = makeNote({ id: 'n3', offset: 2, isExtensionDot: true });
    const n4 = makeNote({ id: 'n4', offset: 3, syllable: 'ne-' });
    const n5 = makeNote({ id: 'n5', offset: 0, syllable: 'sia' });

    const track: VoiceTrack = {
      id: 'soprano',
      name: 'Sopran',
      shortName: 'S',
      clef: 'treble',
      color: '#1E4E79',
      volume: 1,
      muted: false,
      solo: false,
      measures: [
        { id: 'm1', measureNumber: 1, barlineType: 'single', notes: [n1, n2, n3, n4] },
        { id: 'm2', measureNumber: 2, barlineType: 'single', notes: [n5] },
      ],
    };

    const noteCoordMap = new Map<string, NoteCoordLookupEntry>([
      ['soprano_0_n1', { x: 120, y: 200, trackId: 'soprano', measureIndex: 0, noteId: 'n1', hasUpperDot: false, hasLowerDot: false, note: n1 }],
      ['soprano_0_n2', { x: 180, y: 200, trackId: 'soprano', measureIndex: 0, noteId: 'n2', hasUpperDot: false, hasLowerDot: false, note: n2 }],
      ['soprano_0_n3', { x: 240, y: 200, trackId: 'soprano', measureIndex: 0, noteId: 'n3', hasUpperDot: false, hasLowerDot: false, note: n3 }],
      ['soprano_0_n4', { x: 300, y: 200, trackId: 'soprano', measureIndex: 0, noteId: 'n4', hasUpperDot: false, hasLowerDot: false, note: n4 }],
    ]);

    const result = computeTrackSystemLyricDecorations({
      track,
      startMeasureIdx: 0,
      endMeasureIdx: 1,
      noteCoordMap,
      slurTies: [],
      systemRightX: 340,
      lyricFont: 'Georgia, serif',
      lyricOffsetY: 28,
    });

    // Centered hyphen between 'In' (120) and 'do' (180), plus end-of-line hyphen after 'ne-' (300) because m2 has 'sia'
    expect(result.hyphens).toHaveLength(2);
    expect(result.hyphens[0].x).toBeGreaterThan(120);
    expect(result.hyphens[0].x).toBeLessThan(180);
    expect(result.hyphens[1].x).toBeGreaterThan(300);

    // Melisma extender from 'do' (180) across extension dot (240)
    expect(result.melismas).toHaveLength(1);
    expect(result.melismas[0].x1).toBeGreaterThan(180);
    expect(result.melismas[0].x2).toBeGreaterThanOrEqual(240);
  });

  it('splits cross-system slurs into outgoing, bridge, and incoming segments while preserving full handles on same-system slurs', () => {
    const baseSlur: SlurTieArticulation = {
      id: 'sl1',
      type: 'slur',
      trackId: 'soprano',
      startMeasureIndex: 1,
      startNoteId: 'n_start',
      endMeasureIndex: 9,
      endNoteId: 'n_end',
      direction: 'above',
      curvature: 16,
      thickness: 1.8,
      startXOffset: 0,
      startYOffset: 0,
      endXOffset: 0,
      endYOffset: 0,
      controlPointOffset: 0,
    };

    const noteCoordMap = new Map<string, NoteCoordLookupEntry>([
      ['soprano_1_n_start', { x: 420, y: 200, trackId: 'soprano', measureIndex: 1, noteId: 'n_start', hasUpperDot: false, hasLowerDot: false, note: makeNote({ id: 'n_start' }) }],
      ['soprano_9_n_end', { x: 260, y: 500, trackId: 'soprano', measureIndex: 9, noteId: 'n_end', hasUpperDot: false, hasLowerDot: false, note: makeNote({ id: 'n_end' }) }],
    ]);

    // System 0 (measures 0..3) -> outgoing
    const outSeg = computeSlurSegmentForSystem({
      slur: baseSlur,
      startMeasureIdx: 0,
      endMeasureIdx: 4,
      noteCoordMap,
      trackBaselineY: 200,
      systemStartX: 85,
      systemRightX: 1005,
    });
    expect(outSeg?.kind).toBe('outgoing');
    expect(outSeg?.showHandles).toBe(false);
    expect(outSeg?.xStart).toBe(420);
    expect(outSeg?.xEnd).toBe(1001);

    // System 1 (measures 4..7) -> bridge across full intermediate system
    const bridgeSeg = computeSlurSegmentForSystem({
      slur: baseSlur,
      startMeasureIdx: 4,
      endMeasureIdx: 8,
      noteCoordMap,
      trackBaselineY: 350,
      systemStartX: 85,
      systemRightX: 1005,
    });
    expect(bridgeSeg?.kind).toBe('bridge');
    expect(bridgeSeg?.xStart).toBe(91);
    expect(bridgeSeg?.xEnd).toBe(1001);

    // System 2 (measures 8..11) -> incoming
    const inSeg = computeSlurSegmentForSystem({
      slur: baseSlur,
      startMeasureIdx: 8,
      endMeasureIdx: 12,
      noteCoordMap,
      trackBaselineY: 500,
      systemStartX: 85,
      systemRightX: 1005,
    });
    expect(inSeg?.kind).toBe('incoming');
    expect(inSeg?.xStart).toBe(91);
    expect(inSeg?.xEnd).toBe(260);

    // System 3 (measures 12..15) -> null (outside slur range)
    expect(
      computeSlurSegmentForSystem({
        slur: baseSlur,
        startMeasureIdx: 12,
        endMeasureIdx: 16,
        noteCoordMap,
        trackBaselineY: 650,
        systemStartX: 85,
        systemRightX: 1005,
      })
    ).toBeNull();
  });
});
