/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ScoreData, TypographyPreset } from '../types/music';
import { formatHeaderSignature } from './musicTheory';
import { resolveScoreAesthetics } from './typographyConfig';
import { computeSmartScoreLayout } from './smartLayoutEngine';
import {
  computePmlBeamGroups,
  computeBeamPrimaryY,
  computeDynamicY,
  getEffectiveMeasureTimeSignature,
  getMidScoreTimeSignatureChange,
  formatDisplaySyllable,
  computeTrackSystemLyricDecorations,
  computeSlurSegmentForSystem,
} from './pmlEngravingEngine';

// ============================================================================
// Paper Sizes & Export Option Contracts
// ============================================================================

export type PdfPaperSize = 'a4' | 'f4' | 'letter';
export type PdfPaperBackground = 'white' | 'archival';

export interface PdfPaperSpec {
  id: PdfPaperSize;
  label: string;
  shortLabel: string;
  dimensionsLabel: string;
  widthPt: number;
  heightPt: number;
}

export interface PdfExportOptions {
  paperSize: PdfPaperSize;
  paperBackground: PdfPaperBackground;
  includePageNumbers: boolean;
  measuresPerSystem?: number;
}

export interface PdfPagePlanItem {
  pageNumber: number;
  isFirstPage: boolean;
  systemIndices: number[];
  contentStartY: number;
}

export interface PdfPaginationPlan {
  paper: PdfPaperSpec;
  scale: number;
  marginXPt: number;
  marginTopPt: number;
  marginBottomPt: number;
  runningHeaderHeightPt: number;
  headerHeight: number;
  chordLaneHeight: number;
  trackHeight: number;
  systemHeight: number;
  systemGap: number;
  numSystems: number;
  totalPages: number;
  pages: PdfPagePlanItem[];
}

export interface GeneratedPdfDocument {
  bytes: Uint8Array;
  pageCount: number;
  paper: PdfPaperSpec;
  plan: PdfPaginationPlan;
}

export const PDF_PAPER_SPECS: Record<PdfPaperSize, PdfPaperSpec> = {
  a4: {
    id: 'a4',
    label: 'A4',
    shortLabel: 'A4',
    dimensionsLabel: '210 × 297 mm',
    widthPt: 595.28,
    heightPt: 841.89,
  },
  f4: {
    id: 'f4',
    label: 'F4 / Folio',
    shortLabel: 'F4',
    dimensionsLabel: '215 × 330 mm',
    widthPt: 609.45,
    heightPt: 935.43,
  },
  letter: {
    id: 'letter',
    label: 'Letter',
    shortLabel: 'Letter',
    dimensionsLabel: '215,9 × 279,4 mm',
    widthPt: 612.0,
    heightPt: 792.0,
  },
};

export const DEFAULT_PDF_EXPORT_OPTIONS: Required<PdfExportOptions> = {
  paperSize: 'a4',
  paperBackground: 'white',
  includePageNumbers: true,
  measuresPerSystem: 4,
};

// Shared canvas geometry matching EngravingCanvas.tsx
const CANVAS_PAGE_WIDTH = 1060;
const CANVAS_MARGIN_X = 50;
const CANVAS_CONTENT_WIDTH = CANVAS_PAGE_WIDTH - CANVAS_MARGIN_X * 2;
const CANVAS_HEADER_HEIGHT = 160;
const CANVAS_CHORD_LANE_HEIGHT = 24;
const CANVAS_SYSTEM_GAP = 42;
const CIRCLE_KAPPA = 0.5522847498;

// ============================================================================
// PDF Font Mapping, Width Estimation & WinAnsi Encoding
// ============================================================================

type PdfFontKey = 'F1' | 'F2' | 'F3' | 'F4' | 'F5' | 'F6';
type PdfFontFamilyKind = 'serif' | 'sans' | 'mono';

interface PdfFontPalette {
  F1: string; // Regular
  F2: string; // Bold
  F3: string; // Italic
  F4: string; // Bold Italic
  F5: string; // Chord Bold
  F6: string; // Utility Regular
  primaryFamily: PdfFontFamilyKind;
  chordFamily: PdfFontFamilyKind;
}

function resolvePdfFontPalette(preset: TypographyPreset | undefined): PdfFontPalette {
  if (preset === 'modern-sans') {
    return {
      F1: 'Helvetica',
      F2: 'Helvetica-Bold',
      F3: 'Helvetica-Oblique',
      F4: 'Helvetica-BoldOblique',
      F5: 'Helvetica-Bold',
      F6: 'Helvetica',
      primaryFamily: 'sans',
      chordFamily: 'sans',
    };
  }
  if (preset === 'heritage-typewriter') {
    return {
      F1: 'Courier',
      F2: 'Courier-Bold',
      F3: 'Courier-Oblique',
      F4: 'Courier-BoldOblique',
      F5: 'Courier-Bold',
      F6: 'Helvetica',
      primaryFamily: 'mono',
      chordFamily: 'mono',
    };
  }
  if (preset === 'nusantara-folkloric') {
    return {
      F1: 'Times-Roman',
      F2: 'Times-Bold',
      F3: 'Times-Italic',
      F4: 'Times-BoldItalic',
      F5: 'Helvetica-Bold',
      F6: 'Helvetica',
      primaryFamily: 'serif',
      chordFamily: 'sans',
    };
  }
  return {
    F1: 'Times-Roman',
    F2: 'Times-Bold',
    F3: 'Times-Italic',
    F4: 'Times-BoldItalic',
    F5: 'Times-Bold',
    F6: 'Helvetica',
    primaryFamily: 'serif',
    chordFamily: 'serif',
  };
}

/**
 * Estimates horizontal advance width (in PDF points) for Standard 14 Type1 fonts
 * so centered and right-aligned text align cleanly with vector engraving primitives.
 */
