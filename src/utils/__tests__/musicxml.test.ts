import { describe, it, expect, vi } from 'vitest';
import { exportToMusicXML, importFromMusicXML } from '../musicxml';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';
import { ScoreData } from '../../types/music';

describe('musicxml', () => {
  it('exports score to valid MusicXML 3.1 including chords, ties, slurs, rests, lyrics, and escaped XML', () => {
    const score: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      metadata: {
        ...INDONESIA_RAYA_SCORE.metadata,
        title: 'Hymne & Doa <Nusantara>',
        composer: 'A. & B.',
      },
      chords: [
        { id: 'ch1', measureIndex: 0, beatOffset: 0, symbol: 'G' },
        { id: 'ch2', measureIndex: 0, beatOffset: 2, symbol: 'C#m7' },
        { id: 'ch3', measureIndex: 0, beatOffset: 3, symbol: 'Bb' },
      ],
      slurTies: [
        {
          id: 'sl1',
          type: 'slur',
          trackId: 'soprano',
          startMeasureIndex: 0,
          startNoteId: INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[0].id,
          endMeasureIndex: 0,
          endNoteId: INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[1].id,
          direction: 'above',
          curvature: 16,
          thickness: 1.8,
          startXOffset: 0,
          startYOffset: 0,
          endXOffset: 0,
          endYOffset: 0,
          controlPointOffset: 0,
        },
        {
          id: 'ti1',
          type: 'tie',
          trackId: 'soprano',
          startMeasureIndex: 0,
          startNoteId: INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[2].id,
          endMeasureIndex: 0,
          endNoteId: INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[3].id,
          direction: 'above',
          curvature: 16,
          thickness: 1.8,
          startXOffset: 0,
          startYOffset: 0,
          endXOffset: 0,
          endYOffset: 0,
          controlPointOffset: 0,
        },
      ],
    };

    const xml = exportToMusicXML(score);
    expect(xml).toContain('<work-title>Hymne &amp; Doa &lt;Nusantara&gt;</work-title>');
    expect(xml).toContain('<creator type="composer">A. &amp; B.</creator>');
    expect(xml).toContain('<harmony>');
    expect(xml).toContain('<root-alter>1</root-alter>');
    expect(xml).toContain('<root-alter>-1</root-alter>');
    expect(xml).toContain('<slur type="start" number="1"/>');
    expect(xml).toContain('<tied type="start"/>');
    expect(xml).toContain('<sign>F</sign>');
    expect(xml).toContain('<sign>G</sign>');
  });

  it('round-trips exported MusicXML back into ScoreData cleanly', () => {
    const xml = exportToMusicXML(INDONESIA_RAYA_SCORE);
    const imported = importFromMusicXML(xml);

    expect(imported).not.toBeNull();
    expect(imported?.metadata.title).toBe(INDONESIA_RAYA_SCORE.metadata.title);
    expect(imported?.metadata.keyRoot).toBe('G');
    expect(imported?.metadata.timeSignature.beats).toBe(4);
    expect(imported?.tracks).toHaveLength(4);
    expect(imported?.tracks[0].measures.length).toBe(INDONESIA_RAYA_SCORE.tracks[0].measures.length);
  });

  it('parses movement-title fallback, empty measure fallback, and handles invalid XML gracefully', () => {
    const minimalXml = `<?xml version="1.0"?>
      <score-partwise version="3.1">
        <movement-title>Lagu Daerah</movement-title>
        <part-list><score-part id="P1"><part-name>Melodi</part-name></score-part></part-list>
        <part id="P1"></part>
      </score-partwise>`;
    const parsed = importFromMusicXML(minimalXml);
    expect(parsed?.metadata.title).toBe('Lagu Daerah');
    expect(parsed?.tracks[0].measures).toHaveLength(1);
    expect(parsed?.tracks[0].measures[0].notes[0].numeral).toBe(0);

    // Edge XML: minor7 harmony, Bb key, syllabic middle, 32nd note
    const richXml = `<?xml version="1.0"?>
      <score-partwise version="3.1">
        <work><work-title>Harmoni</work-title></work>
        <part-list><score-part id="P1"><part-name>S</part-name></score-part></part-list>
        <part id="P1">
          <measure number="1">
            <attributes>
              <divisions>4</divisions>
              <key><fifths>-2</fifths></key>
              <time><beats>3</beats><beat-type>4</beat-type></time>
            </attributes>
            <harmony>
              <root><root-step>G</root-step><root-alter>1</root-alter></root>
              <kind>minor-7th</kind>
              <offset>0</offset>
            </harmony>
            <harmony>
              <root><root-step>E</root-step><root-alter>-1</root-alter></root>
              <kind>major</kind>
              <offset>4</offset>
            </harmony>
            <note>
              <pitch><step>B</step><alter>-1</alter><octave>4</octave></pitch>
              <duration>1</duration>
              <lyric><syllabic>middle</syllabic><text>nu</text></lyric>
            </note>
          </measure>
        </part>
      </score-partwise>`;
    const richParsed = importFromMusicXML(richXml);
    expect(richParsed?.metadata.keyRoot).toBe('Bb');
    expect(richParsed?.chords?.map(c => c.symbol)).toEqual(['G#m7', 'Eb']);
    expect(richParsed?.tracks[0].measures[0].notes[0].syllable).toBe('nu-');

    // 32nd note export
    const shortScore: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [
        {
          ...INDONESIA_RAYA_SCORE.tracks[0],
          measures: [
            {
              id: 'm32',
              measureNumber: 1,
              barlineType: 'single',
              notes: [
                { id: 'n32', numeral: 1, octave: 0, accidental: 'natural', duration: 0.125, offset: 0, midiPitch: 60 },
                { id: 'n16', numeral: 2, octave: 0, accidental: 'natural', duration: 0.25, offset: 0.125, midiPitch: 62 },
              ],
            },
          ],
        },
      ],
    };
    const xml32 = exportToMusicXML(shortScore);
    expect(xml32).toContain('<type>32nd</type>');
    expect(xml32).toContain('<type>16th</type>');

    // Invalid (no parts)
    expect(importFromMusicXML('<invalid></invalid>')).toBeNull();

    // Exception path
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const originalDOMParser = globalThis.DOMParser;
    globalThis.DOMParser = class {
      parseFromString() {
        throw new Error('Parse error');
      }
    } as any;
    expect(importFromMusicXML('<bad/>')).toBeNull();
    globalThis.DOMParser = originalDOMParser;
    spy.mockRestore();
  });
});
