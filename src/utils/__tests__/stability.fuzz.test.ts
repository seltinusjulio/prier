import { describe, it, expect, afterEach } from 'vitest';
import fc from 'fast-check';
import { PITCH_CLASS_NAMES, midiToNotAngka, notAngkaToMidi } from '../musicTheory';
import { transposeScore } from '../transposition';
import { computeSmartScoreLayout } from '../smartLayoutEngine';
import { validateAndSanitizeScore } from '../scoreValidator';
import { audioEngine } from '../audioSynth';
import { analyzeSyllablePhonemes, getVowelFormants } from '../phonemeEngine';
import { exportToOpenUtauUstx, exportToDiffSingerDs, computeScoreVocalFingerprint } from '../vocalExporter';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';
import { AccidentalType, PitchClass, ScoreData, TypographyPreset, VocalLanguage } from '../../types/music';

const KEY_ARB = fc.constantFrom<PitchClass>(...PITCH_CLASS_NAMES);
const NUMERAL_ARB = fc.constantFrom<1 | 2 | 3 | 4 | 5 | 6 | 7>(1, 2, 3, 4, 5, 6, 7);
const ACCIDENTAL_ARB = fc.constantFrom<AccidentalType>('natural', 'sharp', 'flat');
const PRESET_ARB = fc.constantFrom<TypographyPreset>(
  'classic-serif',
  'modern-sans',
  'vintage-choral',
  'heritage-typewriter',
  'nusantara-folkloric'
);

