import { ScoreData, VoiceTrack, Measure, NoteItem, PitchClass, ChordItem } from '../types/music';
import { midiToNotAngka, notAngkaToMidi } from './musicTheory';

/**
 * Generate standard MusicXML 3.1 partwise representation for interoperability with MuseScore, Sibelius, Finale
 */
export function exportToMusicXML(score: ScoreData): string {
  const divisions = 4; // quarter note = 4 divisions
  const { metadata, tracks } = score;

  const stepOctaveFromMidi = (midi: number) => {
    if (midi <= 0) return { step: 'C', octave: 4, alter: 0 };
    const steps = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const stepName = steps[midi % 12];
    const octave = Math.floor(midi / 12) - 1;
    let step = stepName[0];
    let alter = 0;
    if (stepName.includes('#')) {
      alter = 1;
    }
    return { step, octave, alter };
  };

  const durationType = (dur: number): string => {
    if (dur >= 4) return 'whole';
    if (dur >= 2) return 'half';
    if (dur >= 1) return 'quarter';
    if (dur >= 0.5) return 'eighth';
    if (dur >= 0.25) return '16th';
    return '32nd';
  };

  let xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work>
    <work-title>${escapeXml(metadata.title || 'Tanpa Judul')}</work-title>
  </work>
  <identification>
    <creator type="composer">${escapeXml(metadata.composer || '')}</creator>
    <creator type="arranger">${escapeXml(metadata.arranger || '')}</creator>
    <creator type="lyricist">${escapeXml(metadata.lyricist || '')}</creator>
    <encoding>
      <software>Prier Indonesian Not Angka Suite</software>
      <encoding-date>${new Date().toISOString().slice(0, 10)}</encoding-date>
    </encoding>
  </identification>
  <part-list>
`;

  tracks.forEach((track, i) => {
    xml += `    <score-part id="P${i + 1}">
      <part-name>${escapeXml(track.name)}</part-name>
      <part-abbreviation>${escapeXml(track.shortName)}</part-abbreviation>
    </score-part>
`;
  });

  xml += `  </part-list>
`;

  // Render each part
  tracks.forEach((track, tIdx) => {
    xml += `  <part id="P${tIdx + 1}">\n`;

    track.measures.forEach((measure, mIdx) => {
      xml += `    <measure number="${measure.measureNumber}">\n`;

      // First measure includes attributes
      if (mIdx === 0) {
        const fifths = keyFifthsMap[metadata.keyRoot] || 0;
        const clefSign = track.clef === 'bass' ? 'F' : 'G';
        const clefLine = track.clef === 'bass' ? 4 : 2;

        xml += `      <attributes>
        <divisions>${divisions}</divisions>
        <key>
          <fifths>${fifths}</fifths>
          <mode>${metadata.keyMode || 'major'}</mode>
        </key>
        <time>
          <beats>${metadata.timeSignature.beats}</beats>
          <beat-type>${metadata.timeSignature.beatType}</beat-type>
        </time>
        <clef>
          <sign>${clefSign}</sign>
          <line>${clefLine}</line>
        </clef>
      </attributes>
      <direction placement="above">
        <sound tempo="${metadata.bpm || 96}"/>
      </direction>
`;
      }

      // Export chords on the first part (Sopran / Lead)
      if (tIdx === 0 && score.chords) {
        const measureChords = score.chords.filter(c => c.measureIndex === mIdx);
        measureChords.forEach(c => {
          const rootStep = c.symbol[0] || 'C';
          const isSharp = c.symbol.includes('#');
          const isFlat = c.symbol.includes('b');
          const isMin = c.symbol.toLowerCase().includes('m') && !c.symbol.toLowerCase().includes('maj');
          xml += `      <harmony>
        <root>
          <root-step>${rootStep}</root-step>
          ${isSharp ? '<root-alter>1</root-alter>' : isFlat ? '<root-alter>-1</root-alter>' : ''}
        </root>
        <kind>${isMin ? 'minor' : 'major'}</kind>
        <offset>${Math.round(c.beatOffset * divisions)}</offset>
      </harmony>\n`;
        });
      }

      // Render notes (skip visual-only not angka extension dots since duration is on the parent note)
      measure.notes.forEach((note) => {
        if (note.isExtensionDot) return;
        const noteDivisions = Math.round(note.duration * divisions);
        const isRest = note.numeral === 0 || note.midiPitch <= 0;

        // Check if any slur or tie starts or ends on this note
        const isSlurStart = score.slurTies?.some(s => s.type === 'slur' && s.startNoteId === note.id);
        const isSlurEnd = score.slurTies?.some(s => s.type === 'slur' && s.endNoteId === note.id);
        const isTieStart = score.slurTies?.some(s => s.type === 'tie' && s.startNoteId === note.id) || note.tieStart;
        const isTieEnd = score.slurTies?.some(s => s.type === 'tie' && s.endNoteId === note.id) || note.tieEnd;

        xml += `      <note>\n`;
        if (isRest) {
          xml += `        <rest/>\n`;
        } else {
          const { step, octave, alter } = stepOctaveFromMidi(note.midiPitch);
          xml += `        <pitch>
          <step>${step}</step>
          ${alter !== 0 ? `<alter>${alter}</alter>` : ''}
          <octave>${octave}</octave>
        </pitch>\n`;
        }

        xml += `        <duration>${noteDivisions}</duration>\n`;
        xml += `        <type>${durationType(note.duration)}</type>\n`;

        if (note.syllable && !isRest) {
          const isHyphen = note.syllable.endsWith('-');
          const text = isHyphen ? note.syllable.slice(0, -1) : note.syllable;
          xml += `        <lyric>
          <syllabic>${isHyphen ? 'begin' : 'single'}</syllabic>
          <text>${escapeXml(text)}</text>
        </lyric>\n`;
        }

        if (isSlurStart || isSlurEnd || isTieStart || isTieEnd) {
          xml += `        <notations>\n`;
          if (isTieStart) xml += `          <tied type="start"/>\n`;
          if (isTieEnd) xml += `          <tied type="stop"/>\n`;
          if (isSlurStart) xml += `          <slur type="start" number="1"/>\n`;
          if (isSlurEnd) xml += `          <slur type="stop" number="1"/>\n`;
          xml += `        </notations>\n`;
        }

        xml += `      </note>\n`;
      });

      xml += `    </measure>\n`;
    });

    xml += `  </part>\n`;
  });

  xml += `</score-partwise>\n`;
  return xml;
}

const keyFifthsMap: Record<string, number> = {
  'C': 0, 'G': 1, 'D': 2, 'A': 3, 'E': 4, 'B': 5, 'F#': 6,
  'F': -1, 'Bb': -2, 'Eb': -3, 'Ab': -4, 'Db': -5, 'Gb': -6,
};

function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
}

/**
 * Parses MusicXML string into ScoreData structure for importing external scores from MuseScore/Sibelius
 */
export function importFromMusicXML(xmlString: string): ScoreData | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, 'text/xml');

    const title = doc.querySelector('work-title')?.textContent?.trim() ||
      doc.querySelector('movement-title')?.textContent?.trim() ||
      'Skor Impor MusicXML';

    const composer = doc.querySelector('creator[type="composer"]')?.textContent?.trim() || '';
    const arranger = doc.querySelector('creator[type="arranger"]')?.textContent?.trim() || '';
    const lyricist = doc.querySelector('creator[type="lyricist"]')?.textContent?.trim() || '';

    // Extract attributes with NaN / range guards
    const rawBeats = parseInt(doc.querySelector('time beats')?.textContent || '4', 10);
    const beats = Number.isFinite(rawBeats) && rawBeats >= 1 && rawBeats <= 12 ? rawBeats : 4;
    const rawBeatType = parseInt(doc.querySelector('time beat-type')?.textContent || '4', 10);
    const beatType = [2, 4, 8, 16].includes(rawBeatType) ? rawBeatType : 4;
    const tempoNode = doc.querySelector('sound[tempo]');
    const rawBpm = tempoNode ? parseInt(tempoNode.getAttribute('tempo') || '96', 10) : 96;
    const bpm = Number.isFinite(rawBpm) ? Math.max(30, Math.min(240, rawBpm)) : 96;

    let keyRoot: PitchClass = 'C';
    const rawFifths = parseInt(doc.querySelector('key fifths')?.textContent || '0', 10);
    const fifths = Number.isFinite(rawFifths) ? rawFifths : 0;
    const fifthsToKey: Record<number, PitchClass> = {
      0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#',
      '-1': 'F', '-2': 'Bb', '-3': 'Eb', '-4': 'Ab', '-5': 'Db', '-6': 'Gb',
    };
    if (fifthsToKey[fifths]) {
      keyRoot = fifthsToKey[fifths];
    }

    const rawDivisions = parseInt(doc.querySelector('divisions')?.textContent || '4', 10);
    const divisions = Number.isFinite(rawDivisions) && rawDivisions > 0 ? rawDivisions : 4;

    const partNodes = doc.querySelectorAll('score-partwise > part');
    const tracks: VoiceTrack[] = [];
    const allImportedChords: ChordItem[] = [];

    const defaultColors = ['#1E4E79', '#6D28D9', '#B45309', '#0F766E'];
    const defaultShortNames = ['S', 'A', 'T', 'B'];

    partNodes.forEach((partNode, pIdx) => {
      const partId = partNode.getAttribute('id') || `P${pIdx + 1}`;
      const partName = doc.querySelector(`score-part[id="${partId}"] part-name`)?.textContent?.trim() ||
        (pIdx === 0 ? 'Sopran' : pIdx === 1 ? 'Alto' : pIdx === 2 ? 'Tenor' : 'Bas');

      const measureNodes = partNode.querySelectorAll('measure');
      const measures: Measure[] = [];

      measureNodes.forEach((measureNode, mIdx) => {
        const rawMNum = parseInt(measureNode.getAttribute('number') || `${mIdx + 1}`, 10);
        const mNum = Number.isFinite(rawMNum) && rawMNum > 0 ? rawMNum : mIdx + 1;
        const notes: NoteItem[] = [];
        let curOffset = 0;

        // Parse chords on part 0
        if (pIdx === 0) {
          const harmonyEls = measureNode.querySelectorAll('harmony');
          harmonyEls.forEach((harmEl) => {
            const step = harmEl.querySelector('root-step')?.textContent?.trim() || 'C';
            const rawAlter = parseInt(harmEl.querySelector('root-alter')?.textContent || '0', 10);
            const alter = Number.isFinite(rawAlter) ? rawAlter : 0;
            const kind = harmEl.querySelector('kind')?.textContent?.trim() || 'major';
            const rawOffset = parseInt(harmEl.querySelector('offset')?.textContent || '0', 10);
            const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
            const beatOffset = offset / divisions;
            let symbol = step;
            if (alter === 1) symbol += '#';
            if (alter === -1) symbol += 'b';
            if (kind.toLowerCase().includes('minor')) symbol += 'm';
            if (kind.toLowerCase().includes('7')) symbol += '7';
            allImportedChords.push({
              id: `imp_chord_${mIdx}_${allImportedChords.length}`,
              measureIndex: mIdx,
              beatOffset,
              symbol,
            });
          });
        }

        const noteElements = measureNode.querySelectorAll('note');
        noteElements.forEach((noteEl) => {
          const isRest = noteEl.querySelector('rest') !== null;
          const rawDur = parseInt(noteEl.querySelector('duration')?.textContent || `${divisions}`, 10);
          const durRaw = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : divisions;
          const durBeats = Math.max(0.125, Math.min(8, durRaw / divisions));

          let midi = 0;
          let syl = noteEl.querySelector('lyric text')?.textContent?.trim();
          const syllabic = noteEl.querySelector('lyric syllabic')?.textContent?.trim();
          if (syl && (syllabic === 'begin' || syllabic === 'middle')) {
            syl += '-';
          }

          if (!isRest) {
            const step = noteEl.querySelector('pitch step')?.textContent?.trim() || 'C';
            const rawPitchAlter = parseInt(noteEl.querySelector('pitch alter')?.textContent || '0', 10);
            const alter = Number.isFinite(rawPitchAlter) ? rawPitchAlter : 0;
            const rawOct = parseInt(noteEl.querySelector('pitch octave')?.textContent || '4', 10);
            const oct = Number.isFinite(rawOct) ? Math.max(0, Math.min(8, rawOct)) : 4;

            const stepSemitones: Record<string, number> = {
              'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11
            };
            const semitone = (stepSemitones[step] ?? 0) + alter;
            midi = (oct + 1) * 12 + semitone;
          }

          const na = midiToNotAngka(midi, keyRoot);
          notes.push({
            id: `imported_${pIdx}_${mIdx}_${notes.length}_${Date.now()}`,
            numeral: isRest ? 0 : na.numeral,
            octave: isRest ? 0 : na.octave,
            accidental: isRest ? 'natural' : na.accidental,
            duration: durBeats,
            offset: curOffset,
            midiPitch: midi,
            syllable: syl,
          });

          curOffset += durBeats;
        });

        measures.push({
          id: `meas_${pIdx}_${mIdx}`,
          measureNumber: mNum,
          notes,
          barlineType: 'single',
        });
      });

      tracks.push({
        id: (pIdx === 0 ? 'soprano' : pIdx === 1 ? 'alto' : pIdx === 2 ? 'tenor' : 'bass'),
        name: partName,
        shortName: defaultShortNames[pIdx % 4] || `V${pIdx + 1}`,
        clef: pIdx >= 2 ? 'bass' : 'treble',
        color: defaultColors[pIdx % 4],
        volume: 0.8,
        muted: false,
        solo: false,
        measures: measures.length > 0 ? measures : [
          {
            id: `meas_empty_${pIdx}`,
            measureNumber: 1,
            notes: [
              { id: `empty_note_${pIdx}`, numeral: 0, octave: 0, accidental: 'natural', duration: 4, offset: 0, midiPitch: 0 }
            ],
            barlineType: 'single'
          }
        ],
      });
    });

    if (tracks.length === 0) {
      return null;
    }

    return {
      metadata: {
        title,
        subtitle: 'Hasil Impor MusicXML',
        composer,
        arranger,
        lyricist,
        keyRoot,
        keyMode: 'major',
        timeSignature: { beats, beatType },
        bpm,
        tempoMarking: 'Moderato',
        typographyPreset: 'classic-serif',
        fontSize: 16,
        lineSpacing: 1.2,
      },
      tracks,
      chords: allImportedChords,
      slurTies: [],
    };
  } catch (err) {
    console.error('Gagal membaca file MusicXML:', err);
    return null;
  }
}
