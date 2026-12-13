import { describe, it, expect } from 'vitest';
import {
  parseChordSymbol,
  getRomanNumeral,
  generateVoicingSuggestions,
  degreesToChords,
  PROGRESSION_PRESETS,
} from '../chordEngine';

describe('chordEngine', () => {
  describe('parseChordSymbol', () => {
    it('returns null for empty string or invalid root', () => {
      expect(parseChordSymbol('')).toBeNull();
      expect(parseChordSymbol('   ')).toBeNull();
      expect(parseChordSymbol('H7')).toBeNull();
    });

    it('parses major, minor, dominant7, sharp/flat, and slash chords', () => {
      const cMaj = parseChordSymbol('C', 'C');
      expect(cMaj).toMatchObject({ root: 'C', quality: 'maj', midiNotes: [60, 64, 67], romanNumeral: 'I' });

      const am = parseChordSymbol('Am', 'C');
      expect(am).toMatchObject({ root: 'A', quality: 'm', midiNotes: [69, 72, 76], romanNumeral: 'vi' });

      const fSharpMin7 = parseChordSymbol('F#m7', 'A');
      expect(fSharpMin7?.root).toBe('F#');
      expect(fSharpMin7?.romanNumeral).toBe('vi7');

      const slash = parseChordSymbol('C/E', 'C');
      expect(slash?.bass).toBe('E');
      expect(slash?.midiNotes[0]).toBe(52); // E3 bass added at front

      const unknownQualityMinor = parseChordSymbol('Dm9add11', 'C');
      expect(unknownQualityMinor?.midiNotes).toEqual([62, 65, 69]);

      const unknownQualityMajor = parseChordSymbol('Gadd9', 'C');
      expect(unknownQualityMajor?.midiNotes).toEqual([67, 71, 74]);
    });
  });

  describe('getRomanNumeral', () => {
    it('calculates chromatic and diatonic degrees with dim and 7th markers', () => {
      expect(getRomanNumeral('G', '7', 'C')).toBe('V7');
      expect(getRomanNumeral('B', 'dim7', 'C')).toBe('VII°7');
      expect(getRomanNumeral('Db', '', 'C')).toBe('bII');
      expect(getRomanNumeral('F#', 'm', 'C')).toBe('#iv');
    });
  });

  describe('generateVoicingSuggestions', () => {
    it('returns empty array for invalid chord symbol', () => {
      expect(generateVoicingSuggestions('Xyz', 'C')).toEqual([]);
    });

    it('generates 4 SATB voicings for major, minor, and 7th chords', () => {
      const voicingsG7 = generateVoicingSuggestions('G7', 'C');
      expect(voicingsG7).toHaveLength(4);
      expect(voicingsG7[0].midiNotes).toHaveLength(4);
      expect(voicingsG7[1].midiNotes[3]).toBe(55 + 24 + 10); // 7th in soprano for 1st inv

      const voicingsCmaj7 = generateVoicingSuggestions('Cmaj7', 'C');
      expect(voicingsCmaj7[1].midiNotes[3]).toBe(48 + 24 + 11);

      const voicingsAm = generateVoicingSuggestions('Am', 'C');
      expect(voicingsAm[0].midiNotes[3]).toBe(48 + 9 + 24 + 3);
    });
  });

  describe('degreesToChords', () => {
    it('maps Roman numerals to concrete chords in C and G', () => {
      expect(degreesToChords(['I', 'IV', 'V7', 'vi', 'ii', 'iii', 'iv', 'vii°', 'bVII'], 'C')).toEqual([
        'C', 'F', 'G7', 'Am', 'Dm', 'Em', 'Fm', 'Bdim', 'A#',
      ]);
      expect(degreesToChords(['I', 'V', 'vi', 'IV', 'unknownDeg'], 'G')).toEqual([
        'G', 'D', 'Em', 'C', 'G',
      ]);
      expect(PROGRESSION_PRESETS.length).toBeGreaterThanOrEqual(5);
    });
  });
});