describe('Property-based stability & fuzz tests (fast-check)', () => {
  afterEach(() => {
    audioEngine.stop();
  });

  it('preserves MIDI pitch across notAngkaToMidi -> midiToNotAngka -> notAngkaToMidi round-trips', () => {
    fc.assert(
      fc.property(NUMERAL_ARB, fc.integer({ min: -2, max: 2 }), ACCIDENTAL_ARB, KEY_ARB, (numeral, octave, accidental, keyRoot) => {
        const midi = notAngkaToMidi(numeral, octave, accidental, keyRoot);
        const converted = midiToNotAngka(midi, keyRoot);
        const roundTripped = notAngkaToMidi(converted.numeral, converted.octave, converted.accidental, keyRoot);
        expect(roundTripped).toBe(midi);
      }),
      { numRuns: 200 }
    );
  });

  it('restores identical MIDI pitches when transposing by +delta and then -delta within piano range', () => {
    fc.assert(
      fc.property(fc.integer({ min: -12, max: 12 }), fc.boolean(), (delta, updateKeySignature) => {
        const up = transposeScore(INDONESIA_RAYA_SCORE, {
          semitones: delta,
          scope: 'entire-score',
          updateKeySignature,
        });
        const back = transposeScore(up, {
          semitones: -delta,
          scope: 'entire-score',
          updateKeySignature,
        });

        INDONESIA_RAYA_SCORE.tracks.forEach((origTrack, tIdx) => {
          origTrack.measures.forEach((origM, mIdx) => {
            origM.notes.forEach((origN, nIdx) => {
              const restored = back.tracks[tIdx].measures[mIdx].notes[nIdx];
              expect(restored.midiPitch).toBe(origN.midiPitch);
            });
          });
        });
      }),
      { numRuns: 60 }
    );
  });

  it('produces strictly finite positive geometry in computeSmartScoreLayout across all presets and font sizes', () => {
    fc.assert(
      fc.property(
        PRESET_ARB,
        fc.integer({ min: 12, max: 24 }),
        fc.constantFrom<'automatic' | 'balanced' | 'spacious'>('automatic', 'balanced', 'spacious'),
        fc.boolean(),
        fc.integer({ min: 600, max: 1400 }),
        (preset, fontSize, smartLayoutMode, smartLayoutEnabled, contentWidth) => {
          const metadata = {
            ...INDONESIA_RAYA_SCORE.metadata,
            typographyPreset: preset,
            fontSize,
            aesthetics: {
              ...INDONESIA_RAYA_SCORE.metadata.aesthetics,
              smartLayoutEnabled,
              smartLayoutMode,
            },
          };

          const totalMeasures = INDONESIA_RAYA_SCORE.tracks[0].measures.length;
          const measuresPerSystem = 4;
          const numSystems = Math.ceil(totalMeasures / measuresPerSystem);

          const layout = computeSmartScoreLayout({
            numSystems,
            measuresPerSystem,
            totalMeasures,
            contentWidth,
            pageMarginX: 48,
            headerHeight: 160,
            chordLaneHeight: 28,
            trackHeight: 72,
            systemHeight: 330,
            systemGap: 48,
            beatsPerMeasure: metadata.timeSignature.beats,
            tracks: INDONESIA_RAYA_SCORE.tracks,
            chords: INDONESIA_RAYA_SCORE.chords || [],
            metadata,
          });

          expect(layout.systems.length).toBe(numSystems);
          for (const sys of layout.systems) {
            expect(Number.isFinite(sys.totalWidth)).toBe(true);
            expect(sys.totalWidth).toBeGreaterThan(0);
            for (const m of sys.measures) {
              expect(Number.isFinite(m.x)).toBe(true);
              expect(Number.isFinite(m.width)).toBe(true);
              expect(m.width).toBeGreaterThan(0);
              expect(m.rightX).toBe(m.x + m.width);
            }
          }
          for (const coord of layout.noteCoords.values()) {
            expect(Number.isFinite(coord.x)).toBe(true);
            expect(Number.isFinite(coord.y)).toBe(true);
          }
        }
      ),
      { numRuns: 80 }
    );
  });

  it('never throws in validateAndSanitizeScore on arbitrary fuzzed payloads and enforces invariants when valid', () => {
    fc.assert(
      fc.property(fc.anything(), (payload) => {
        const result = validateAndSanitizeScore(payload);
        if (result !== null) {
          expect(result.metadata.title.length).toBeGreaterThan(0);
          expect(result.metadata.bpm).toBeGreaterThanOrEqual(30);
          expect(result.metadata.bpm).toBeLessThanOrEqual(240);
          expect(result.metadata.timeSignature.beats).toBeGreaterThanOrEqual(1);
          expect(result.metadata.timeSignature.beats).toBeLessThanOrEqual(12);
          expect(result.tracks.length).toBeGreaterThan(0);
          for (const t of result.tracks) {
            expect(t.volume).toBeGreaterThanOrEqual(0);
            expect(t.volume).toBeLessThanOrEqual(1);
            expect(t.measures.length).toBeGreaterThan(0);
            for (const m of t.measures) {
              expect(m.notes.length).toBeGreaterThan(0);
              for (const n of m.notes) {
                expect(n.duration).toBeGreaterThanOrEqual(0.125);
                expect(n.duration).toBeLessThanOrEqual(8);
              }
            }
          }
        }
      }),
      { numRuns: 300 }
    );
  });

  it('never throws in audioEngine play/pause/stop across random BPMs, zero/high track volumes, mute/solo, and start beats', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 30, max: 240 }),
        fc.array(fc.double({ min: 0, max: 1, noNaN: true }), { minLength: 4, maxLength: 4 }),
        fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
        fc.array(fc.boolean(), { minLength: 4, maxLength: 4 }),
        fc.double({ min: 0, max: 16, noNaN: true }),
        fc.boolean(),
        (bpm, volumes, mutedFlags, soloFlags, startBeat, metronome) => {
          const score: ScoreData = {
            ...INDONESIA_RAYA_SCORE,
            metadata: { ...INDONESIA_RAYA_SCORE.metadata, bpm },
            tracks: INDONESIA_RAYA_SCORE.tracks.map((t, idx) => ({
              ...t,
              volume: idx === 0 ? (volumes[idx] < 0.2 ? 0 : volumes[idx]) : volumes[idx],
              muted: mutedFlags[idx],
              solo: soloFlags[idx],
            })),
          };

          audioEngine.setMetronome(metronome);
          audioEngine.playScore(score, startBeat);
          audioEngine.pause();
          expect(audioEngine.getIsPlaying()).toBe(false);
          audioEngine.stop();
          expect(audioEngine.getIsPlaying()).toBe(false);
        }
      ),
      { numRuns: 50 }
    );
  });

  it('never throws and keeps strictly finite formants/phonemes in phonemeEngine across arbitrary fuzzed syllables and languages', () => {
    const LANG_ARB = fc.constantFrom<VocalLanguage>('id', 'la', 'en');
    const PART_ARB = fc.constantFrom('soprano', 'alto', 'tenor', 'bass', 'custom');

    fc.assert(
      fc.property(
        fc.option(fc.string({ maxLength: 24 }), { nil: undefined }),
        LANG_ARB,
        PART_ARB,
        fc.double({ min: -2, max: 2, noNaN: true }),
        fc.double({ min: -2, max: 2, noNaN: true }),
        (syllable, lang, part, brightness, genderShift) => {
          const analysis = analyzeSyllablePhonemes(syllable, lang);
          expect(analysis.phonemes.length).toBeGreaterThan(0);

          const formants = getVowelFormants(analysis.vowel, part, brightness, genderShift);
          expect(Number.isFinite(formants.f1) && formants.f1 > 0).toBe(true);
          expect(Number.isFinite(formants.f2) && formants.f2 > 0).toBe(true);
          expect(Number.isFinite(formants.f3) && formants.f3 > 0).toBe(true);
        }
      ),
      { numRuns: 200 }
    );
  });

  it('keeps vocal-formant playback, OpenUTAU .ustx, DiffSinger .ds, and vocalConfig validation completely stable across random languages and BPMs', () => {
    const LANG_ARB = fc.constantFrom<VocalLanguage>('id', 'la', 'en');

    fc.assert(
      fc.property(
        LANG_ARB,
        fc.integer({ min: 40, max: 220 }),
        fc.double({ min: -1, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (language, bpm, brightness, vibratoDepth) => {
          const rawScore: ScoreData = {
            ...INDONESIA_RAYA_SCORE,
            metadata: {
              ...INDONESIA_RAYA_SCORE.metadata,
              bpm,
              vocalConfig: {
                language,
                trackSettings: {
                  soprano: { brightness, vibratoDepth, voicebankName: 'Choir_S' },
                },
              },
            },
          };

          const sanitized = validateAndSanitizeScore(rawScore);
          expect(sanitized).not.toBeNull();
          expect(sanitized!.metadata.vocalConfig?.language).toBe(language);

          const ustx = exportToOpenUtauUstx(sanitized!, language);
          expect(ustx).toContain('ustx_version: "0.6"');

          const ds = JSON.parse(exportToDiffSingerDs(sanitized!, language));
          expect(Array.isArray(ds)).toBe(true);

          const fp = computeScoreVocalFingerprint(sanitized!, language);
          expect(fp).toHaveLength(8);

          audioEngine.setPlaybackEngineMode('vocal-formant');
          audioEngine.setVocalLanguage(language);
          audioEngine.playScore(sanitized!, 0);
          audioEngine.stop();
          audioEngine.setPlaybackEngineMode('instrument');
        }
      ),
      { numRuns: 10 }
    );
  }, 15000);
});
