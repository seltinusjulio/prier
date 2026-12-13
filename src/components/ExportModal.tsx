import React, { useMemo, useState } from 'react';
import { ScoreData } from '../types/music';
import { exportToMusicXML } from '../utils/musicxml';
import { exportToOpenUtauUstx, exportToDiffSingerDs } from '../utils/vocalExporter';
import {
  isTauriRuntime,
  saveBinaryFile,
  saveTextFile,
  triggerBrowserBinaryDownload,
  triggerBrowserDownload,
} from '../utils/fileBridge';
import {
  computePdfPaginationPlan,
  DEFAULT_PDF_EXPORT_OPTIONS,
  generateVectorScorePdfDocument,
  PDF_PAPER_SPECS,
  PdfPaperBackground,
  PdfPaperSize,
} from '../utils/pdfVectorExporter';
import {
  CURRENT_PRIER_SCHEMA_VERSION,
  PrierCompatibilityContext,
  serializePrierFile,
} from '../utils/prierFileFormat';
import {
  X,
  FileText,
  Printer,
  Code,
  FileCode,
  Check,
  ArrowRight,
  Mic,
  FileDown,
} from 'lucide-react';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  score: ScoreData;
  compatibility?: PrierCompatibilityContext | null;
  svgElement?: SVGSVGElement | null;
  getSvgElement?: () => SVGSVGElement | null;
}

