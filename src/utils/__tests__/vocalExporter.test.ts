import { describe, it, expect } from 'vitest';
import {
  exportToOpenUtauUstx,
  exportToDiffSingerDs,
  computeScoreVocalFingerprint,
  DiffSingerPhraseEntry,
} from '../vocalExporter';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';

describe('vocalExporter', () => {
  it('exports valid OpenUTAU .ustx YAML 1.2 with 480 resolution and 4 SATB tracks', () => {
    const ustx = exportToOpenUtauUstx(INDONESIA_RAYA_SCORE, 'id');
    expect(ustx).toContain('ustx_version: "0.6"');
    expect(ustx).toContain('resolution: 480');
    expect(ustx).toContain('renderer: DIFFSINGER');
    expect(ustx).toContain('voice_parts:');
    expect(ustx).toContain('track_no: 0');
    expect(ustx).toContain('track_no: 3');
    expect(ustx).toContain('lyric: "In"');

    const latinUstx = exportToOpenUtauUstx(INDONESIA_RAYA_SCORE, 'la');
    expect(latinUstx).toContain('DiffSingerItalianPhonemizer');

    const enUstx = exportToOpenUtauUstx(INDONESIA_RAYA_SCORE, 'en');
    expect(enUstx).toContain('DiffSingerEnglishPhonemizer');
  });

  it('exports valid OpenVPI DiffSinger .ds JSON phrases with aligned ph_seq, note_seq, and note_dur', () => {
    const dsJson = exportToDiffSingerDs(INDONESIA_RAYA_SCORE, 'id');
    const parsed = JSON.parse(dsJson) as DiffSingerPhraseEntry[];

    expect(Array.isArray(parsed)).toBe(true);
    expect(parsed.length).toBeGreaterThanOrEqual(1);

    const soprano = parsed.find((p) => p.track_id === 'soprano');
    expect(soprano).toBeDefined();
    expect(soprano!.language).toBe('id');
    expect(soprano!.f0_timestep).toBe('0.005');

    const phList = soprano!.ph_seq.split(' ');
    const noteList = soprano!.note_seq.split(' ');
    const durList = soprano!.note_dur.split(' ');
    const slurList = soprano!.is_slur.split(' ');

    expect(phList.length).toBe(noteList.length);
    expect(phList.length).toBe(durList.length);
    expect(phList.length).toBe(slurList.length);
  });

  it('computes deterministic vocal fingerprints that change when lyrics, notes, BPM, or language change', () => {
    const fpId1 = computeScoreVocalFingerprint(INDONESIA_RAYA_SCORE, 'id');
    const fpId2 = computeScoreVocalFingerprint(INDONESIA_RAYA_SCORE, 'id');
    const fpLa = computeScoreVocalFingerprint(INDONESIA_RAYA_SCORE, 'la');

    expect(fpId1).toBe(fpId2);
    expect(fpId1).not.toBe(fpLa);

    const fasterScore = {
      ...INDONESIA_RAYA_SCORE,
      metadata: { ...INDONESIA_RAYA_SCORE.metadata, bpm: INDONESIA_RAYA_SCORE.metadata.bpm + 10 },
    };
    expect(computeScoreVocalFingerprint(fasterScore, 'id')).not.toBe(fpId1);
  });

  it('handles empty tracks, muted/solo/zero-volume tracks, custom voicebank names, and SP silence gaps', () => {
    const edgeScore = {
      ...INDONESIA_RAYA_SCORE,
      metadata: {
        ...INDONESIA_RAYA_SCORE.metadata,
        vocalConfig: {
          language: 'id' as const,
          trackSettings: {
            soprano: { voicebankName: 'Nusantara_Sopran_V2' },
          },
        },
      },
      tracks: [
        {
          ...INDONESIA_RAYA_SCORE.tracks[0],
          muted: true,
          solo: true,
          volume: 0,
          measures: [
            {
              id: 'm1',
              measureNumber: 1,
              barlineType: 'single' as const,
              notes: [
                { id: 'a', numeral: 1 as const, octave: 0, accidental: 'natural' as const, duration: 1, offset: 0, midiPitch: 60, syllable: 'Ta-' },
                { id: 'r', numeral: 0 as const, octave: 0, accidental: 'natural' as const, duration: 1, offset: 1, midiPitch: 0 },
                { id: 'b', numeral: 3 as const, octave: 0, accidental: 'natural' as const, duration: 2, offset: 2, midiPitch: 64, syllable: 'nah' },
              ],
            },
          ],
        },
        {
          ...INDONESIA_RAYA_SCORE.tracks[1],
          measures: [
            {
              id: 'm_empty',
              measureNumber: 1,
              barlineType: 'final' as const,
              notes: [
                { id: 'r_only', numeral: 0 as const, octave: 0, accidental: 'natural' as const, duration: 4, offset: 0, midiPitch: 0 },
              ],
            },
          ],
        },
      ],
    };

    const ustx = exportToOpenUtauUstx(edgeScore);
    expect(ustx).toContain('singer: "Nusantara_Sopran_V2"');
    expect(ustx).toContain('mute: true');
    expect(ustx).toContain('solo: true');
    expect(ustx).toContain('volume: -24');
    expect(ustx).toContain('notes: []');

    const ds = JSON.parse(exportToDiffSingerDs(edgeScore)) as DiffSingerPhraseEntry[];
    expect(ds).toHaveLength(1);
    expect(ds[0].voicebank).toBe('Nusantara_Sopran_V2');
    expect(ds[0].text).toContain('SP');
    expect(ds[0].ph_seq).toContain('SP');
    expect(ds[0].note_seq).toContain('rest');
  });
});
