import { describe, it, expect } from 'vitest';
import {
  getEnsembleHeaderSummary,
  getNextTrackId,
  deriveTrackShortName,
  createNewVoiceTrack,
} from '../trackManagerUtils';
import { createScoreFromTemplate } from '../projectHistoryStorage';

describe('trackManagerUtils', () => {
  it('computes dynamic ensemble titles and track counts for Solo, Duet, SSA, SATB, and custom ensembles', () => {
    const solo = createScoreFromTemplate({
      title: 'Solo',
      template: 'solo',
      keyRoot: 'C',
      keyMode: 'major',
      timeSignature: { beats: 4, beatType: 4 },
      bpm: 90,
      measureCount: 4,
    });
    expect(getEnsembleHeaderSummary(solo.tracks)).toEqual({
      title: 'Vokal Solo',
      subtitle: '1 Jalur Suara',
    });

    const duet = createScoreFromTemplate({
      title: 'Duet',
      template: 'duet-sa',
      keyRoot: 'C',
      keyMode: 'major',
      timeSignature: { beats: 4, beatType: 4 },
      bpm: 90,
      measureCount: 4,
    });
    expect(getEnsembleHeaderSummary(duet.tracks)).toEqual({
      title: 'Duet Vokal (SA)',
      subtitle: '2 Jalur Suara',
    });

    const ssa = createScoreFromTemplate({
      title: 'SSA',
      template: 'ssa',
      keyRoot: 'C',
      keyMode: 'major',
      timeSignature: { beats: 4, beatType: 4 },
      bpm: 90,
      measureCount: 4,
    });
    expect(getEnsembleHeaderSummary(ssa.tracks)).toEqual({
      title: 'Koor Wanita / Anak (SSA)',
      subtitle: '3 Jalur Suara',
    });

    const satb = createScoreFromTemplate({
      title: 'SATB',
      template: 'satb',
      keyRoot: 'C',
      keyMode: 'major',
      timeSignature: { beats: 4, beatType: 4 },
      bpm: 90,
      measureCount: 4,
    });
    expect(getEnsembleHeaderSummary(satb.tracks)).toEqual({
      title: 'Paduan Suara (SATB)',
      subtitle: '4 Jalur Suara',
    });

    const extra = createNewVoiceTrack(satb, { idPrefix: 'baritone', name: 'Bariton', shortName: 'Br', clef: 'bass' });
    expect(getEnsembleHeaderSummary([...satb.tracks, extra])).toEqual({
      title: 'Ansambel Koor',
      subtitle: '5 Jalur Suara',
    });

    expect(getEnsembleHeaderSummary([])).toEqual({
      title: 'Jalur Suara',
      subtitle: '0 Jalur Suara',
    });
  });

  it('cycles active track across arbitrary track IDs including SSA and custom voices', () => {
    const ssa = createScoreFromTemplate({
      title: 'SSA',
      template: 'ssa',
      keyRoot: 'C',
      keyMode: 'major',
      timeSignature: { beats: 4, beatType: 4 },
      bpm: 90,
      measureCount: 2,
    });

    expect(getNextTrackId(ssa.tracks, 'soprano1')).toBe('soprano2');
    expect(getNextTrackId(ssa.tracks, 'soprano2')).toBe('alto');
    expect(getNextTrackId(ssa.tracks, 'alto')).toBe('soprano1');
    expect(getNextTrackId(ssa.tracks, 'nonexistent')).toBe('soprano1');
    expect(getNextTrackId([], 'soprano')).toBe('soprano');
  });

  it('derives clean short monograms from track names', () => {
    expect(deriveTrackShortName('Sopran')).toBe('S');
    expect(deriveTrackShortName('Sopran 2')).toBe('S2');
    expect(deriveTrackShortName('Mezzo-Sopran')).toBe('Ms');
    expect(deriveTrackShortName('Bariton')).toBe('Br');
    expect(deriveTrackShortName('Vokal Utama')).toBe('VU');
    expect(deriveTrackShortName('   ', 'X')).toBe('X');
  });

  it('creates synchronized new tracks matching existing measures, barlines, rehearsal marks, and unique names/IDs', () => {
    const baseScore = createScoreFromTemplate({
      title: 'Uji',
      template: 'duet-sa',
      keyRoot: 'G',
      keyMode: 'major',
      timeSignature: { beats: 3, beatType: 4 },
      bpm: 84,
      measureCount: 4,
    });
    baseScore.tracks[0].measures[1].rehearsalMark = 'Reff';
    baseScore.tracks[0].measures[2].timeSignature = { beats: 4, beatType: 4 };

    const addedBass = createNewVoiceTrack(baseScore, {
      idPrefix: 'bass',
      name: 'Bas',
      shortName: 'B',
      clef: 'bass',
    });

    expect(addedBass.id).toBe('bass');
    expect(addedBass.name).toBe('Bas');
    expect(addedBass.shortName).toBe('B');
    expect(addedBass.clef).toBe('bass');
    expect(addedBass.measures).toHaveLength(4);
    expect(addedBass.measures[1].rehearsalMark).toBe('Reff');
    expect(addedBass.measures[2].timeSignature).toEqual({ beats: 4, beatType: 4 });
    expect(addedBass.measures[2].notes).toHaveLength(4);
    expect(addedBass.measures[3].barlineType).toBe('final');

    // Adding a duplicate Sopran auto-numbers cleanly
    const addedSoprano2 = createNewVoiceTrack(baseScore, {
      idPrefix: 'soprano',
      name: 'Sopran',
      shortName: 'S',
      clef: 'treble',
    });
    expect(addedSoprano2.id).toBe('soprano_2');
    expect(addedSoprano2.name).toBe('Sopran 2');
    expect(addedSoprano2.shortName).toBe('S2');
  });
});
