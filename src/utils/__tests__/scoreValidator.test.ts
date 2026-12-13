import { describe, it, expect } from 'vitest';
import { validateAndSanitizeScore } from '../scoreValidator';
import { notAngkaToMidi } from '../musicTheory';

describe('scoreValidator', () => {
  it('returns null for primitives, missing metadata, blank title, or empty/invalid tracks', () => {
    expect(validateAndSanitizeScore(null)).toBeNull();
    expect(validateAndSanitizeScore(undefined)).toBeNull();
    expect(validateAndSanitizeScore('string')).toBeNull();
    expect(validateAndSanitizeScore(42)).toBeNull();
    expect(validateAndSanitizeScore({})).toBeNull();
    expect(validateAndSanitizeScore({ metadata: null, tracks: [{}] })).toBeNull();
    expect(validateAndSanitizeScore({ metadata: { title: 'Test' }, tracks: [] })).toBeNull();
    expect(validateAndSanitizeScore({ metadata: { title: '   ' }, tracks: [{}] })).toBeNull();
    expect(validateAndSanitizeScore({ metadata: { title: 'Test' }, tracks: [null, 'bad'] })).toBeNull();
  });

  it('clamps extreme numeric values and normalizes invalid enums/fields safely', () => {
    const raw = {
      metadata: {
        title: '  Lagu Uji Stabilitas  ',
        subtitle: 'Subjudul',
        composer: 123,
        arranger: 'Arr',
        lyricist: 'Lir',
        keyRoot: 'INVALID_KEY',
        keyMode: 'minor',
        timeSignature: { beats: 99, beatType: 7 },
        bpm: 9999,
        tempoMarking: 'Allegro',
        typographyPreset: 'unknown-preset',
        fontSize: -5,
        lineSpacing: 100,
        aesthetics: { smartLayoutEnabled: true },
      },
      tracks: [
        {
          id: '',
          name: '',
          shortName: '',
          clef: 'bass',
          color: '',
          volume: -2,
          muted: 1,
          solo: 0,
          measures: [
            {
              id: '',
              measureNumber: -4,
              barlineType: 'unknown-barline',
              notes: [
                null,
                {
                  id: '',
                  numeral: 5,
                  octave: 10,
                  accidental: 'double-sharp',
                  duration: 99,
                  offset: -10,
                  midiPitch: 999,
                  syllable: 'La',
                  tieStart: true,
                  tieEnd: true,
                  slurStart: true,
                  slurEnd: true,
                  isExtensionDot: false,
                },
                {
                  id: 'n_rest',
                  numeral: 99,
                  octave: -10,
                  accidental: 'sharp',
                  duration: 0.001,
                  offset: 1,
                  midiPitch: 60,
                  isExtensionDot: true,
                },
              ],
            },
            {
              // Empty notes array should fall back to a whole rest
              id: 'm_empty',
              measureNumber: 2,
              barlineType: 'final',
              notes: [],
            },
            'non-object-measure',
          ],
        },
        {
          // Track with empty measures array should receive a default measure
          id: 'alto',
          name: 'Alto',
          shortName: 'A',
          clef: 'treble',
          color: '#6D28D9',
          volume: 2.5,
          measures: [],
        },
        // 5th-index style fallback check
        {},
        {},
        {},
      ],
      chords: [
        null,
        {
          id: '',
          measureIndex: -5,
          beatOffset: 50,
          symbol: '',
          notes: [60, 64, 999, 'bad', NaN, 67],
        },
        {
          id: 'ch_valid',
          measureIndex: 1,
          beatOffset: 2,
          symbol: 'G7',
        },
      ],
      slurTies: [
        null,
        { startNoteId: 123, endNoteId: 'n2' }, // dropped
        {
          id: '',
          type: 'tie',
          trackId: 'soprano',
          startMeasureIndex: -1,
          startNoteId: 'n1',
          endMeasureIndex: 2000,
          endNoteId: 'n2',
          direction: 'below',
          curvature: 100,
          thickness: 0.1,
          startXOffset: -100,
          startYOffset: 100,
          endXOffset: 100,
          endYOffset: -100,
          controlPointOffset: 999,
        },
      ],
    };

    const result = validateAndSanitizeScore(raw);
    expect(result).not.toBeNull();
    if (!result) return;

    // Metadata checks
    expect(result.metadata.title).toBe('Lagu Uji Stabilitas');
    expect(result.metadata.composer).toBe('');
    expect(result.metadata.keyRoot).toBe('C');
    expect(result.metadata.keyMode).toBe('minor');
    expect(result.metadata.timeSignature).toEqual({ beats: 12, beatType: 4 });
    expect(result.metadata.bpm).toBe(240);
    expect(result.metadata.typographyPreset).toBe('classic-serif');
    expect(result.metadata.fontSize).toBe(10);
    expect(result.metadata.lineSpacing).toBe(2.2);
    expect(result.metadata.aesthetics).toEqual({ smartLayoutEnabled: true });

    // Track 0 checks
    const t0 = result.tracks[0];
    expect(t0.id).toBe('soprano');
    expect(t0.name).toBe('Sopran');
    expect(t0.shortName).toBe('S');
    expect(t0.clef).toBe('bass');
    expect(t0.volume).toBe(0);
    expect(t0.muted).toBe(true);
    expect(t0.solo).toBe(false);

    // Measure 0 notes
    const m0 = t0.measures[0];
    expect(m0.measureNumber).toBe(1);
    expect(m0.barlineType).toBe('single');
    expect(m0.notes).toHaveLength(2);
    expect(m0.notes[0].numeral).toBe(5);
    expect(m0.notes[0].octave).toBe(3);
    expect(m0.notes[0].accidental).toBe('natural');
    expect(m0.notes[0].duration).toBe(8);
    expect(m0.notes[0].offset).toBe(0);
    expect(m0.notes[0].midiPitch).toBe(notAngkaToMidi(5, 3, 'natural', 'C'));
    expect(m0.notes[0].syllable).toBe('La');
    expect(m0.notes[0].tieStart).toBe(true);

    // Invalid numeral 99 becomes rest 0 with midiPitch 0
    expect(m0.notes[1].numeral).toBe(0);
    expect(m0.notes[1].midiPitch).toBe(0);
    expect(m0.notes[1].duration).toBe(0.125);
    expect(m0.notes[1].isExtensionDot).toBe(true);

    // Empty measure fallback rest
    expect(t0.measures[1].barlineType).toBe('final');
    expect(t0.measures[1].notes).toHaveLength(1);
    expect(t0.measures[1].notes[0].numeral).toBe(0);

    // Non-object measure fallback
    expect(t0.measures[2].notes).toHaveLength(1);

    // Track 1 volume clamped to 1 & default measure
    expect(result.tracks[1].volume).toBe(1);
    expect(result.tracks[1].measures).toHaveLength(1);

    // Track 4 (index >= 4) default naming fallback
    expect(result.tracks[4].id).toBe('track_5');
    expect(result.tracks[4].name).toBe('Jalur 5');
    expect(result.tracks[4].shortName).toBe('V');

    // Chords sanitized
    expect(result.chords).toHaveLength(2);
    expect(result.chords![0].id).toBe('ch_1');
    expect(result.chords![0].measureIndex).toBe(0);
    expect(result.chords![0].beatOffset).toBe(12);
    expect(result.chords![0].symbol).toBe('C');
    expect(result.chords![0].notes).toEqual([60, 64, 67]);
    expect(result.chords![1].notes).toBeUndefined();

    // SlurTies sanitized
    expect(result.slurTies).toHaveLength(1);
    expect(result.slurTies![0]).toMatchObject({
      id: 'slur_1',
      type: 'tie',
      trackId: 'soprano',
      startMeasureIndex: 0,
      endMeasureIndex: 999,
      direction: 'below',
      curvature: 48,
      thickness: 0.8,
      startXOffset: -50,
      startYOffset: 50,
      endXOffset: 50,
      endYOffset: -50,
      controlPointOffset: 60,
    });
  });

  it('preserves valid midiPitch, valid keyRoot, valid beatType, valid preset, and omits optional chords/slurs if missing', () => {
    const result = validateAndSanitizeScore({
      metadata: {
        title: 'Lagu Valid',
        keyRoot: 'G',
        keyMode: 'major',
        timeSignature: { beats: 3, beatType: 8 },
        bpm: 112,
        typographyPreset: 'modern-sans',
        fontSize: 18,
        lineSpacing: 1.5,
      },
      tracks: [
        {
          id: 'soprano',
          name: 'Sopran',
          shortName: 'S',
          clef: 'treble',
          color: '#1E4E79',
          volume: 0.75,
          measures: [
            {
              id: 'm1',
              measureNumber: 1,
              barlineType: 'double',
              notes: [
                {
                  id: 'n1',
                  numeral: 1,
                  octave: 0,
                  accidental: 'natural',
                  duration: 1,
                  offset: 0,
                  midiPitch: 67,
                },
              ],
            },
          ],
        },
      ],
    });

    expect(result).not.toBeNull();
    expect(result!.metadata.keyRoot).toBe('G');
    expect(result!.metadata.timeSignature).toEqual({ beats: 3, beatType: 8 });
    expect(result!.metadata.typographyPreset).toBe('modern-sans');
    expect(result!.tracks[0].measures[0].notes[0].midiPitch).toBe(67);
    expect(result!.chords).toEqual([]);
    expect(result!.slurTies).toEqual([]);
  });

  it('preserves repeat-left/repeat-right, normalizes legacy repeat-start/repeat-end, and keeps rehearsal marks, measure time signatures, melisma, and chord display options', () => {
    const result = validateAndSanitizeScore({
      metadata: {
        title: 'Uji Fideli Penuh',
        keyRoot: 'C',
        keyMode: 'major',
        timeSignature: { beats: 4, beatType: 4 },
        bpm: 96,
        showChords: true,
        chordNotationStyle: 'roman',
      },
      tracks: [
        {
          id: 'soprano',
          name: 'Sopran',
          shortName: 'S',
          clef: 'treble',
          color: '#1E4E79',
          volume: 0.9,
          measures: [
            {
              id: 'm1',
              measureNumber: 1,
              barlineType: 'repeat-start',
              rehearsalMark: 'Reff',
              timeSignature: { beats: 3, beatType: 4 },
              notes: [
                {
                  id: 'n1',
                  numeral: 1,
                  octave: 0,
                  accidental: 'natural',
                  duration: 2,
                  offset: 0,
                  midiPitch: 60,
                  isMelismaEnd: true,
                  dynamic: 'mf',
                  breathMark: true,
                },
              ],
            },
            {
              id: 'm2',
              measureNumber: 2,
              barlineType: 'repeat-end',
              notes: [
                {
                  id: 'n2',
                  numeral: 5,
                  octave: 0,
                  accidental: 'natural',
                  duration: 2,
                  offset: 0,
                  midiPitch: 67,
                  dynamic: 'invalid-dyn',
                },
              ],
            },
          ],
        },
      ],
    });

    expect(result).not.toBeNull();
    expect(result!.metadata.showChords).toBe(true);
    expect(result!.metadata.chordNotationStyle).toBe('roman');
    expect(result!.tracks[0].measures[0].barlineType).toBe('repeat-left');
    expect(result!.tracks[0].measures[0].rehearsalMark).toBe('Reff');
    expect(result!.tracks[0].measures[0].timeSignature).toEqual({ beats: 3, beatType: 4 });
    expect(result!.tracks[0].measures[0].notes[0].isMelismaEnd).toBe(true);
    expect(result!.tracks[0].measures[0].notes[0].dynamic).toBe('mf');
    expect(result!.tracks[0].measures[0].notes[0].breathMark).toBe(true);
    expect(result!.tracks[0].measures[1].barlineType).toBe('repeat-right');
    expect(result!.tracks[0].measures[1].notes[0].dynamic).toBeUndefined();
  });
});