function estimatePdfTextWidthPt(
  text: string,
  fontSizePt: number,
  family: PdfFontFamilyKind,
  isBold = false
): number {
  if (!text) return 0;
  if (family === 'mono') {
    return text.length * 0.6 * fontSizePt;
  }

  let units = 0;
  const isSans = family === 'sans';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') {
      units += isSans ? 0.278 : 0.25;
    } else if (ch >= '0' && ch <= '9') {
      units += isSans ? 0.556 : 0.5;
    } else if ('ilI.,;:\'!|'.includes(ch)) {
      units += isSans ? 0.25 : 0.278;
    } else if ('fjrt()-/[]'.includes(ch)) {
      units += isSans ? 0.333 : 0.333;
    } else if ('mwMW'.includes(ch)) {
      units += isSans ? 0.85 : 0.84;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += isSans ? 0.68 : 0.68;
    } else {
      units += isSans ? 0.52 : 0.46;
    }
  }
  const boldFactor = isBold ? 1.04 : 1.0;
  return units * boldFactor * fontSizePt;
}

const WIN_ANSI_SPECIAL_MAP: Record<number, number> = {
  0x20ac: 0x80, // €
  0x201a: 0x82, // ‚
  0x0192: 0x83, // ƒ
  0x201e: 0x84, // „
  0x2026: 0x85, // …
  0x2020: 0x86, // †
  0x2021: 0x87, // ‡
  0x02c6: 0x88, // ˆ
  0x2030: 0x89, // ‰
  0x0160: 0x8a, // Š
  0x2039: 0x8b, // ‹
  0x0152: 0x8c, // Œ
  0x017d: 0x8e, // Ž
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x02dc: 0x98, // ˜
  0x2122: 0x99, // ™
  0x0161: 0x9a, // š
  0x203a: 0x9b, // ›
  0x0153: 0x9c, // œ
  0x017e: 0x9e, // ž
  0x0178: 0x9f, // Ÿ
};

/**
 * Normalizes musical unicode glyphs that do not exist in Standard 14 Type1 WinAnsi fonts
 * and encodes Latin/Indonesian/European characters into safe PDF literal string syntax.
 */
export function encodePdfWinAnsiText(raw: string): string {
  const normalized = raw
    .replace(/\s*[♩♪♫♬]\s*=/g, ' =')
    .replace(/[♩♪♫♬]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[\r\n\t]+/g, ' ');

  let out = '';
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (code === 0x28) {
      out += '\\(';
    } else if (code === 0x29) {
      out += '\\)';
    } else if (code === 0x5c) {
      out += '\\\\';
    } else if (code >= 0x20 && code <= 0x7e) {
      out += normalized[i];
    } else if (code >= 0xa0 && code <= 0xff) {
      out += `\\${code.toString(8).padStart(3, '0')}`;
    } else if (WIN_ANSI_SPECIAL_MAP[code] !== undefined) {
      out += `\\${WIN_ANSI_SPECIAL_MAP[code].toString(8).padStart(3, '0')}`;
    } else {
      // Fallback to ASCII approximation for rare glyphs
      const asciiFallback = normalized[i].normalize('NFKD').replace(/[^\x20-\x7e]/g, '');
      out += asciiFallback.length > 0 ? asciiFallback.replace(/[()\\]/g, (m) => `\\${m}`) : '';
    }
  }
  return out;
}

function formatNum(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Object.is(rounded, -0)) return '0';
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return [r / 255, g / 255, b / 255];
  }
  if (cleaned.length >= 6) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return [0.11, 0.1, 0.09];
}

function formatRgb(hex: string): string {
  const [r, g, b] = hexToRgbTuple(hex);
  return `${formatNum(r)} ${formatNum(g)} ${formatNum(b)}`;
}

// ============================================================================
// Vector Page Stream Builder (Pure PDF 1.4 Operators)
// ============================================================================

class PdfPageStreamBuilder {
  private ops: string[] = [];
  private readonly fontPalette: PdfFontPalette;

  constructor(fontPalette: PdfFontPalette) {
    this.fontPalette = fontPalette;
  }

  fillRect(x: number, yBottom: number, width: number, height: number, fillHex: string): void {
    this.ops.push(
      `q ${formatRgb(fillHex)} rg ${formatNum(x)} ${formatNum(yBottom)} ${formatNum(width)} ${formatNum(height)} re f Q`
    );
  }

  fillAndStrokeRect(
    x: number,
    yBottom: number,
    width: number,
    height: number,
    fillHex: string,
    strokeHex: string,
    lineWidthPt: number
  ): void {
    this.ops.push(
      `q ${formatRgb(fillHex)} rg ${formatRgb(strokeHex)} RG ${formatNum(lineWidthPt)} w ` +
        `${formatNum(x)} ${formatNum(yBottom)} ${formatNum(width)} ${formatNum(height)} re B Q`
    );
  }

  drawLine(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    strokeHex: string,
    lineWidthPt: number,
    lineCap: 0 | 1 | 2 = 0
  ): void {
    this.ops.push(
      `q ${lineCap} J ${formatRgb(strokeHex)} RG ${formatNum(lineWidthPt)} w ` +
        `${formatNum(x1)} ${formatNum(y1)} m ${formatNum(x2)} ${formatNum(y2)} l S Q`
    );
  }

  drawPolyline(
    points: Array<[number, number]>,
    strokeHex: string,
    lineWidthPt: number,
    lineCap: 0 | 1 | 2 = 1
  ): void {
    if (points.length < 2) return;
    const cmds = [`${formatNum(points[0][0])} ${formatNum(points[0][1])} m`];
    for (let i = 1; i < points.length; i++) {
      cmds.push(`${formatNum(points[i][0])} ${formatNum(points[i][1])} l`);
    }
    this.ops.push(
      `q ${lineCap} J 1 j ${formatRgb(strokeHex)} RG ${formatNum(lineWidthPt)} w ${cmds.join(' ')} S Q`
    );
  }

  drawCubicBezier(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    strokeHex: string,
    lineWidthPt: number,
    lineCap: 0 | 1 | 2 = 1
  ): void {
    this.ops.push(
      `q ${lineCap} J ${formatRgb(strokeHex)} RG ${formatNum(lineWidthPt)} w ` +
        `${formatNum(x0)} ${formatNum(y0)} m ` +
        `${formatNum(x1)} ${formatNum(y1)} ${formatNum(x2)} ${formatNum(y2)} ${formatNum(x3)} ${formatNum(y3)} c S Q`
    );
  }

