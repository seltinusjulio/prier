import { describe, it, expect } from 'vitest';
import {
  syllabifyIndonesianWord,
  parseLyricsToSyllableTokens,
  alignLyricsToNotes,
} from '../lyricEngine';
import { NoteItem } from '../../types/music';

describe('lyricEngine', () => {
  describe('syllabifyIndonesianWord', () => {
    it('handles short words directly', () => {
      expect(syllabifyIndonesianWord('di')).toEqual(['di']);
      expect(syllabifyIndonesianWord('ku')).toEqual(['ku']);
    });

    it('uses dictionary override while preserving capitalization and trailing punctuation', () => {
      expect(syllabifyIndonesianWord('Indonesia')).toEqual(['In', 'do', 'ne', 'sia']);
      expect(syllabifyIndonesianWord('tanah')).toEqual(['ta', 'nah']);
      expect(syllabifyIndonesianWord('Merdeka!')).toEqual(['Mer', 'de', 'ka!']);
    });

    it('syllabifies non-dictionary words algorithmically (V-CV, VC-CV, diphthongs, digraphs, vowel clusters)', () => {
      expect(syllabifyIndonesianWord('pantai')).toEqual(['pan', 'tai']);
      expect(syllabifyIndonesianWord('nyanyi')).toEqual(['nya', 'nyi']);
      expect(syllabifyIndonesianWord('ambil')).toEqual(['am', 'bil']);
      expect(syllabifyIndonesianWord('saat')).toEqual(['sa', 'at']);
      expect(syllabifyIndonesianWord('bapak')).toEqual(['ba', 'pak']);
      expect(syllabifyIndonesianWord('syukur')).toEqual(['syu', 'kur']);
      expect(syllabifyIndonesianWord('bangun')).toEqual(['ba', 'ngun']);
      expect(syllabifyIndonesianWord('pulau')).toEqual(['pu', 'lau']);
      expect(syllabifyIndonesianWord('indah')).toEqual(['in', 'dah']);
      expect(syllabifyIndonesianWord('satria')).toEqual(['sat', 'ri', 'a']);
    });
  });

  describe('parseLyricsToSyllableTokens', () => {
    it('adds hyphens between multi-syllable word parts', () => {
      expect(parseLyricsToSyllableTokens('Indonesia tanah airku')).toEqual([
        'In-', 'do-', 'ne-', 'sia', 'ta-', 'nah', 'air-', 'ku',
      ]);
      expect(parseLyricsToSyllableTokens('ku dan dia')).toEqual(['ku', 'dan', 'di-', 'a']);
    });
  });

  describe('alignLyricsToNotes', () => {
    const mkNote = (id: string, numeral: 0 | 1 | 2 | 3, isExtensionDot = false): NoteItem => ({
      id,
      numeral,
      octave: 0,
      accidental: 'natural',
      duration: 1,
      offset: 0,
      midiPitch: numeral === 0 ? 0 : 60,
      isExtensionDot,
      syllable: 'old',
    });

    it('skips rests and extension dots and clears leftover syllables', () => {
      const notes = [
        mkNote('n1', 1),
        mkNote('n2', 1, true),
        mkNote('n3', 0),
        mkNote('n4', 2),
        mkNote('n5', 3),
      ];
      const aligned = alignLyricsToNotes('tanah', notes);
      expect(aligned[0].syllable).toBe('ta-');
      expect(aligned[1].syllable).toBeUndefined();
      expect(aligned[2].syllable).toBeUndefined();
      expect(aligned[3].syllable).toBe('nah');
      expect(aligned[4].syllable).toBeUndefined();
    });
  });
});
