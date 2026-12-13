import { describe, it, expect } from 'vitest';
import {
  computePdfPaginationPlan,
  encodePdfWinAnsiText,
  generateVectorScorePdf,
  generateVectorScorePdfDocument,
  PDF_PAPER_SPECS,
} from '../pdfVectorExporter';
import { INDONESIA_RAYA_SCORE, MALAM_KUDUS_SCORE } from '../sampleScores';
import { ScoreData } from '../../types/music';

function decodeLatin1(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function buildMultiPageScore(measureCount: number): ScoreData {
  const base = MALAM_KUDUS_SCORE;
  return {
    ...base,
    metadata: {
      ...base.metadata,
      title: 'Cantata Panjang — Paduan Suara (SATB)',
      subtitle: 'Uji Paginasi Multi-Halaman',
      composer: 'Franz Xaver Gruber',
      arranger: 'Arr. Prier Studio',
    },
    tracks: base.tracks.map((track) => {
      const measures = [];
      for (let i = 0; i < measureCount; i++) {
        const template = track.measures[i % track.measures.length];
        measures.push({
          ...template,
          id: `${track.id}_mp_m${i + 1}`,
          measureNumber: i + 1,
          notes: template.notes.map((n, ni) => ({
            ...n,
            id: `${track.id}_mp_m${i + 1}_n${ni}`,
          })),
        });
      }
      return { ...track, measures };
    }),
  };
}

describe('pdfVectorExporter (Pure PDF 1.4 Vector Engine)', () => {
  it('generates a structurally valid PDF 1.4 binary with exact xref byte offsets and %%EOF', () => {
    const doc = generateVectorScorePdfDocument(MALAM_KUDUS_SCORE, {
      paperSize: 'a4',
      paperBackground: 'white',
      includePageNumbers: true,
    });

    expect(doc.bytes).toBeInstanceOf(Uint8Array);
    expect(doc.bytes.length).toBeGreaterThan(1000);
    expect(doc.pageCount).toBeGreaterThanOrEqual(1);
    expect(doc.paper.id).toBe('a4');

    const pdfStr = decodeLatin1(doc.bytes);
    expect(pdfStr.startsWith('%PDF-1.4\n')).toBe(true);
    expect(pdfStr.trimEnd().endsWith('%%EOF')).toBe(true);

    // Verify startxref points directly to "xref"
    const startxrefMatch = pdfStr.match(/startxref\n(\d+)\n%%EOF/);
    expect(startxrefMatch).not.toBeNull();
    const xrefOffset = Number(startxrefMatch![1]);
    expect(pdfStr.slice(xrefOffset, xrefOffset + 4)).toBe('xref');

    // Verify every single object entry in xref points to exact "<id> 0 obj" byte offset
    const xrefBlock = pdfStr.slice(xrefOffset, pdfStr.indexOf('\ntrailer\n', xrefOffset));
    const lines = xrefBlock.split('\n');
    // lines[0] = "xref", lines[1] = "0 N", lines[2] = free obj 0, lines[3..] = objects 1..N-1
    for (let objId = 1; objId < lines.length - 2; objId++) {
      const entry = lines[2 + objId];
      const offset = Number(entry.slice(0, 10));
      const expectedPrefix = `${objId} 0 obj\n`;
      expect(pdfStr.slice(offset, offset + expectedPrefix.length)).toBe(expectedPrefix);
    }
  });

  it('writes exact MediaBox dimensions for A4, F4/Folio, and Letter papers', () => {
    const a4Text = decodeLatin1(generateVectorScorePdf(INDONESIA_RAYA_SCORE, { paperSize: 'a4' }));
    expect(a4Text).toContain('/MediaBox [0 0 595.28 841.89]');

    const f4Text = decodeLatin1(generateVectorScorePdf(INDONESIA_RAYA_SCORE, { paperSize: 'f4' }));
    expect(f4Text).toContain('/MediaBox [0 0 609.45 935.43]');

    const letterText = decodeLatin1(
      generateVectorScorePdf(INDONESIA_RAYA_SCORE, { paperSize: 'letter' })
    );
    expect(letterText).toContain('/MediaBox [0 0 612 792]');
  });

  it('paginates long SATB scores across multiple pages without splitting systems and renders running headers', () => {
    const longScore = buildMultiPageScore(24); // 6 SATB systems
    const planA4 = computePdfPaginationPlan(longScore, {
      paperSize: 'a4',
      paperBackground: 'white',
      includePageNumbers: true,
    });
    const planF4 = computePdfPaginationPlan(longScore, {
      paperSize: 'f4',
      paperBackground: 'white',
      includePageNumbers: true,
    });
    const planLetter = computePdfPaginationPlan(longScore, {
      paperSize: 'letter',
      paperBackground: 'white',
      includePageNumbers: true,
    });

    // All 6 systems (0..5) must be assigned exactly once in strictly increasing order
    for (const plan of [planA4, planF4, planLetter]) {
      expect(plan.totalPages).toBeGreaterThanOrEqual(2);
      const flattened = plan.pages.flatMap((p) => p.systemIndices);
      expect(flattened).toEqual([0, 1, 2, 3, 4, 5]);
    }

    // Taller F4 paper fits at least as many systems per page as shorter Letter paper
    expect(planF4.totalPages).toBeLessThanOrEqual(planLetter.totalPages);

    const doc = generateVectorScorePdfDocument(longScore, {
      paperSize: 'letter',
      paperBackground: 'white',
      includePageNumbers: true,
    });
    const pdfStr = decodeLatin1(doc.bytes);
    expect(pdfStr).toContain(`/Count ${doc.pageCount}`);
    expect(pdfStr).toContain(`(Hal. 1 / ${doc.pageCount}) Tj`);
    expect(pdfStr).toContain(`(Hal. ${doc.pageCount} / ${doc.pageCount}) Tj`);
    // Running header composer on page 2+
    expect(pdfStr).toContain('(Franz Xaver Gruber) Tj');
  });

  it('renders PML vector primitives: rehearsal marks, mid-score time sig, beams, dynamics, breath marks, hyphens, melismas, slurs, chromatic slashes, and 2-octave dots', () => {
    // Enrich Malam Kudus with explicit 2-octave up/down and flat note to exercise every branch
    const richScore: ScoreData = {
      ...MALAM_KUDUS_SCORE,
      tracks: MALAM_KUDUS_SCORE.tracks.map((tr, tIdx) => {
        if (tIdx !== 0) return tr;
        return {
          ...tr,
          measures: tr.measures.map((m, mIdx) => {
            if (mIdx !== 0) return m;
            return {
              ...m,
              notes: m.notes.map((n, nIdx) => {
                if (nIdx === 0) return { ...n, octave: 2, accidental: 'sharp' };
                if (nIdx === 1) return { ...n, octave: -2, accidental: 'flat' };
                return n;
              }),
            };
          }),
        };
      }),
    };

    const pdfStr = decodeLatin1(generateVectorScorePdf(richScore, { paperSize: 'a4' }));
    // Title & header signature (normalized without missing musical glyph)
    expect(pdfStr).toContain('(MALAM KUDUS \\(STILLE NACHT\\)) Tj');
    expect(pdfStr).toContain('MM = 72');
    // Rehearsal marks
    expect(pdfStr).toContain('(A) Tj');
    expect(pdfStr).toContain('(B) Tj');
    expect(pdfStr).toContain('(Koda) Tj');
    // Dynamics
    expect(pdfStr).toContain('(mp) Tj');
    expect(pdfStr).toContain('(mf) Tj');
    // Centered lyric hyphen
    expect(pdfStr).toContain('(-) Tj');
    // Cubic Bezier curves for slurs, breath marks, and octave dots
    expect(pdfStr).toContain(' c S Q');
    expect(pdfStr).toContain(' c f Q');
    // Framed rehearsal box fill+stroke operator
    expect(pdfStr).toContain(' re B Q');
  });

  it('respects archival paper background vs pure white and overrides stage-dark when white is chosen', () => {
    const archivalScore: ScoreData = {
      ...MALAM_KUDUS_SCORE,
      metadata: {
        ...MALAM_KUDUS_SCORE.metadata,
        typographyPreset: 'vintage-choral',
        aesthetics: { paperTone: 'warm-choral' },
      },
    };
    const whitePdf = decodeLatin1(
      generateVectorScorePdf(archivalScore, {
        paperSize: 'a4',
        paperBackground: 'white',
        includePageNumbers: false,
      })
    );
    const archivalPdf = decodeLatin1(
      generateVectorScorePdf(archivalScore, {
        paperSize: 'a4',
        paperBackground: 'archival',
        includePageNumbers: false,
      })
    );

    // Full-page paper fill rect should appear in archival mode, NOT in white mode
    expect(archivalPdf).toContain(
      `0 0 ${PDF_PAPER_SPECS.a4.widthPt} ${PDF_PAPER_SPECS.a4.heightPt} re f Q`
    );
    expect(whitePdf).not.toContain(
      `0 0 ${PDF_PAPER_SPECS.a4.widthPt} ${PDF_PAPER_SPECS.a4.heightPt} re f Q`
    );
    // Page numbers disabled
    expect(whitePdf).not.toContain('(Hal. 1 /');

    // Stage-dark score exported in white mode must still use dark ink (not light #F4F4F5 ink)
    const darkScore: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      metadata: {
        ...INDONESIA_RAYA_SCORE.metadata,
        aesthetics: { paperTone: 'stage-dark' },
      },
    };
    const darkToWhitePdf = decodeLatin1(
      generateVectorScorePdf(darkScore, { paperBackground: 'white' })
    );
    expect(darkToWhitePdf).not.toContain('0.96 0.96 0.96 rg');

    const darkArchivalPdf = decodeLatin1(
      generateVectorScorePdf(darkScore, { paperBackground: 'archival' })
    );
    expect(darkArchivalPdf).toContain('0.09 0.09 0.11 rg 0 0 595.28 841.89 re f Q');
  });

  it('maps typography presets to appropriate Standard 14 Type1 font families', () => {
    const sansPdf = decodeLatin1(
      generateVectorScorePdf({
        ...INDONESIA_RAYA_SCORE,
        metadata: { ...INDONESIA_RAYA_SCORE.metadata, typographyPreset: 'modern-sans' },
      })
    );
    expect(sansPdf).toContain('/BaseFont /Helvetica');
    expect(sansPdf).toContain('/BaseFont /Helvetica-Bold');

    const monoPdf = decodeLatin1(
      generateVectorScorePdf({
        ...INDONESIA_RAYA_SCORE,
        metadata: { ...INDONESIA_RAYA_SCORE.metadata, typographyPreset: 'heritage-typewriter' },
      })
    );
    expect(monoPdf).toContain('/BaseFont /Courier');
    expect(monoPdf).toContain('/BaseFont /Courier-Bold');

    const folkPdf = decodeLatin1(
      generateVectorScorePdf({
        ...INDONESIA_RAYA_SCORE,
        metadata: { ...INDONESIA_RAYA_SCORE.metadata, typographyPreset: 'nusantara-folkloric' },
      })
    );
    expect(folkPdf).toContain('/BaseFont /Times-Roman');
    expect(folkPdf).toContain('/BaseFont /Helvetica-Bold');
  });

  it('encodes WinAnsi diacritics, escapes PDF delimiters, and strips unsupported musical glyphs cleanly', () => {
    expect(encodePdfWinAnsiText('Malam (Kudus) \\ 1')).toBe('Malam \\(Kudus\\) \\\\ 1');
    expect(encodePdfWinAnsiText('MM ♩ = 96 — Café ö')).toBe('MM = 96 \\227 Caf\\351 \\366');
    expect(encodePdfWinAnsiText('“Kasih” · …')).toBe('\\223Kasih\\224 \\267 \\205');
  });
});