const PAPER_SIZE_ORDER: PdfPaperSize[] = ['a4', 'f4', 'letter'];

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  score,
  compatibility,
  svgElement,
  getSvgElement,
}) => {
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);
  const [pdfPaperSize, setPdfPaperSize] = useState<PdfPaperSize>(
    DEFAULT_PDF_EXPORT_OPTIONS.paperSize
  );
  const [pdfBackground, setPdfBackground] = useState<PdfPaperBackground>(
    DEFAULT_PDF_EXPORT_OPTIONS.paperBackground
  );
  const [includePageNumbers, setIncludePageNumbers] = useState<boolean>(
    DEFAULT_PDF_EXPORT_OPTIONS.includePageNumbers
  );

  const pdfPlan = useMemo(
    () =>
      computePdfPaginationPlan(score, {
        paperSize: pdfPaperSize,
        paperBackground: pdfBackground,
        includePageNumbers,
      }),
    [score, pdfPaperSize, pdfBackground, includePageNumbers]
  );

  if (!isOpen) return null;

  const showSuccessFeedback = (msg: string) => {
    setDownloadSuccess(msg);
    setTimeout(() => setDownloadSuccess(null), 3000);
  };

  const slugTitle = (score.metadata.title || 'partitur').toLowerCase().replace(/\s+/g, '_');

  const dispatchSave = (
    fileName: string,
    content: string,
    mimeType: string,
    filterName: string,
    extensions: string[],
    successMsg: string
  ) => {
    if (!isTauriRuntime()) {
      triggerBrowserDownload(fileName, content, mimeType);
      showSuccessFeedback(successMsg);
      return;
    }

    void saveTextFile({
      defaultFileName: fileName,
      content,
      mimeType,
      filterName,
      extensions,
    })
      .then((status) => {
        if (status === 'saved') {
          showSuccessFeedback(successMsg);
        }
      })
      .catch(() => {
        showSuccessFeedback('Gagal menyimpan berkas ke komputer.');
      });
  };

  const dispatchBinarySave = (
    fileName: string,
    content: Uint8Array,
    mimeType: string,
    filterName: string,
    extensions: string[],
    successMsg: string
  ) => {
    if (!isTauriRuntime()) {
      triggerBrowserBinaryDownload(fileName, content, mimeType);
      showSuccessFeedback(successMsg);
      return;
    }

    void saveBinaryFile({
      defaultFileName: fileName,
      content,
      mimeType,
      filterName,
      extensions,
    })
      .then((status) => {
        if (status === 'saved') {
          showSuccessFeedback(successMsg);
        }
      })
      .catch(() => {
        showSuccessFeedback('Gagal menyimpan berkas PDF ke komputer.');
      });
  };

  // Direct Pure-Vector PDF Export (.pdf)
  const handleExportVectorPDF = () => {
    const doc = generateVectorScorePdfDocument(score, {
      paperSize: pdfPaperSize,
      paperBackground: pdfBackground,
      includePageNumbers,
    });
    const paperSuffix = doc.paper.id;
    dispatchBinarySave(
      `${slugTitle}_${paperSuffix}.pdf`,
      doc.bytes,
      'application/pdf',
      'Dokumen PDF Vektor',
      ['pdf'],
      `PDF vektor (${doc.paper.shortLabel}, ${doc.pageCount} halaman) berhasil diunduh!`
    );
  };

  // 1. Download MusicXML
  const handleExportMusicXML = () => {
    const xml = exportToMusicXML(score);
    dispatchSave(
      `${slugTitle}_satb.musicxml`,
      xml,
      'application/vnd.recordare.musicxml+xml;charset=utf-8',
      'MusicXML',
      ['musicxml', 'xml'],
      'MusicXML berhasil diunduh!'
    );
  };

  // 2. Download SVG Vector
  const handleExportSVG = () => {
    const targetSvg = getSvgElement ? getSvgElement() : (svgElement ?? null);
    if (!targetSvg) {
      showSuccessFeedback('Elemen grafik partitur belum siap.');
      return;
    }
    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(targetSvg);

    if (!source.match(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)) {
      source = source.replace(/^<svg/, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    if (!source.match(/^<svg[^>]+xmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink"/)) {
      source = source.replace(/^<svg/, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
    }

    dispatchSave(
      `${slugTitle}_not_angka.svg`,
      source,
      'image/svg+xml;charset=utf-8',
      'Vektor SVG',
      ['svg'],
      'Vektor SVG berhasil diunduh!'
    );
  };

  // 3. Browser Print Dialog
  const handlePrintPDF = () => {
    window.print();
  };

  // 4. Save Versioned .prier Project Envelope (Schema v1 + SHA-256 + Preserved Foreign Fields)
  const handleExportProjectJSON = () => {
    const prierPayload = serializePrierFile(score, compatibility);
    dispatchSave(
      `${slugTitle}.prier`,
      prierPayload,
      'application/json',
      'Proyek Prier',
      ['prier', 'json'],
      'Proyek .prier berhasil diunduh!'
    );
  };

  // 5. Export OpenUTAU (.ustx) for Offline Human Singing Voice Rendering
  const handleExportOpenUtau = () => {
    const ustx = exportToOpenUtauUstx(score);
    dispatchSave(
      `${slugTitle}_satb.ustx`,
      ustx,
      'application/x-yaml;charset=utf-8',
      'Proyek OpenUTAU',
      ['ustx'],
      'Proyek vokal OpenUTAU (.ustx) berhasil diunduh!'
    );
  };

  // 6. Export DiffSinger (.ds) Score JSON for Offline ONNX Inference
  const handleExportDiffSinger = () => {
    const ds = exportToDiffSingerDs(score);
    dispatchSave(
      `${slugTitle}_diffsinger.ds`,
      ds,
      'application/json;charset=utf-8',
      'Skor DiffSinger',
      ['ds', 'json'],
      'Skor vokal DiffSinger (.ds) berhasil diunduh!'
    );
  };

  const options = [
    {
      title: 'Cetak Langsung (Dialog Browser)',
      meta: 'Printer Fisik',
      desc: 'Buka dialog cetak sistem browser langsung ke printer fisik tanpa menyimpan berkas terlebih dahulu.',
      icon: Printer,
      onClick: handlePrintPDF,
    },
    {
      title: 'Grafik Vektor SVG (.svg)',
      meta: 'Resolusi Tak Terbatas',
      desc: 'Kualitas ukir murni tajam untuk percetakan buku paduan suara, tata letak Adobe InDesign, atau proyektor gereja.',
      icon: Code,
      onClick: handleExportSVG,
    },
    {
      title: 'MusicXML 3.1 (.musicxml)',
      meta: 'Kompatibel MuseScore & Sibelius',
      desc: 'Format standar industri. Buka dan edit partitur SATB ini langsung di MuseScore 4, Finale, atau Sibelius.',
      icon: FileCode,
      onClick: handleExportMusicXML,
    },
    {
      title: 'Proyek Vokal OpenUTAU (.ustx)',
      meta: 'Suara Manusia Offline (SATB)',
      desc: 'Format YAML 1.2 OpenUTAU lengkap dengan 4 suara SATB, nada MIDI, tempo, suku kata, dan melisma.',
      icon: Mic,
      onClick: handleExportOpenUtau,
    },
    {
      title: 'Skor DiffSinger ONNX (.ds)',
      meta: 'Pipeline Sintesis Vokal AI Lokal',
      desc: 'Rangkaian fonem, nada, dan durasi siap-render untuk mesin DiffSinger/dsinfer 100% offline.',
      icon: Mic,
      onClick: handleExportDiffSinger,
    },
    {
      title: 'Simpan Cadangan Proyek (.prier)',
      meta: `Skema v${CURRENT_PRIER_SCHEMA_VERSION} · SHA-256`,
      desc:
        compatibility?.openedFromNewerSchema && compatibility.unknownFieldPaths.length > 0
          ? `Simpan partitur dalam amplop Prier v${CURRENT_PRIER_SCHEMA_VERSION} dengan sidik integritas SHA-256 (${compatibility.unknownFieldPaths.length} properti versi lebih baru ikut dipertahankan).`
          : 'Simpan seluruh data notasi, lirik, partitur SATB, dan pengaturan dalam amplop berversi dengan sidik integritas SHA-256.',
      icon: FileText,
      onClick: handleExportProjectJSON,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-4">
      <div className="bg-white dark:bg-[#1C1C21] border border-[#D6D3CB] dark:border-[#2E2E36] rounded-lg shadow-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden text-[#18181B] dark:text-[#F4F4F5]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A] shrink-0">
          <div>
            <h2 className="font-serif text-base font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
              Ekspor & Publikasi Partitur
            </h2>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
              Render PDF vektor langsung, cetak, atau ekspor ke format aplikasi lain
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog ekspor"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Toast */}
        {downloadSuccess && (
          <div
            role="status"
            aria-live="polite"
            className="mx-6 mt-4 px-3 py-2 bg-[#F0FDF4] dark:bg-[#11261B] border border-[#BBF7D0] dark:border-[#14532D] text-[#166534] dark:text-[#86EFAC] rounded text-xs flex items-center gap-2 shrink-0"
          >
            <Check className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0" />
            <span>{downloadSuccess}</span>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Primary Card: Direct Pure-Vector PDF Export */}
          <section
            aria-label="Pengaturan Ekspor PDF Vektor Langsung"
            className="border border-[#CFCBC0] dark:border-[#34343E] rounded-md bg-[#FAF9F6] dark:bg-[#18181E] p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <FileDown className="w-4 h-4 text-[#1E4E79] dark:text-[#60A5FA] mt-0.5 shrink-0" />
                <div>
                  <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                    Ekspor PDF Vektor Langsung (.pdf)
                  </h3>
                  <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                    Render vektor PDF 1.4 murni multi-halaman secara langsung tanpa dialog print browser — tajam di semua zoom.
                  </p>
                </div>
              </div>
              <span
                data-testid="pdf-page-estimate"
                className="text-[11px] font-mono tabular-nums text-[#44403C] dark:text-[#D4D4D8] whitespace-nowrap shrink-0"
              >
                {pdfPlan.totalPages} halaman · {pdfPlan.paper.shortLabel}
              </span>
            </div>

            {/* Compact 2-Column Settings Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {/* Paper Size Selector */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA]">
                  Ukuran Kertas ({pdfPlan.paper.dimensionsLabel})
                </span>
                <div
                  role="group"
                  aria-label="Ukuran Kertas PDF"
                  className="grid grid-cols-3 border border-[#D6D3C9] dark:border-[#34343C] rounded overflow-hidden divide-x divide-[#D6D3C9] dark:divide-[#34343C]"
                >
                  {PAPER_SIZE_ORDER.map((sizeKey) => {
                    const spec = PDF_PAPER_SPECS[sizeKey];
                    const isActive = pdfPaperSize === sizeKey;
                    return (
                      <button
                        key={sizeKey}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => setPdfPaperSize(sizeKey)}
                        className={`px-2 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4E79] ${
                          isActive
                            ? 'bg-[#1E4E79] text-white'
                            : 'bg-white dark:bg-[#222228] text-[#44403C] dark:text-[#D4D4D8] hover:bg-[#F3F1EB] dark:hover:bg-[#2A2A32]'
                        }`}
                      >
                        {spec.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Paper Tone Selector */}
              <div className="space-y-1.5">
                <span className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA]">
                  Latar Kertas
                </span>
                <div
                  role="group"
                  aria-label="Latar Kertas PDF"
                  className="grid grid-cols-2 border border-[#D6D3C9] dark:border-[#34343C] rounded overflow-hidden divide-x divide-[#D6D3C9] dark:divide-[#34343C]"
                >
                  <button
                    type="button"
                    aria-pressed={pdfBackground === 'white'}
                    onClick={() => setPdfBackground('white')}
                    className={`px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4E79] ${
                      pdfBackground === 'white'
                        ? 'bg-[#1E4E79] text-white'
                        : 'bg-white dark:bg-[#222228] text-[#44403C] dark:text-[#D4D4D8] hover:bg-[#F3F1EB] dark:hover:bg-[#2A2A32]'
                    }`}
                  >
                    Putih Bersih
                  </button>
                  <button
                    type="button"
                    aria-pressed={pdfBackground === 'archival'}
                    onClick={() => setPdfBackground('archival')}
                    className={`px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4E79] ${
                      pdfBackground === 'archival'
                        ? 'bg-[#1E4E79] text-white'
                        : 'bg-white dark:bg-[#222228] text-[#44403C] dark:text-[#D4D4D8] hover:bg-[#F3F1EB] dark:hover:bg-[#2A2A32]'
                    }`}
                  >
                    Warna Arsip
                  </button>
                </div>
              </div>
            </div>

            {/* Footer Action Bar inside PDF Card */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E7E4DC] dark:border-[#2C2C34]">
              <label className="inline-flex items-center gap-2 text-[11px] text-[#44403C] dark:text-[#D4D4D8] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includePageNumbers}
                  onChange={(e) => setIncludePageNumbers(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-[#C7C3B8] dark:border-[#3F3F46] accent-[#1E4E79] cursor-pointer"
                />
                <span className="tabular-nums">
                  Nomor halaman (Hal. 1 / {pdfPlan.totalPages})
                </span>
              </label>

              <button
                type="button"
                onClick={handleExportVectorPDF}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-[#1E4E79] hover:bg-[#163B5C] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4E79] focus-visible:ring-offset-1"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Unduh PDF (.pdf)</span>
              </button>
            </div>
          </section>

          {/* Other Export Formats — Hairline Rows, Zero Rainbow Badges */}
          <div className="border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md divide-y divide-[#ECEAE3] dark:divide-[#26262C] overflow-hidden">
            {options.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.title}
                  type="button"
                  onClick={opt.onClick}
                  className="w-full flex items-start gap-3.5 px-4 py-3 bg-white dark:bg-[#1F1F24] hover:bg-[#FAF9F6] dark:hover:bg-[#27272E] text-left transition-colors group cursor-pointer"
                >
                  <Icon className="w-4 h-4 text-[#57534E] dark:text-[#A1A1AA] group-hover:text-[#1E4E79] dark:group-hover:text-[#60A5FA] mt-0.5 flex-shrink-0 transition-colors" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">{opt.title}</span>
                      <span className="text-[11px] font-mono text-[#78716C] dark:text-[#9CA3AF]">{opt.meta}</span>
                    </div>
                    <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                      {opt.desc}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#A8A29E] dark:text-[#71717A] group-hover:text-[#18181B] dark:group-hover:text-[#F4F4F5] mt-1 flex-shrink-0 transition-colors" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] text-xs font-medium transition-colors cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

