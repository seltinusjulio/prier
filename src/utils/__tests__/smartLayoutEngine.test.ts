import { describe, it, expect } from 'vitest';
import {
  estimateLyricWidth,
  estimateChordWidth,
  calculateMeasureComplexity,
  computeOpticalBeatAnchors,
  computeSmartScoreLayout,
} from '../smartLayoutEngine';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';
import { NoteItem, ScoreMetadata, VoiceTrack, ChordItem } from '../../types/music';

describe('smartLayoutEngine', () => {
  const baseMetadata: ScoreMetadata = {
    ...INDONESIA_RAYA_SCORE.metadata,
    typographyPreset: 'classic-serif',
  };

  describe('width estimators', () => {
    it('estimates lyric widths across monospace, serif, and sans fonts', () => {
      expect(estimateLyricWidth(undefined, 'Inter')).toBe(0);
      expect(estimateLyricWidth('   ', 'Inter')).toBe(0);

      const mono = estimateLyricWidth('bang-', "'Courier Prime', monospace", 13);
      const serif = estimateLyricWidth('bang-', "'EB Garamond', serif", 13);
      const sans = estimateLyricWidth('bang', "'Plus Jakarta Sans', sans-serif", 13);

      expect(mono).toBeGreaterThan(serif);
      expect(serif).toBeGreaterThan(sans);
    });

    it('estimates chord symbol widths', () => {
      expect(estimateChordWidth('')).toBe(0);
      expect(estimateChordWidth('C')).toBeGreaterThan(0);
      expect(estimateChordWidth('C#m7(b5)')).toBeGreaterThan(estimateChordWidth('C'));
    });
  });

  describe('calculateMeasureComplexity', () => {
    it('calculates higher minimum width for dense measures with accidentals, lyrics, chords, and special barlines', () => {
      const tracks: VoiceTrack[] = [
        {
          id: 'soprano',
          name: 'Sopran',
          shortName: 'S',
          clef: 'treble',
          color: '#38BDF8',
          volume: 0.9,
          muted: false,
          solo: false,
          measures: [
            {
              id: 'm0',
              measureNumber: 1,
              barlineType: 'single',
              notes: [
                { id: 'n1', numeral: 1, octave: 0, accidental: 'natural', duration: 4, offset: 0, midiPitch: 60 },
              ],
            },
            {
              id: 'm1',
              measureNumber: 2,
              barlineType: 'final',
              notes: [
                { id: 'a1', numeral: 1, octave: 1, accidental: 'sharp', duration: 0.25, offset: 0, midiPitch: 73, syllable: 'me-' },
                { id: 'a2', numeral: 2, octave: 0, accidental: 'flat', duration: 0.25, offset: 0.25, midiPitch: 61, syllable: 'nge-' },
                { id: 'a3', numeral: 3, octave: 0, accidental: 'natural', duration: 0.25, offset: 0.5, midiPitch: 64, syllable: 'pak-' },
                { id: 'a4', numeral: 4, octave: 0, accidental: 'sharp', duration: 0.25, offset: 0.75, midiPitch: 66, syllable: 'kan' },
                { id: 'a5', numeral: 5, octave: 0, accidental: 'natural', duration: 1, offset: 1, midiPitch: 67, syllable: 'sa-' },
                { id: 'a6', numeral: 6, octave: 0, accidental: 'natural', duration: 1, offset: 2, midiPitch: 69, syllable: 'yap-' },
                { id: 'a7', numeral: 7, octave: 0, accidental: 'natural', duration: 1, offset: 3, midiPitch: 71, syllable: 'nya' },
              ],
            },
          ],
        },
      ];
      const chords: ChordItem[] = [
        { id: 'c1', measureIndex: 1, beatOffset: 0, symbol: 'Cmaj7' },
        { id: 'c2', measureIndex: 1, beatOffset: 2, symbol: 'G7/B' },
      ];

      const sparse = calculateMeasureComplexity(0, tracks, chords, baseMetadata, 4);
      const dense = calculateMeasureComplexity(1, tracks, chords, baseMetadata, 4);

      expect(dense.minWidth).toBeGreaterThan(sparse.minWidth);
      expect(dense.idealWidth).toBeGreaterThan(sparse.idealWidth);
      expect(dense.uniqueBeats).toEqual([0, 0.25, 0.5, 0.75, 1, 2, 3]);

      const typewriterDense = calculateMeasureComplexity(
        1,
        tracks,
        chords,
        { ...baseMetadata, typographyPreset: 'heritage-typewriter', aesthetics: { smartLayoutMode: 'spacious' } },
        4
      );
      expect(typewriterDense.minWidth).toBeGreaterThanOrEqual(dense.minWidth);
    });
  });

  describe('computeOpticalBeatAnchors', () => {
    const mkTracks = (notes: NoteItem[]): VoiceTrack[] => [
      {
        id: 'soprano',
        name: 'S',
        shortName: 'S',
        clef: 'treble',
        color: '#000',
        volume: 1,
        muted: false,
        solo: false,
        measures: [{ id: 'm0', measureNumber: 1, barlineType: 'single', notes }],
      },
    ];

    it('handles empty and single-beat anchors', () => {
      const empty = computeOpticalBeatAnchors(0, 100, 200, [], [], 4, baseMetadata);
      expect(empty.get(0)).toBe(124);

      const single = computeOpticalBeatAnchors(0, 100, 200, [0], [], 4, baseMetadata);
      expect(single.get(0)).toBeGreaterThan(120);
    });

    it('prevents lyric and accidental collisions and compresses cleanly when measure is tight', () => {
      const notes: NoteItem[] = [
        { id: '1', numeral: 1, octave: 0, accidental: 'sharp', duration: 0.25, offset: 0, midiPitch: 61, syllable: 'berkibarlah-' },
        { id: '2', numeral: 2, octave: 0, accidental: 'natural', duration: 0.25, offset: 0.25, midiPitch: 62, syllable: 'bendera-' },
        { id: '3', numeral: 3, octave: 0, accidental: 'natural', duration: 0.5, offset: 0.5, midiPitch: 64, syllable: 'ku' },
        { id: '4', numeral: 5, octave: 0, accidental: 'natural', duration: 1, offset: 3.5, midiPitch: 67, syllable: 'hi' },
      ];
      const tracks = mkTracks(notes);
      const uniqueBeats = [0, 0.25, 0.5, 3.5];

      // Generous width
      const wideAnchors = computeOpticalBeatAnchors(0, 100, 400, uniqueBeats, tracks, 4, baseMetadata);
      expect(wideAnchors.get(0.25)! - wideAnchors.get(0)!).toBeGreaterThanOrEqual(24);
      expect(wideAnchors.get(3.5)!).toBeLessThanOrEqual(480);

      // Tight width triggers compression branch
      const tightAnchors = computeOpticalBeatAnchors(0, 100, 110, uniqueBeats, tracks, 4, {
        ...baseMetadata,
        typographyPreset: 'vintage-choral',
      });
      expect(tightAnchors.get(0.25)!).toBeGreaterThan(tightAnchors.get(0)!);
      expect(tightAnchors.get(0.5)!).toBeGreaterThan(tightAnchors.get(0.25)!);

      // Right-bound overflow check
      const edgeAnchors = computeOpticalBeatAnchors(0, 100, 240, [0, 3.8, 3.9], tracks, 4, baseMetadata);
      expect(edgeAnchors.get(3.9)!).toBeLessThanOrEqual(320);
    });
  });

  describe('computeSmartScoreLayout', () => {
    it('computes full score layout across presets and respects smartLayoutEnabled toggle', () => {
      const layoutParams = {
        numSystems: Math.ceil(INDONESIA_RAYA_SCORE.tracks[0].measures.length / 4),
        measuresPerSystem: 4,
        totalMeasures: INDONESIA_RAYA_SCORE.tracks[0].measures.length,
        contentWidth: 960,
        pageMarginX: 50,
        headerHeight: 160,
        chordLaneHeight: 24,
        trackHeight: 72,
        systemHeight: 24 + 4 * 72 + 24,
        systemGap: 42,
        beatsPerMeasure: 4,
        tracks: INDONESIA_RAYA_SCORE.tracks,
        chords: INDONESIA_RAYA_SCORE.chords || [],
        metadata: baseMetadata,
      };

      const smartResult = computeSmartScoreLayout(layoutParams);
      expect(smartResult.systems.length).toBeGreaterThan(0);
      expect(smartResult.measureMap.size).toBe(layoutParams.totalMeasures);
      expect(smartResult.noteCoords.size).toBeGreaterThan(0);
      expect(smartResult.diagnostics.isOptimized).toBe(true);
      expect(smartResult.diagnostics.minNoteGapPx).toBeGreaterThanOrEqual(15);

      // Test disabled mode (uniform spacing)
      const uniformResult = computeSmartScoreLayout({
        ...layoutParams,
        metadata: {
          ...baseMetadata,
          aesthetics: { smartLayoutEnabled: false },
        },
      });
      expect(uniformResult.diagnostics.isOptimized).toBe(false);
      expect(uniformResult.measureMap.get(0)?.width).toBe(uniformResult.measureMap.get(1)?.width);

      // Test constrained narrow contentWidth (triggers scale < 1 branch)
      const narrowResult = computeSmartScoreLayout({
        ...layoutParams,
        contentWidth: 320,
      });
      expect(narrowResult.diagnostics.collisionsAvoided).toBeGreaterThan(0);

      // Test chord & note interpolation when beatOffset isn't in beatAnchors
      const customChordResult = computeSmartScoreLayout({
        ...layoutParams,
        chords: [{ id: 'c_mid', measureIndex: 0, beatOffset: 2.33, symbol: 'D7' }],
      });
      expect(customChordResult.chordCoords.get('c_mid')).toBeDefined();
    });
  });
});
