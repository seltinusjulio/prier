import { describe, it, expect } from 'vitest';
import {
  SAMPLE_SCORES,
  MALAM_KUDUS_SCORE,
  INDONESIA_RAYA_SCORE,
  BAGIMU_NEGERI_SCORE,
  IBU_KITA_KARTINI_SCORE,
  ODE_TO_JOY_SCORE,
} from '../sampleScores';
import { notAngkaToMidi } from '../musicTheory';
import {
  computePmlBeamGroups,
  getEffectiveMeasureTimeSignature,
  getMidScoreTimeSignatureChange,
} from '../pmlEngravingEngine';
import { validateAndSanitizeScore } from '../scoreValidator';
import { applyPrierFileImport, inspectPrierFile, serializePrierFile } from '../prierFileFormat';

describe('sampleScores musical integrity', () => {
  it('provides 5 famous SATB choral pieces with balanced measures and valid MIDI pitches', () => {
    const entries = Object.entries(SAMPLE_SCORES);
    expect(entries).toHaveLength(5);

    entries.forEach(([, score]) => {
      expect(score.tracks).toHaveLength(4);
      expect(score.tracks.map((t) => t.id)).toEqual(['soprano', 'alto', 'tenor', 'bass']);

      const expectedMeasures = score.tracks[0].measures.length;
      expect(expectedMeasures).toBeGreaterThanOrEqual(8);

      score.tracks.forEach((track) => {
        expect(track.measures).toHaveLength(expectedMeasures);
        track.measures.forEach((measure, mIdx) => {
          const effectiveTs = getEffectiveMeasureTimeSignature(score.tracks, mIdx, score.metadata);
          const soundingDuration = measure.notes
            .filter((n) => !n.isExtensionDot)
            .reduce((sum, n) => sum + n.duration, 0);
          expect(soundingDuration).toBeCloseTo(effectiveTs.beats, 5);

          measure.notes.forEach((note) => {
            if (note.numeral === 0) {
              expect(note.midiPitch).toBe(0);
            } else {
              expect(note.midiPitch).toBe(
                notAngkaToMidi(note.numeral, note.octave, note.accidental, score.metadata.keyRoot)
              );
            }
          });
        });
      });
    });
  });

  it('matches authentic opening melodies for all 5 famous songs', () => {
    // Malam Kudus (Stille Nacht, Gruber 1818): "Ma-lam ku-dus" -> 5 6 5 | 3
    expect(
      MALAM_KUDUS_SCORE.tracks[0].measures[0].notes
        .filter((n) => !n.isExtensionDot)
        .map((n) => n.numeral)
    ).toEqual([5, 6, 5]);
    expect(
      MALAM_KUDUS_SCORE.tracks[0].measures[1].notes
        .filter((n) => !n.isExtensionDot)
        .map((n) => n.numeral)
    ).toEqual([3]);

    // Indonesia Raya (Refrein): "In-do-ne-sia Ra-ya" -> 1 1 4 6 6 6
    expect(INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes.map((n) => n.numeral)).toEqual([
      1, 1, 4, 6, 6, 6,
    ]);

    // Bagimu Negeri: "Pa-da-mu ne-g'ri" -> 5 1 6 5 3
    expect(BAGIMU_NEGERI_SCORE.tracks[0].measures[0].notes.map((n) => n.numeral)).toEqual([
      5, 1, 6, 5, 3,
    ]);

    // Ibu Kita Kartini: "I-bu ki-ta Kar-ti-ni" -> 1 2 3 4 | 5 3 1
    expect(IBU_KITA_KARTINI_SCORE.tracks[0].measures[0].notes.map((n) => n.numeral)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(
      IBU_KITA_KARTINI_SCORE.tracks[0].measures[1].notes
        .filter((n) => !n.isExtensionDot)
        .map((n) => n.numeral)
    ).toEqual([5, 3, 1]);

    // Ode to Joy (Beethoven): 3 3 4 5 | 5 4 3 2
    expect(ODE_TO_JOY_SCORE.tracks[0].measures[0].notes.map((n) => n.numeral)).toEqual([
      3, 3, 4, 5,
    ]);
    expect(ODE_TO_JOY_SCORE.tracks[0].measures[1].notes.map((n) => n.numeral)).toEqual([
      5, 4, 3, 2,
    ]);
  });

  it('exercises all PML print engraving features cleanly in Malam Kudus and survives validation & .prier round-trip', () => {
    const soprano = MALAM_KUDUS_SCORE.tracks[0];

    // Repeat barlines, double barline, final barline, and rehearsal marks
    expect(soprano.measures[0].barlineType).toBe('repeat-left');
    expect(soprano.measures[0].rehearsalMark).toBe('Bait');
    expect(soprano.measures[3].barlineType).toBe('repeat-right');
    expect(soprano.measures[4].rehearsalMark).toBe('Refren');
    expect(soprano.measures[9].barlineType).toBe('double');
    expect(soprano.measures[10].rehearsalMark).toBe('Koda');
    expect(soprano.measures[11].barlineType).toBe('final');

    // Mid-score time signature change 3/4 -> 4/4 at measure 11 (index 10)
    expect(getMidScoreTimeSignatureChange(MALAM_KUDUS_SCORE.tracks, 10, MALAM_KUDUS_SCORE.metadata)).toEqual({
      beats: 4,
      beatType: 4,
    });
    expect(getMidScoreTimeSignatureChange(MALAM_KUDUS_SCORE.tracks, 11, MALAM_KUDUS_SCORE.metadata)).toBeNull();

    // Multi-level partial secondary beam (M7), dotted-8th + 16th stub (M8), isolated single 1/8 beam (M10)
    const m7Groups = computePmlBeamGroups(soprano.measures[6].notes);
    expect(m7Groups.some((g) => g.maxBeamLevel === 2 && g.maxUpperOctave === 1)).toBe(true);
    const m8Groups = computePmlBeamGroups(soprano.measures[7].notes);
    expect(m8Groups.some((g) => g.segments.some((s) => s.level === 2 && s.stub === 'left'))).toBe(true);
    const m10Groups = computePmlBeamGroups(soprano.measures[9].notes);
    expect(m10Groups.some((g) => g.segments.some((s) => s.level === 1 && s.stub === 'single'))).toBe(true);

    // Dynamics, breath marks, melisma end, and cross-system slur (M8 -> M9)
    expect(soprano.measures[0].notes[0].dynamic).toBe('p');
    expect(soprano.measures[1].notes[2].breathMark).toBe(true);
    expect(soprano.measures[6].notes[3].isMelismaEnd).toBe(true);
    expect(
      MALAM_KUDUS_SCORE.slurTies?.some(
        (s) => s.startMeasureIndex === 7 && s.endMeasureIndex === 8
      )
    ).toBe(true);

    // Passes score validator and .prier v1 serialization round-trip without warnings
    const sanitized = validateAndSanitizeScore(MALAM_KUDUS_SCORE);
    expect(sanitized).not.toBeNull();
    const serialized = serializePrierFile(MALAM_KUDUS_SCORE);
    const inspection = inspectPrierFile('malam_kudus.prier', serialized);
    expect(inspection.status).toBe('current');
    expect(inspection.checksumStatus).toBe('valid');
    const imported = applyPrierFileImport(inspection);
    expect(imported).not.toBeNull();
    if (imported) {
      expect(imported.score.tracks[0].measures[10].rehearsalMark).toBe('Koda');
      expect(imported.score.tracks[0].measures[10].timeSignature).toEqual({
        beats: 4,
        beatType: 4,
      });
      expect(imported.score.tracks[0].measures[0].notes[0].dynamic).toBe('p');
      expect(imported.score.tracks[0].measures[1].notes[2].breathMark).toBe(true);
    }
  });
});
