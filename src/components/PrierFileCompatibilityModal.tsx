import React, { useEffect } from 'react';
import { X, ArrowUpCircle, AlertTriangle, ShieldAlert, Check } from 'lucide-react';
import { PrierFileInspectionResult } from '../utils/prierFileFormat';

interface PrierFileCompatibilityModalProps {
  inspection: PrierFileInspectionResult | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export const PrierFileCompatibilityModal: React.FC<PrierFileCompatibilityModalProps> = ({
  inspection,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!inspection) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspection, onCancel]);

  if (!inspection) return null;

  const isUpgrade = inspection.status === 'needs-upgrade';
  const isNewer = inspection.status === 'newer-schema';
  const isChecksumOnly = inspection.status === 'checksum-mismatch';
  const hasChecksumMismatch = inspection.checksumStatus === 'mismatch';

  const sourceVersionLabel =
    inspection.sourceSchemaVersion === 0
      ? 'v0 (Pra-Amplop)'
      : `v${inspection.sourceSchemaVersion ?? '?'}`;
  const targetVersionLabel = `v${inspection.targetSchemaVersion}`;

  const title = isUpgrade
    ? 'Upgrade Format Berkas .prier'
    : isNewer
      ? 'Berkas dari Versi Prier Lebih Baru'
      : 'Peringatan Integritas Berkas .prier';

  const description = isUpgrade
    ? 'Berkas ini menggunakan struktur versi lama. Prier dapat memperbaruinya secara aman sebelum dibuka di editor.'
    : isNewer
      ? 'Berkas ini dibuat oleh versi Prier yang lebih baru. Anda tetap dapat membukanya secara aman dan seluruh data asing akan dipertahankan saat disimpan ulang.'
      : 'Sidik integritas SHA-256 tidak cocok dengan isi partitur. Berkas mungkin pernah diubah manual atau mengalami perubahan sebagian.';

  const confirmLabel = isUpgrade
    ? 'Upgrade & Buka di Editor'
    : isNewer
      ? 'Buka Aman (Pertahankan Data Asing)'
      : 'Buka dengan Pemulihan Aman';

  const visibleUnknownPaths = inspection.unknownFieldPaths.slice(0, 6);
  const remainingUnknownCount = Math.max(
    0,
    inspection.unknownFieldPaths.length - visibleUnknownPaths.length
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="prier-compat-modal-title"
        className="w-full max-w-lg rounded-lg border border-[#DCD9D0] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 py-4 border-b border-[#E7E4DC] dark:border-[#2C2C32]">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`mt-0.5 w-8 h-8 rounded flex items-center justify-center shrink-0 ${
                isUpgrade
                  ? 'bg-[#E6EEF5] dark:bg-[#1A293B] text-[#1E4E79] dark:text-[#60A5FA]'
                  : 'bg-[#FEF3C7] dark:bg-[#332710] text-[#B45309] dark:text-[#FBBF24]'
              }`}
            >
              {isUpgrade ? (
                <ArrowUpCircle className="w-4 h-4" />
              ) : isChecksumOnly ? (
                <ShieldAlert className="w-4 h-4" />
              ) : (
                <AlertTriangle className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="prier-compat-modal-title"
                className="font-serif text-base font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5]"
              >
                {title}
              </h2>
              <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] mt-0.5 leading-relaxed">
                {description}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup dialog kompatibilitas berkas"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-4 space-y-4">
          {/* File & Schema Metadata Summary (Zero-Pill Unboxed Spec) */}
          <div className="rounded-md border border-[#E7E4DC] dark:border-[#2C2C32] bg-white dark:bg-[#141418] px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                {inspection.scoreTitle || inspection.fileName}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#57534E] dark:text-[#A1A1AA] shrink-0">
                {inspection.fileName}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-[#57534E] dark:text-[#A1A1AA]">
              <span>
                Skema {sourceVersionLabel} → {targetVersionLabel}
              </span>
              {inspection.sourceAppVersion && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Prier {inspection.sourceAppVersion}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>
                Integritas{' '}
                {inspection.checksumStatus === 'valid'
                  ? 'SHA-256 Valid'
                  : inspection.checksumStatus === 'mismatch'
                    ? 'Tidak Cocok'
                    : 'Belum Tersedia'}
              </span>
            </div>
          </div>

          {/* Planned Migration Steps (for older files) */}
          {isUpgrade && inspection.plannedMigrations.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Langkah Migrasi yang Akan Diterapkan
              </div>
              <ol className="space-y-2">
                {inspection.plannedMigrations.map((step) => (
                  <li
                    key={`${step.fromVersion}-${step.toVersion}`}
                    className="rounded-md border border-[#E7E4DC] dark:border-[#2C2C32] bg-white dark:bg-[#16161A] px-3.5 py-2.5 text-xs"
                  >
                    <div className="font-mono text-[11px] tabular-nums font-semibold text-[#1E4E79] dark:text-[#60A5FA]">
                      v{step.fromVersion} → v{step.toVersion}
                    </div>
                    <p className="text-[#44403C] dark:text-[#D4D4D8] mt-0.5 leading-relaxed">
                      {step.summary}
                    </p>
                  </li>
                ))}
              </ol>
              <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                Berkas asli di perangkat Anda tidak diubah. Simpan ulang melalui menu Ekspor jika Anda ingin menulis salinan berformat Prier {targetVersionLabel}.
              </p>
            </div>
          )}

          {/* Forward Compatibility Preserved Foreign Fields */}
          {isNewer && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Pelestarian Data Versi Lebih Baru
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#57534E] dark:text-[#A1A1AA]">
                  {inspection.unknownFieldPaths.length} properti asing
                </span>
              </div>
              {visibleUnknownPaths.length > 0 ? (
                <div className="rounded-md border border-[#E7E4DC] dark:border-[#2C2C32] bg-white dark:bg-[#16161A] px-3.5 py-2.5 space-y-1">
                  {visibleUnknownPaths.map((fieldPath) => (
                    <div
                      key={fieldPath}
                      className="font-mono text-[11px] text-[#44403C] dark:text-[#D4D4D8] truncate"
                    >
                      {fieldPath}
                    </div>
                  ))}
                  {remainingUnknownCount > 0 && (
                    <div className="font-mono text-[11px] tabular-nums text-[#78716C] dark:text-[#9CA3AF] pt-0.5">
                      +{remainingUnknownCount} properti lainnya tetap dilindungi
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] leading-relaxed">
                  Tidak ditemukan properti asing tambahan, namun fitur khusus skema {sourceVersionLabel} mungkin belum tampil pada versi Prier ini.
                </p>
              )}
            </div>
          )}

          {/* Integrity Mismatch Details */}
          {hasChecksumMismatch && (
            <div
              role="alert"
              className="rounded-md border border-[#FDE68A] dark:border-[#5C4716] bg-[#FEFCE8] dark:bg-[#2A2210] px-3.5 py-2.5 space-y-1 text-xs text-[#854D0E] dark:text-[#FDE68A]"
            >
              <div className="font-semibold">Sidik SHA-256 tidak cocok</div>
              <div className="font-mono text-[11px] tabular-nums space-y-0.5">
                {inspection.expectedDigest && (
                  <div>Tercatat: {inspection.expectedDigest.slice(0, 16)}…</div>
                )}
                {inspection.actualDigest && (
                  <div>Terhitung: {inspection.actualDigest.slice(0, 16)}…</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-[#E7E4DC] dark:border-[#2C2C32] bg-[#F5F3EE]/80 dark:bg-[#151519]">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-1.5 text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#FAF9F6] dark:text-[#18181B] bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