  /**
   * Mathematically elevates a Quadratic Bezier Q(P0, P1, P2) into an exact
   * PDF Cubic Bezier C(P0, C1, C2, P2) with zero approximation loss.
   */
  drawQuadraticBezier(
    x0: number,
    y0: number,
    qx: number,
    qy: number,
    x2: number,
    y2: number,
    strokeHex: string,
    lineWidthPt: number,
    lineCap: 0 | 1 | 2 = 1
  ): void {
    const c1x = x0 + (2 / 3) * (qx - x0);
    const c1y = y0 + (2 / 3) * (qy - y0);
    const c2x = x2 + (2 / 3) * (qx - x2);
    const c2y = y2 + (2 / 3) * (qy - y2);
    this.drawCubicBezier(x0, y0, c1x, c1y, c2x, c2y, x2, y2, strokeHex, lineWidthPt, lineCap);
  }

  fillCircle(cx: number, cy: number, r: number, fillHex: string): void {
    const k = r * CIRCLE_KAPPA;
    this.ops.push(
      `q ${formatRgb(fillHex)} rg ` +
        `${formatNum(cx + r)} ${formatNum(cy)} m ` +
        `${formatNum(cx + r)} ${formatNum(cy + k)} ${formatNum(cx + k)} ${formatNum(cy + r)} ${formatNum(cx)} ${formatNum(cy + r)} c ` +
        `${formatNum(cx - k)} ${formatNum(cy + r)} ${formatNum(cx - r)} ${formatNum(cy + k)} ${formatNum(cx - r)} ${formatNum(cy)} c ` +
        `${formatNum(cx - r)} ${formatNum(cy - k)} ${formatNum(cx - k)} ${formatNum(cy - r)} ${formatNum(cx)} ${formatNum(cy - r)} c ` +
        `${formatNum(cx + k)} ${formatNum(cy - r)} ${formatNum(cx + r)} ${formatNum(cy - k)} ${formatNum(cx + r)} ${formatNum(cy)} c f Q`
    );
  }

  drawText(
    text: string,
    x: number,
    baselineY: number,
    fontKey: PdfFontKey,
    fontSizePt: number,
    fillHex: string,
    align: 'start' | 'middle' | 'end' = 'start'
  ): void {
    const encoded = encodePdfWinAnsiText(text);
    if (!encoded) return;

    const family: PdfFontFamilyKind =
      fontKey === 'F5'
        ? this.fontPalette.chordFamily
        : fontKey === 'F6'
        ? 'sans'
        : this.fontPalette.primaryFamily;
    const isBold = fontKey === 'F2' || fontKey === 'F4' || fontKey === 'F5';

    let drawX = x;
    if (align !== 'start') {
      const normalizedForWidth = text
        .replace(/\s*[♩♪♫♬]\s*=/g, ' =')
        .replace(/[♩♪♫♬]/g, '');
      const widthPt = estimatePdfTextWidthPt(normalizedForWidth, fontSizePt, family, isBold);
      drawX = align === 'middle' ? x - widthPt / 2 : x - widthPt;
    }

    this.ops.push(
      `BT ${formatRgb(fillHex)} rg /${fontKey} ${formatNum(fontSizePt)} Tf ` +
        `${formatNum(drawX)} ${formatNum(baselineY)} Td (${encoded}) Tj ET`
    );
  }

  toString(): string {
    return this.ops.join('\n') + '\n';
  }
}

// ============================================================================
// Smart Multi-Page Pagination Planner (Zero Mid-System Splits)
// ============================================================================

export function computePdfPaginationPlan(
  score: ScoreData,
  partialOptions?: Partial<PdfExportOptions>
): PdfPaginationPlan {
  const options: Required<PdfExportOptions> = {
    ...DEFAULT_PDF_EXPORT_OPTIONS,
    ...partialOptions,
  };
  const paper = PDF_PAPER_SPECS[options.paperSize] || PDF_PAPER_SPECS.a4;
  const aesthetics = resolveScoreAesthetics(score.metadata);

  const totalMeasures = score.tracks[0]?.measures.length || 0;
  const measuresPerSystem = Math.max(1, options.measuresPerSystem || 4);
  const numSystems = Math.max(1, Math.ceil(totalMeasures / measuresPerSystem));

  const marginXPt = 38;
  const marginTopPt = 36;
  const marginBottomPt = options.includePageNumbers ? 44 : 34;
  const runningHeaderHeightPt = 24;

  const printableWidthPt = paper.widthPt - marginXPt * 2;
  const scale = printableWidthPt / CANVAS_CONTENT_WIDTH;

  const trackHeight = aesthetics.metrics.trackHeight;
  const systemHeight =
    CANVAS_CHORD_LANE_HEIGHT + Math.max(1, score.tracks.length) * trackHeight + 24;
  const systemGap = CANVAS_SYSTEM_GAP;

  const firstPageHeaderPt = (CANVAS_HEADER_HEIGHT + 20) * scale;
  const systemHeightPt = systemHeight * scale;
  const systemGapPt = systemGap * scale;

  const availableFirstPagePt = paper.heightPt - marginTopPt - marginBottomPt - firstPageHeaderPt;
  const availableNextPagePt =
    paper.heightPt - marginTopPt - marginBottomPt - runningHeaderHeightPt;

  const pages: PdfPagePlanItem[] = [];
  let currentSys = 0;
  let pageNumber = 1;

  while (currentSys < numSystems) {
    const isFirstPage = pageNumber === 1;
    const availablePt = isFirstPage ? availableFirstPagePt : availableNextPagePt;
    const systemIndices: number[] = [];
    let usedPt = 0;

    while (currentSys < numSystems) {
      const neededPt = systemIndices.length === 0 ? systemHeightPt : systemGapPt + systemHeightPt;
      if (systemIndices.length === 0 || usedPt + neededPt <= availablePt + 0.5) {
        systemIndices.push(currentSys);
        usedPt += neededPt;
        currentSys++;
      } else {
        break;
      }
    }

    pages.push({
      pageNumber,
      isFirstPage,
      systemIndices,
      contentStartY: isFirstPage
        ? paper.heightPt - marginTopPt
        : paper.heightPt - marginTopPt - runningHeaderHeightPt,
    });
    pageNumber++;
  }

  return {
    paper,
    scale,
    marginXPt,
    marginTopPt,
    marginBottomPt,
    runningHeaderHeightPt,
    headerHeight: CANVAS_HEADER_HEIGHT,
    chordLaneHeight: CANVAS_CHORD_LANE_HEIGHT,
    trackHeight,
    systemHeight,
    systemGap,
    numSystems,
    totalPages: pages.length,
    pages,
  };
}

