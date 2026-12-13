import { describe, it, expect } from 'vitest';
import {
  analyzeSyllablePhonemes,
  getVowelFormants,
  extractTrackPhonemeTimeline,
  getVocalLanguageLabel,
} from '../phonemeEngine';
import { VoiceTrack } from '../../types/music';

describe('phonemeEngine', () => {
  it('analyzes Indonesian syllables with pure vowels, diphthongs, digraphs, and schwa prefixes', () => {
    const bang = analyzeSyllablePhonemes('bang-', 'id');
    expect(bang.vowel).toBe('a');
    expect(bang.onsetConsonant).toBe('plosive');
    expect(bang.codaConsonant).toBe('nasal');
    expect(bang.phonemes).toEqual(['b', 'a', 'ng']);
    expect(bang.isMelisma).toBe(false);

    const nyi = analyzeSyllablePhonemes('nyi', 'id');
    expect(nyi.vowel).toBe('i');
    expect(nyi.phonemes).toEqual(['ny', 'i']);

    const syah = analyzeSyllablePhonemes('syah', 'id');
    expect(syah.onsetConsonant).toBe('fricative');
    expect(syah.phonemes).toContain('sh');

    const khai = analyzeSyllablePhonemes('khai', 'id');
    expect(khai.vowel).toBe('a');
    expect(khai.secondaryVowel).toBe('i');
    expect(khai.phonemes).toEqual(['x', 'a', 'i']);

    const ke = analyzeSyllablePhonemes('ke-', 'id');
    expect(ke.vowel).toBe('schwa');
    expect(ke.phonemes).toEqual(['k', 'ax']);

    const kau = analyzeSyllablePhonemes('kau', 'id');
    expect(kau.vowel).toBe('a');
    expect(kau.secondaryVowel).toBe('u');
  });

  it('analyzes Ecclesiastical Latin syllables accurately', () => {
    const cae = analyzeSyllablePhonemes('cae-', 'la');
    expect(cae.vowel).toBe('e');
    expect(cae.phonemes).toEqual(['ch', 'e']);

    const agnus = analyzeSyllablePhonemes('gnus', 'la');
    expect(agnus.vowel).toBe('u');
    expect(agnus.phonemes).toContain('ny');

    const gratia = analyzeSyllablePhonemes('ti', 'la');
    expect(gratia.vowel).toBe('i');

    const christe = analyzeSyllablePhonemes('chri', 'la');
    expect(christe.phonemes[0]).toBe('k');

    const phos = analyzeSyllablePhonemes('phos', 'la');
    expect(phos.phonemes[0]).toBe('f');

    const jesu = analyzeSyllablePhonemes('je', 'la');
    expect(jesu.phonemes[0]).toBe('y');
  });

  it('analyzes English choral dictionary entries and G2P fallback rules', () => {
    const grace = analyzeSyllablePhonemes('Grace,', 'en');
    expect(grace.vowel).toBe('e');
    expect(grace.secondaryVowel).toBe('i');
    expect(grace.phonemes).toEqual(['g', 'r', 'ey', 's']);

    const shine = analyzeSyllablePhonemes('shine', 'en');
    expect(shine.vowel).toBe('a');
    expect(shine.secondaryVowel).toBe('i');

    const bloom = analyzeSyllablePhonemes('bloom', 'en');
    expect(bloom.vowel).toBe('u');
    expect(bloom.phonemes).toContain('uw');

    const wheat = analyzeSyllablePhonemes('wheat', 'en');
    expect(wheat.vowel).toBe('i');
    expect(wheat.phonemes[0]).toBe('w');

    const dawn = analyzeSyllablePhonemes('dawn', 'en');
    expect(dawn.vowel).toBe('o');

    const shout = analyzeSyllablePhonemes('shout', 'en');
    expect(shout.vowel).toBe('a');
    expect(shout.secondaryVowel).toBe('u');
  });

  it('treats empty, hyphen, or punctuation-only syllables as melisma continuations', () => {
    const mel1 = analyzeSyllablePhonemes(undefined, 'id', 'o');
    expect(mel1.isMelisma).toBe(true);
    expect(mel1.vowel).toBe('o');

    const mel2 = analyzeSyllablePhonemes('---', 'la', 'i');
    expect(mel2.isMelisma).toBe(true);
    expect(mel2.vowel).toBe('i');

    const mel3 = analyzeSyllablePhonemes('...', 'en', 'u');
    expect(mel3.isMelisma).toBe(true);
    expect(mel3.vowel).toBe('u');
  });

  it('scales vowel formants across SATB vocal tracts with brightness and gender shift', () => {
    const sopA = getVowelFormants('a', 'soprano');
    const bassA = getVowelFormants('a', 'bass');
    expect(sopA.f1).toBeGreaterThan(bassA.f1);
    expect(sopA.f2).toBeGreaterThan(bassA.f2);

    const bright = getVowelFormants('i', 'alto', 0.8, 0.2);
    const dark = getVowelFormants('i', 'alto', -0.8, -0.2);
    expect(bright.f2).toBeGreaterThan(dark.f2);
  });

  it('extracts track phoneme timeline merging extension dots and continuing vowels across melismas', () => {
    const track: VoiceTrack = {
      id: 'soprano',
      name: 'Sopran',
      shortName: 'S',
      clef: 'treble',
      color: '#1E4E79',
      volume: 0.9,
      muted: false,
      solo: false,
      measures: [
        {
          id: 'm1',
          measureNumber: 1,
          barlineType: 'single',
          notes: [
            { id: 'n1', numeral: 1, octave: 0, accidental: 'natural', duration: 1, offset: 0, midiPitch: 60, syllable: 'In-' },
            { id: 'n2', numeral: 1, octave: 0, accidental: 'natural', duration: 1, offset: 1, midiPitch: 60, isExtensionDot: true },
            { id: 'n3', numeral: 2, octave: 0, accidental: 'natural', duration: 1, offset: 2, midiPitch: 62 },
            { id: 'n4', numeral: 0, octave: 0, accidental: 'natural', duration: 1, offset: 3, midiPitch: 0 },
          ],
        },
      ],
    };

    const events = extractTrackPhonemeTimeline(track, 4, 'id');
    expect(events).toHaveLength(2);
    // Extension dot merged into n1 -> 1 + 1 = 2 beats
    expect(events[0].durationBeats).toBe(2);
    expect(events[0].analysis.vowel).toBe('i');
    // Unlabelled note n3 continues vowel 'i' as melisma
    expect(events[1].analysis.isMelisma).toBe(true);
    expect(events[1].analysis.vowel).toBe('i');
  });

  it('returns localized labels for supported vocal languages', () => {
    expect(getVocalLanguageLabel('id')).toBe('Indonesia');
    expect(getVocalLanguageLabel('la')).toBe('Latin Gerejawi');
    expect(getVocalLanguageLabel('en')).toBe('Inggris');
  });

  it('covers remaining diphthong, digraph, silent-e, and pure-consonant phonetic branches', () => {
    // Indonesian diphthongs & c -> ch
    expect(analyzeSyllablePhonemes('koi', 'id').secondaryVowel).toBe('i');
    expect(analyzeSyllablePhonemes('mei', 'id').secondaryVowel).toBe('i');
    expect(analyzeSyllablePhonemes('sia', 'id').secondaryVowel).toBe('a');
    expect(analyzeSyllablePhonemes('dua', 'id').secondaryVowel).toBe('a');
    expect(analyzeSyllablePhonemes('ci', 'id').phonemes).toEqual(['ch', 'i']);
    expect(analyzeSyllablePhonemes('la', 'id').onsetConsonant).toBe('liquid');

    // Latin sc -> sh and ti+V -> tsi
    expect(analyzeSyllablePhonemes('sci', 'la').phonemes).toContain('sh');
    expect(analyzeSyllablePhonemes('tia', 'la').phonemes).toContain('t');

    // English G2P digraphs, single vowels, silent trailing e, y-vowel, pure consonant
    expect(analyzeSyllablePhonemes('phew', 'en').vowel).toBe('u');
    expect(analyzeSyllablePhonemes('play', 'en').secondaryVowel).toBe('i');
    expect(analyzeSyllablePhonemes('joy', 'en').secondaryVowel).toBe('i');
    expect(analyzeSyllablePhonemes('boat', 'en').vowel).toBe('o');
    expect(analyzeSyllablePhonemes('make', 'en').vowel).toBe('a');
    expect(analyzeSyllablePhonemes('be', 'en').vowel).toBe('i');
    expect(analyzeSyllablePhonemes('set', 'en').vowel).toBe('e');
    expect(analyzeSyllablePhonemes('bit', 'en').vowel).toBe('i');
    expect(analyzeSyllablePhonemes('hot', 'en').vowel).toBe('o');
    expect(analyzeSyllablePhonemes('sun', 'en').vowel).toBe('u');
    expect(analyzeSyllablePhonemes('thy', 'en').vowel).toBe('i');
    expect(analyzeSyllablePhonemes('hm', 'id', 'u').vowel).toBe('u');
    expect(analyzeSyllablePhonemes('chap', 'en').phonemes[0]).toBe('ch');
  });
});
