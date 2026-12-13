import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { PrierFileCompatibilityModal } from '../PrierFileCompatibilityModal';
import { PrierFileInspectionResult } from '../../utils/prierFileFormat';

const BASE_UPGRADE_INSPECTION: PrierFileInspectionResult = {
  status: 'needs-upgrade',
  fileName: 'lagu_lama.prier',
  sourceSchemaVersion: 0,
  targetSchemaVersion: 1,
  sourceAppVersion: null,
  minCompatibleAppVersion: null,
  plannedMigrations: [
    {
      fromVersion: 0,
      toVersion: 1,
      summary: 'Membungkus partitur pra-amplop ke format Prier v1 dan menambahkan sidik integritas SHA-256.',
    },
  ],
  unknownFieldPaths: [],
  checksumStatus: 'absent',
  scoreTitle: 'Indonesia Raya',
};

describe('PrierFileCompatibilityModal', () => {
  it('returns null when inspection is null', () => {
    const { container } = render(
      <PrierFileCompatibilityModal inspection={null} onConfirm={vi.fn()} onCancel={vi.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders upgrade confirmation dialog, triggers confirm, cancel button, Escape key, and backdrop click', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <PrierFileCompatibilityModal
        inspection={BASE_UPGRADE_INSPECTION}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Upgrade Format Berkas .prier')).toBeInTheDocument();
    expect(screen.getByText(/Skema v0 \(Pra-Amplop\) → v1/)).toBeInTheDocument();
    expect(screen.getByText('v0 → v1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Upgrade & Buka di Editor/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Tutup dialog kompatibilitas berkas' }));
    expect(onCancel).toHaveBeenCalledTimes(3);
  });

  it('renders forward-compatibility warning with preserved foreign field list and overflow count', () => {
    const onConfirm = vi.fn();
    const newerInspection: PrierFileInspectionResult = {
      status: 'newer-schema',
      fileName: 'future.prier',
      sourceSchemaVersion: 3,
      targetSchemaVersion: 1,
      sourceAppVersion: '2.4.0',
      minCompatibleAppVersion: '2.0.0',
      plannedMigrations: [],
      unknownFieldPaths: [
        'extensions.dynamics',
        'score.tempoCurve',
        'metadata.publisherId',
        'tracks[soprano].pan',
        'measures[m1].coda',
        'notes[n1].breathMark',
        'notes[n2].vibrato',
        'notes[n3].articulation',
      ],
      checksumStatus: 'valid',
      scoreTitle: 'Simfoni Nusantara',
    };

    render(
      <PrierFileCompatibilityModal
        inspection={newerInspection}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText('Berkas dari Versi Prier Lebih Baru')).toBeInTheDocument();
    expect(screen.getByText(/Prier 2.4.0/)).toBeInTheDocument();
    expect(screen.getByText('8 properti asing')).toBeInTheDocument();
    expect(screen.getByText('extensions.dynamics')).toBeInTheDocument();
    expect(screen.getByText('+2 properti lainnya tetap dilindungi')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Buka Aman \(Pertahankan Data Asing\)/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders SHA-256 checksum mismatch warning with expected and actual digests', () => {
    const onConfirm = vi.fn();
    const mismatchInspection: PrierFileInspectionResult = {
      status: 'checksum-mismatch',
      fileName: 'edited_manual.prier',
      sourceSchemaVersion: 1,
      targetSchemaVersion: 1,
      sourceAppVersion: '1.0.0',
      minCompatibleAppVersion: '1.0.0',
      plannedMigrations: [],
      unknownFieldPaths: [],
      checksumStatus: 'mismatch',
      expectedDigest: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      actualDigest: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      scoreTitle: 'Himne Senja',
    };

    render(
      <PrierFileCompatibilityModal
        inspection={mismatchInspection}
        onConfirm={onConfirm}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText('Peringatan Integritas Berkas .prier')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Sidik SHA-256 tidak cocok');
    expect(screen.getByText(/Tercatat: aaaaaaaaaaaaaaaa/)).toBeInTheDocument();
    expect(screen.getByText(/Terhitung: bbbbbbbbbbbbbbbb/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Buka dengan Pemulihan Aman/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