// ============================================================================
// Pure PDF 1.4 Binary Assembler
// ============================================================================

function stringToLatin1Bytes(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const result = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    result.set(c, offset);
    offset += c.length;
  }
  return result;
}

function assemblePdf14Binary(params: {
  pageStreams: string[];
  paper: PdfPaperSpec;
  fontPalette: PdfFontPalette;
  title: string;
  author: string;
}): Uint8Array {
  const { pageStreams, paper, fontPalette, title, author } = params;

  // Object numbering:
  // 1: Catalog
  // 2: Pages
  // 3..8: Standard 14 Fonts (F1..F6)
  // 9: Info dictionary
  // 10+: Pairs of (ContentStreamObj, PageObj) per page
  const objects: string[] = new Array(9 + pageStreams.length * 2);
  const pageObjIds: number[] = [];

  for (let i = 0; i < pageStreams.length; i++) {
    const contentId = 10 + i * 2;
    const pageId = contentId + 1;
    pageObjIds.push(pageId);

    const streamStr = pageStreams[i];
    objects[contentId - 1] =
      `<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream`;

    objects[pageId - 1] =
      `<< /Type /Page /Parent 2 0 R ` +
      `/MediaBox [0 0 ${formatNum(paper.widthPt)} ${formatNum(paper.heightPt)}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R /F5 7 0 R /F6 8 0 R >> >> ` +
      `/Contents ${contentId} 0 R >>`;
  }

  objects[0] = `<< /Type /Catalog /Pages 2 0 R >>`;
  objects[1] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;

  const fontKeys: PdfFontKey[] = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6'];
  fontKeys.forEach((fk, idx) => {
    objects[2 + idx] =
      `<< /Type /Font /Subtype /Type1 /BaseFont /${fontPalette[fk]} /Encoding /WinAnsiEncoding >>`;
  });

  const safeTitle = encodePdfWinAnsiText(title || 'Partitur Prier');
  const safeAuthor = encodePdfWinAnsiText(author || 'Prier Studio');
  objects[8] =
    `<< /Title (${safeTitle}) /Author (${safeAuthor}) ` +
    `/Creator (Prier Not Angka Studio) /Producer (Prier Vector PDF 1.4 Engine) >>`;

  const chunks: Uint8Array[] = [];
  // Standard PDF 1.4 header + 4-byte binary marker comment
  const headerBytes = new Uint8Array([
    0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, // %PDF-1.4\n
    0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a, // %âãÏÓ\n
  ]);
  chunks.push(headerBytes);
  let byteOffset = headerBytes.length;

  const xrefOffsets: number[] = [];
  for (let i = 0; i < objects.length; i++) {
    xrefOffsets.push(byteOffset);
    const objStr = `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
    const objBytes = stringToLatin1Bytes(objStr);
    chunks.push(objBytes);
    byteOffset += objBytes.length;
  }

  const xrefStartOffset = byteOffset;
  const xrefLines = [`xref`, `0 ${objects.length + 1}`, `0000000000 65535 f `];
  for (const off of xrefOffsets) {
    xrefLines.push(`${String(off).padStart(10, '0')} 00000 n `);
  }
  const trailerStr =
    `${xrefLines.join('\n')}\n` +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 9 0 R >>\n` +
    `startxref\n${xrefStartOffset}\n%%EOF\n`;

  chunks.push(stringToLatin1Bytes(trailerStr));
  return concatUint8Arrays(chunks);
}

// ============================================================================
// Main Score-to-Vector-PDF Engraving Pipeline
// ============================================================================

export function generateVectorScorePdfDocument(
  score: ScoreData,
  partialOptions?: Partial<PdfExportOptions>
): GeneratedPdfDocument {
  const options: Required<PdfExportOptions> = {
    ...DEFAULT_PDF_EXPORT_OPTIONS,
    ...partialOptions,
  };

  const { metadata, tracks, chords = [], slurTies = [] } = score;
  const aesthetics = resolveScoreAesthetics(metadata);
  const fontPalette = resolvePdfFontPalette(metadata.typographyPreset);
  const plan = computePdfPaginationPlan(score, options);

  // Resolve print colors:
  // - 'white': guaranteed crisp pure-white paper + dark editorial ink (even if editing in stage-dark)
  // - 'archival': faithfully renders the active paper tone and ink palette
  const isWhitePaper = options.paperBackground === 'white';
  const paperBgHex = isWhitePaper ? '#FFFFFF' : aesthetics.colors.bg;
  const inkHex = isWhitePaper
    ? aesthetics.isDark
      ? '#18181B'
      : aesthetics.colors.text
    : aesthetics.colors.text;
  const staffLineHex = isWhitePaper
    ? aesthetics.isDark
      ? '#78716C'
      : aesthetics.colors.staffLine
    : aesthetics.colors.staffLine;
  const measureNumHex = isWhitePaper || !aesthetics.isDark ? '#78716C' : '#A1A1AA';

  const totalMeasures = tracks[0]?.measures.length || 0;
  const measuresPerSystem = Math.max(1, options.measuresPerSystem || 4);
  const beatsPerMeasure = metadata.timeSignature.beats || 4;

  // Reuse the exact Smart Layout Engine coordinates from EngravingCanvas
  const smartLayout = computeSmartScoreLayout({
    numSystems: plan.numSystems,
    measuresPerSystem,
    totalMeasures,
    contentWidth: CANVAS_CONTENT_WIDTH,
    pageMarginX: CANVAS_MARGIN_X,
    headerHeight: plan.headerHeight,
    chordLaneHeight: plan.chordLaneHeight,
    trackHeight: plan.trackHeight,
    systemHeight: plan.systemHeight,
    systemGap: plan.systemGap,
    beatsPerMeasure,
    tracks,
    chords,
    metadata,
  });

  const noteCoordMap = smartLayout.noteCoords;
  const { scale, marginXPt, paper } = plan;

  const toPdfX = (canvasX: number): number =>
    marginXPt + (canvasX - CANVAS_MARGIN_X) * scale;

  const pageStreams: string[] = [];

  for (const page of plan.pages) {
    const stream = new PdfPageStreamBuilder(fontPalette);

    // 1. Page background tone (archival paper fill when selected)
    if (!isWhitePaper && paperBgHex.toUpperCase() !== '#FFFFFF') {
      stream.fillRect(0, 0, paper.widthPt, paper.heightPt, paperBgHex);
    }

    // 2. Page 1 Editorial Score Header OR Page 2+ Subtle Running Header
    if (page.isFirstPage) {
      const headerTopPt = paper.heightPt - plan.marginTopPt;
      const toHeaderY = (canvasY: number) => headerTopPt - canvasY * scale;

      // Main Title (centered uppercase)
      stream.drawText(
        (metadata.title || 'PARTITUR').toUpperCase(),
        toPdfX(CANVAS_PAGE_WIDTH / 2),
        toHeaderY(60),
        'F2',
        28 * scale,
        inkHex,
        'middle'
      );

      // Subtitle
      if (metadata.subtitle) {
        stream.drawText(
          metadata.subtitle,
          toPdfX(CANVAS_PAGE_WIDTH / 2),
          toHeaderY(88),
          'F3',
          14 * scale,
          inkHex,
          'middle'
        );
      }

      // Left Signature: Key, Time, BPM, Tempo Marking
      const signatureText = formatHeaderSignature(
        metadata.keyRoot,
        metadata.timeSignature.beats,
        metadata.timeSignature.beatType,
        metadata.bpm,
        metadata.tempoMarking
      );
      stream.drawText(signatureText, toPdfX(CANVAS_MARGIN_X), toHeaderY(130), 'F2', 13 * scale, inkHex, 'start');

      // Right Credits: Composer & Arranger
      if (metadata.composer) {
        stream.drawText(
          metadata.composer,
          toPdfX(CANVAS_PAGE_WIDTH - CANVAS_MARGIN_X),
          toHeaderY(124),
          'F2',
          13 * scale,
          inkHex,
          'end'
        );
      }
      if (metadata.arranger) {
        stream.drawText(
          metadata.arranger,
          toPdfX(CANVAS_PAGE_WIDTH - CANVAS_MARGIN_X),
          toHeaderY(140),
          'F3',
          12 * scale,
          inkHex,
          'end'
        );
      }

      // Header Divider Hairline
      stream.drawLine(
        toPdfX(CANVAS_MARGIN_X),
        toHeaderY(150),
        toPdfX(CANVAS_PAGE_WIDTH - CANVAS_MARGIN_X),
        toHeaderY(150),
        staffLineHex,
        Math.max(0.5, 0.8 * scale)
      );
    } else {
      // Subtle Running Header on Page 2+
      const runY = paper.heightPt - plan.marginTopPt - 10;
      stream.drawText(
        (metadata.title || 'PARTITUR').toUpperCase(),
        marginXPt,
        runY,
        'F2',
        8.5,
        measureNumHex,
        'start'
      );
      if (metadata.composer) {
        stream.drawText(
          metadata.composer,
          paper.widthPt - marginXPt,
          runY,
          'F3',
          8.5,
          measureNumHex,
          'end'
        );
      }
      stream.drawLine(
        marginXPt,
        runY - 6,
        paper.widthPt - marginXPt,
        runY - 6,
        staffLineHex,
        0.45
      );
    }

    // 3. Render Complete Systems Assigned to This Page
    const firstSystemTopPt = page.isFirstPage
      ? paper.heightPt - plan.marginTopPt - (plan.headerHeight + 20) * scale
      : paper.heightPt - plan.marginTopPt - plan.runningHeaderHeightPt;

    page.systemIndices.forEach((sysIdx, localSysIdx) => {
      const startMeasureIdx = sysIdx * measuresPerSystem;
      const endMeasureIdx = Math.min(startMeasureIdx + measuresPerSystem, totalMeasures);
      const measuresInThisSystem = endMeasureIdx - startMeasureIdx;
      if (measuresInThisSystem <= 0) return;

      // Exact canvas Y of this system as computed by smartLayout
      const canvasSystemStartY =
        plan.headerHeight + 20 + sysIdx * (plan.systemHeight + plan.systemGap);
      // Target PDF top Y for this system on the current page
      const pdfSystemTopPt =
        firstSystemTopPt - localSysIdx * (plan.systemHeight + plan.systemGap) * scale;

      const toPdfY = (canvasY: number): number =>
        pdfSystemTopPt - (canvasY - canvasSystemStartY) * scale;

      const fallbackMeasureWidth = (CANVAS_CONTENT_WIDTH - 40) / measuresInThisSystem;
      const systemStartX = CANVAS_MARGIN_X + 35;
      const lastMeasureLayout = smartLayout.measureMap.get(endMeasureIdx - 1);
      const systemRightX = lastMeasureLayout
        ? lastMeasureLayout.rightX
        : systemStartX + measuresInThisSystem * fallbackMeasureWidth;

      const systemBarTopY = canvasSystemStartY + plan.chordLaneHeight - 14;
      const systemBarBottomY =
        canvasSystemStartY +
        plan.chordLaneHeight +
        Math.max(0, tracks.length - 1) * plan.trackHeight +
        28;

      // 3a. SATB Left Bracket / Brace
      stream.drawPolyline(
        [
          [toPdfX(CANVAS_MARGIN_X + 8), toPdfY(systemBarTopY)],
          [toPdfX(CANVAS_MARGIN_X), toPdfY(systemBarTopY)],
          [toPdfX(CANVAS_MARGIN_X), toPdfY(systemBarBottomY)],
          [toPdfX(CANVAS_MARGIN_X + 8), toPdfY(systemBarBottomY)],
        ],
        inkHex,
        Math.max(0.8, 2.4 * scale),
        1
      );

      // 3b. Connected Left System Barline (unless first measure draws repeat-left)
      if (tracks[0]?.measures[startMeasureIdx]?.barlineType !== 'repeat-left') {
        stream.drawLine(
          toPdfX(systemStartX),
          toPdfY(systemBarTopY),
          toPdfX(systemStartX),
          toPdfY(systemBarBottomY),
          inkHex,
          Math.max(0.55, 1.25 * scale)
        );
      }

      // 3c. Chord Notation Lane (above top voice)
      for (let mRelIdx = 0; mRelIdx < measuresInThisSystem; mRelIdx++) {
        const mIdx = startMeasureIdx + mRelIdx;
        const measureLayout = smartLayout.measureMap.get(mIdx);
        const measureX = measureLayout
          ? measureLayout.x
          : systemStartX + mRelIdx * fallbackMeasureWidth;
        const measureWidth = measureLayout ? measureLayout.width : fallbackMeasureWidth;
        const measureChords = chords.filter((c) => c.measureIndex === mIdx);

        for (const chord of measureChords) {
          const chordCoord = smartLayout.chordCoords.get(chord.id);
          const chordX = chordCoord
            ? chordCoord.x
            : measureX + 20 + (chord.beatOffset / beatsPerMeasure) * (measureWidth - 36);
          const chordY = chordCoord ? chordCoord.y : canvasSystemStartY + 14;

          stream.drawText(
            chord.symbol,
            toPdfX(chordX),
            toPdfY(chordY),
            'F5',
            14 * scale,
            inkHex,
            'middle'
          );
        }
      }

      // 3d. Voice Tracks, Measure Headers, Notes, Beams, Dynamics, Breath Marks, Lyrics
      tracks.forEach((track, tIdx) => {
        const trackY = canvasSystemStartY + plan.chordLaneHeight + tIdx * plan.trackHeight;
        const lyricDecorations = computeTrackSystemLyricDecorations({
          track,
          startMeasureIdx,
          endMeasureIdx,
          noteCoordMap,
          slurTies,
          systemRightX,
          lyricFont: aesthetics.fonts.lyricFont,
          lyricOffsetY: aesthetics.metrics.lyricOffsetY,
        });

        // Track Part Label (S, A, T, B)
        stream.drawText(
          track.shortName,
          toPdfX(CANVAS_MARGIN_X + 18),
          toPdfY(trackY + 16),
          'F2',
          14 * scale,
          track.color || inkHex,
          'middle'
        );

        for (let mRelIdx = 0; mRelIdx < measuresInThisSystem; mRelIdx++) {
          const mIdx = startMeasureIdx + mRelIdx;
          const measure = track.measures[mIdx];
          if (!measure) continue;

          const measureLayout = smartLayout.measureMap.get(mIdx);
          const measureX = measureLayout
            ? measureLayout.x
            : systemStartX + mRelIdx * fallbackMeasureWidth;
          const measureWidth = measureLayout ? measureLayout.width : fallbackMeasureWidth;
          const measureTs = getEffectiveMeasureTimeSignature(tracks, mIdx, metadata);
          const midTimeSigChange = getMidScoreTimeSignatureChange(tracks, mIdx, metadata);
          const hasRepeatLeft = tracks.some((t) => t.measures[mIdx]?.barlineType === 'repeat-left');

          // Measure Number & Framed Rehearsal Mark on top track
          if (tIdx === 0) {
            stream.drawText(
              String(measure.measureNumber),
              toPdfX(measureX + 8),
              toPdfY(canvasSystemStartY + plan.chordLaneHeight - 5),
              'F2',
              11 * scale,
              measureNumHex,
              'start'
            );

            if (measure.rehearsalMark) {
              const markText = measure.rehearsalMark;
              const boxWidth = Math.max(20, markText.length * 7.5 + 12);
              const boxHeight = 17;
              const boxX = measureX + (measure.measureNumber > 9 ? 34 : 28);
              const boxY = canvasSystemStartY - 1;
              const pdfBoxBottomY = toPdfY(boxY + boxHeight);

              stream.fillAndStrokeRect(
                toPdfX(boxX),
                pdfBoxBottomY,
                boxWidth * scale,
                boxHeight * scale,
                paperBgHex,
                inkHex,
                Math.max(0.6, 1.2 * scale)
              );
              stream.drawText(
                markText,
                toPdfX(boxX + boxWidth / 2),
                toPdfY(boxY + 12.5),
                'F2',
                11 * scale,
                inkHex,
                'middle'
              );
            }
          }

          // Mid-Score Time Signature Change (e.g. 3/4, 4/4, 6/8)
          if (midTimeSigChange) {
            const tsX = measureX + (hasRepeatLeft ? 20 : 10);
            const tsCenterY = trackY + 9;
            stream.drawText(
              String(midTimeSigChange.beats),
              toPdfX(tsX),
              toPdfY(tsCenterY - 2),
              'F2',
              11 * scale,
              inkHex,
              'middle'
            );
            stream.drawLine(
              toPdfX(tsX - 5),
              toPdfY(tsCenterY + 0.5),
              toPdfX(tsX + 5),
              toPdfY(tsCenterY + 0.5),
              inkHex,
              Math.max(0.5, 1.0 * scale)
            );
            stream.drawText(
              String(midTimeSigChange.beatType),
              toPdfX(tsX),
              toPdfY(tsCenterY + 10.5),
              'F2',
              11 * scale,
              inkHex,
              'middle'
            );
          }

          // Beam Groups & Note Lookup
          const beamGroups = computePmlBeamGroups(measure.notes);
          const noteBeamInfoMap = new Map<string, { maxLevel: number; maxUpperOctave: number }>();
          beamGroups.forEach((grp) => {
            grp.notes.forEach((bn) => {
              noteBeamInfoMap.set(bn.id, {
                maxLevel: grp.maxBeamLevel,
                maxUpperOctave: grp.maxUpperOctave,
              });
            });
          });

          // Render Notes
          for (const note of measure.notes) {
            const noteCoord = noteCoordMap.get(`${track.id}_${mIdx}_${note.id}`);
            const noteX = noteCoord
              ? noteCoord.x
              : measureX + 20 + (note.offset / measureTs.beats) * (measureWidth - 36);
            const noteY = noteCoord ? noteCoord.y : trackY + 14;
            const hasUpperDot = note.octave > 0;
            const hasLowerDot = note.octave < 0;
            const beamInfo = noteBeamInfoMap.get(note.id);
            const formattedSyllable = formatDisplaySyllable(note.syllable);

            if (note.isExtensionDot) {
              stream.fillCircle(toPdfX(noteX), toPdfY(noteY - 4), 3 * scale, inkHex);
            } else {
              // Numeral Glyph (1-7 or 0)
              stream.drawText(
                String(note.numeral),
                toPdfX(noteX),
                toPdfY(noteY + aesthetics.metrics.numeralBaselineOffset),
                'F2',
                aesthetics.metrics.numeralFontSize * scale,
                inkHex,
                'middle'
              );

              // Sharp Chromatic Diagonal Stroke
              if (note.accidental === 'sharp' && note.numeral !== 0) {
                stream.drawLine(
                  toPdfX(noteX + aesthetics.metrics.slashStartXOffset),
                  toPdfY(noteY + aesthetics.metrics.slashStartYOffset),
                  toPdfX(noteX + aesthetics.metrics.slashEndXOffset),
                  toPdfY(noteY + aesthetics.metrics.slashEndYOffset),
                  inkHex,
                  Math.max(0.7, aesthetics.metrics.slashStrokeWidth * scale),
                  1
                );
              }

              // Flat Chromatic Diagonal Stroke
              if (note.accidental === 'flat' && note.numeral !== 0) {
                stream.drawLine(
                  toPdfX(noteX - aesthetics.metrics.slashStartXOffset),
                  toPdfY(noteY + aesthetics.metrics.slashStartYOffset),
                  toPdfX(noteX - aesthetics.metrics.slashEndXOffset),
                  toPdfY(noteY + aesthetics.metrics.slashEndYOffset),
                  inkHex,
                  Math.max(0.7, aesthetics.metrics.slashStrokeWidth * scale),
                  1
                );
              }

              // Upper Octave Dots (1 or 2)
              if (hasUpperDot) {
                stream.fillCircle(
                  toPdfX(noteX),
                  toPdfY(noteY - aesthetics.metrics.upperDotOffsetY),
                  aesthetics.metrics.dotRadius * scale,
                  inkHex
                );
                if (note.octave >= 2) {
                  stream.fillCircle(
                    toPdfX(noteX),
                    toPdfY(noteY - aesthetics.metrics.upperDot2ndOffsetY),
                    aesthetics.metrics.dotRadius * scale,
                    inkHex
                  );
                }
              }

              // Lower Octave Dots (1 or 2)
              if (hasLowerDot) {
                stream.fillCircle(
                  toPdfX(noteX),
                  toPdfY(noteY + aesthetics.metrics.lowerDotOffsetY),
                  aesthetics.metrics.dotRadius * scale,
                  inkHex
                );
                if (note.octave <= -2) {
                  stream.fillCircle(
                    toPdfX(noteX),
                    toPdfY(noteY + aesthetics.metrics.lowerDot2ndOffsetY),
                    aesthetics.metrics.dotRadius * scale,
                    inkHex
                  );
                }
              }
            }

            // Choral Dynamic Marking (pp, p, mp, mf, f, ff, sfz)
            if (note.dynamic) {
              const dynY = computeDynamicY(
                noteY,
                Math.max(hasUpperDot ? note.octave : 0, beamInfo?.maxUpperOctave || 0),
                beamInfo?.maxLevel || 0,
                aesthetics.metrics
              );
              stream.drawText(
                note.dynamic,
                toPdfX(noteX),
                toPdfY(dynY),
                'F4',
                12 * scale,
                inkHex,
                'middle'
              );
            }

            // Choral Breath Mark (Koma Napas) — Native Cubic Bezier
            if (note.breathMark) {
              stream.drawCubicBezier(
                toPdfX(noteX + 9.5),
                toPdfY(noteY - 14.5),
                toPdfX(noteX + 11.4),
                toPdfY(noteY - 14.5),
                toPdfX(noteX + 11.2),
                toPdfY(noteY - 10.6),
                toPdfX(noteX + 8.6),
                toPdfY(noteY - 8.8),
                inkHex,
                Math.max(0.65, 1.5 * scale),
                1
              );
            }

            // Lyric Syllable
            if (formattedSyllable.displayText) {
              stream.drawText(
                formattedSyllable.displayText,
                toPdfX(noteX),
                toPdfY(noteY + aesthetics.metrics.lyricOffsetY),
                'F1',
                13 * scale,
                inkHex,
                'middle'
              );
            }
          }

          // Multi-Level PML Rhythm Beams
          for (const group of beamGroups) {
            const primaryBeamY = computeBeamPrimaryY(
              trackY + 14,
              group.maxUpperOctave,
              aesthetics.metrics
            );
            for (const seg of group.segments) {
              const startCoord = noteCoordMap.get(`${track.id}_${mIdx}_${seg.startNoteId}`);
              const endCoord = noteCoordMap.get(`${track.id}_${mIdx}_${seg.endNoteId}`);
              const startNoteObj = measure.notes[seg.startIndex];
              const endNoteObj = measure.notes[seg.endIndex];

              const startX = startCoord
                ? startCoord.x
                : measureX + 20 + ((startNoteObj?.offset ?? 0) / measureTs.beats) * (measureWidth - 36);
              const endX = endCoord
                ? endCoord.x
                : measureX + 20 + ((endNoteObj?.offset ?? 0) / measureTs.beats) * (measureWidth - 36);

              let x1 = startX - 5.5;
              let x2 = endX + 5.5;
              if (seg.stub === 'single') {
                x1 = startX - 6;
                x2 = startX + 6;
              } else if (seg.stub === 'right') {
                x1 = startX - 5;
                x2 = startX + 7;
              } else if (seg.stub === 'left') {
                x1 = startX - 7;
                x2 = startX + 5;
              }

              const segY = primaryBeamY - (seg.level - 1) * 4;
              const strokeWidth =
                seg.level === 1
                  ? aesthetics.metrics.beamStrokeWidth
                  : Math.max(1.25, aesthetics.metrics.beamStrokeWidth - 0.25);

              stream.drawLine(
                toPdfX(x1),
                toPdfY(segY),
                toPdfX(x2),
                toPdfY(segY),
                inkHex,
                Math.max(0.65, strokeWidth * scale),
                2
              );
            }
          }
        }

        // Centered Inter-Syllable Lyric Hyphens
        for (const hy of lyricDecorations.hyphens) {
          stream.drawText('-', toPdfX(hy.x), toPdfY(hy.y), 'F1', 13 * scale, inkHex, 'middle');
        }

        // Baseline Melisma Extender Lines
        for (const mel of lyricDecorations.melismas) {
          stream.drawLine(
            toPdfX(mel.x1),
            toPdfY(mel.y),
            toPdfX(mel.x2),
            toPdfY(mel.y),
            inkHex,
            Math.max(0.5, 1.0 * scale)
          );
        }
      });

      // 3e. Connected SATB System Barlines & Repeat Signs
      for (let mRelIdx = 0; mRelIdx < measuresInThisSystem; mRelIdx++) {
        const mIdx = startMeasureIdx + mRelIdx;
        const measureLayout = smartLayout.measureMap.get(mIdx);
        const measureX = measureLayout
          ? measureLayout.x
          : systemStartX + mRelIdx * fallbackMeasureWidth;
        const measureWidth = measureLayout ? measureLayout.width : fallbackMeasureWidth;
        const rightX = measureX + measureWidth;

        const currentBarline = tracks[0]?.measures[mIdx]?.barlineType || 'single';
        const nextInSysHasRepeatLeft =
          mRelIdx + 1 < measuresInThisSystem &&
          tracks[0]?.measures[mIdx + 1]?.barlineType === 'repeat-left';

        // Opening Repeat Sign (||:)
        if (currentBarline === 'repeat-left') {
          stream.drawLine(
            toPdfX(measureX + 1.5),
            toPdfY(systemBarTopY),
            toPdfX(measureX + 1.5),
            toPdfY(systemBarBottomY),
            inkHex,
            Math.max(1.3, 3.2 * scale)
          );
          stream.drawLine(
            toPdfX(measureX + 6),
            toPdfY(systemBarTopY),
            toPdfX(measureX + 6),
            toPdfY(systemBarBottomY),
            inkHex,
            Math.max(0.55, 1.2 * scale)
          );
          tracks.forEach((_, trIdx) => {
            const trY = canvasSystemStartY + plan.chordLaneHeight + trIdx * plan.trackHeight;
            stream.fillCircle(toPdfX(measureX + 10.5), toPdfY(trY + 4), 1.9 * scale, inkHex);
            stream.fillCircle(toPdfX(measureX + 10.5), toPdfY(trY + 12), 1.9 * scale, inkHex);
          });
        }

        // Right Edge Barlines
        if (currentBarline === 'repeat-right') {
          tracks.forEach((_, trIdx) => {
            const trY = canvasSystemStartY + plan.chordLaneHeight + trIdx * plan.trackHeight;
            stream.fillCircle(toPdfX(rightX - 10.5), toPdfY(trY + 4), 1.9 * scale, inkHex);
            stream.fillCircle(toPdfX(rightX - 10.5), toPdfY(trY + 12), 1.9 * scale, inkHex);
          });
          stream.drawLine(
            toPdfX(rightX - 6),
            toPdfY(systemBarTopY),
            toPdfX(rightX - 6),
            toPdfY(systemBarBottomY),
            inkHex,
            Math.max(0.55, 1.2 * scale)
          );
          stream.drawLine(
            toPdfX(rightX - 1.5),
            toPdfY(systemBarTopY),
            toPdfX(rightX - 1.5),
            toPdfY(systemBarBottomY),
            inkHex,
            Math.max(1.3, 3.2 * scale)
          );
        } else if (currentBarline === 'final') {
          stream.drawLine(
            toPdfX(rightX - 5.5),
            toPdfY(systemBarTopY),
            toPdfX(rightX - 5.5),
            toPdfY(systemBarBottomY),
            inkHex,
            Math.max(0.55, 1.2 * scale)
          );
          stream.drawLine(
            toPdfX(rightX - 1.5),
            toPdfY(systemBarTopY),
            toPdfX(rightX - 1.5),
            toPdfY(systemBarBottomY),
            inkHex,
            Math.max(1.4, 3.4 * scale)
          );
        } else if (currentBarline === 'double') {
          stream.drawLine(
            toPdfX(rightX - 4),
            toPdfY(systemBarTopY),
            toPdfX(rightX - 4),
            toPdfY(systemBarBottomY),
            inkHex,
            Math.max(0.55, 1.2 * scale)
          );
          stream.drawLine(
            toPdfX(rightX),
            toPdfY(systemBarTopY),
            toPdfX(rightX),
            toPdfY(systemBarBottomY),
            inkHex,
            Math.max(0.55, 1.2 * scale)
          );
        } else if (!nextInSysHasRepeatLeft) {
          stream.drawLine(
            toPdfX(rightX),
            toPdfY(systemBarTopY),
            toPdfX(rightX),
            toPdfY(systemBarBottomY),
            inkHex,
            Math.max(0.55, 1.2 * scale)
          );
        }
      }

      // 3f. Same-System & Cross-System Split Slurs / Ties (Exact Quadratic -> Cubic Bezier)
      for (const slur of slurTies) {
        const trackIdxForSlur = tracks.findIndex((t) => t.id === slur.trackId);
        const trackBaselineY =
          trackIdxForSlur >= 0
            ? canvasSystemStartY + plan.chordLaneHeight + trackIdxForSlur * plan.trackHeight + 14
            : null;

        const segment = computeSlurSegmentForSystem({
          slur,
          startMeasureIdx,
          endMeasureIdx,
          noteCoordMap,
          trackBaselineY,
          systemStartX,
          systemRightX,
        });
        if (!segment) continue;

        stream.drawQuadraticBezier(
          toPdfX(segment.xStart),
          toPdfY(segment.yStart),
          toPdfX(segment.midX),
          toPdfY(segment.midY),
          toPdfX(segment.xEnd),
          toPdfY(segment.yEnd),
          inkHex,
          Math.max(0.75, (slur.thickness || 1.8) * scale),
          1
        );
      }
    });

    // 4. Optional Page Numbering Footer ("Hal. X / Y")
    if (options.includePageNumbers) {
      const footerText = `Hal. ${page.pageNumber} / ${plan.totalPages}`;
      stream.drawText(
        footerText,
        paper.widthPt / 2,
        20,
        'F6',
        8.5,
        measureNumHex,
        'middle'
      );
    }

    pageStreams.push(stream.toString());
  }

  const bytes = assemblePdf14Binary({
    pageStreams,
    paper,
    fontPalette,
    title: metadata.title || 'Partitur Prier',
    author: metadata.composer || 'Prier Studio',
  });

  return {
    bytes,
    pageCount: plan.totalPages,
    paper,
    plan,
  };
}

export function generateVectorScorePdf(
  score: ScoreData,
  partialOptions?: Partial<PdfExportOptions>
): Uint8Array {
  return generateVectorScorePdfDocument(score, partialOptions).bytes;
}
