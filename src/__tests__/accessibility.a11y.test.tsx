import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import axe from 'axe-core';
import App from '../App';
import { VocalStudioModal } from '../components/VocalStudioModal';
import { ExportModal } from '../components/ExportModal';
import { LyricModal } from '../components/LyricModal';
import { TransposeModal } from '../components/TransposeModal';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { PrierFileCompatibilityModal } from '../components/PrierFileCompatibilityModal';
import { INDONESIA_RAYA_SCORE } from '../utils/sampleScores';

const AXE_OPTIONS: axe.RunOptions = {
  rules: {
    // jsdom does not compute visual paint/background contrast
    'color-contrast': { enabled: false },
    // isolated modal/component renders do not require full page landmarks
    region: { enabled: false },
  },
};

function formatViolations(violations: axe.Result[]): string {
  return violations
    .map(
      (v) =>
        `[${v.impact ?? 'unknown'}] ${v.id}: ${v.help} (${v.nodes.length} node(s): ${v.nodes
          .slice(0, 3)
          .map((n) => n.html)
          .join(' | ')})`
    )
    .join('\n');
}

describe('Automated Accessibility Audit (axe-core)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('<OnboardingHub /> and <NewProjectModal /> have zero axe-core violations in Light and Dark Mode', async () => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');

    const { container, getByRole, getAllByRole } = render(<App />);
    const lightResults = await axe.run(container, AXE_OPTIONS);
    expect(lightResults.violations, formatViolations(lightResults.violations)).toEqual([]);

    fireEvent.click(getByRole('button', { name: 'Aktifkan Mode Gelap' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    const darkResults = await axe.run(container, AXE_OPTIONS);
    expect(darkResults.violations, formatViolations(darkResults.violations)).toEqual([]);

    // Also audit NewProjectModal open state
    fireEvent.click(getAllByRole('button', { name: /Buat Proyek Baru/i })[0]);
    const modalResults = await axe.run(container, AXE_OPTIONS);
    expect(modalResults.violations, formatViolations(modalResults.violations)).toEqual([]);
  }, 15000);

  it('full <App /> editor workspace in Light Mode has zero axe-core accessibility violations', async () => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');

    const { container, getByRole } = render(<App />);
    fireEvent.click(getByRole('button', { name: 'Buka contoh Indonesia Raya' }));
    const results = await axe.run(container, AXE_OPTIONS);
    expect(results.violations, formatViolations(results.violations)).toEqual([]);
  }, 15000);

  it('full <App /> editor workspace in Dark Mode has zero axe-core accessibility violations', async () => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');

    const { container, getByRole } = render(<App />);
    fireEvent.click(getByRole('button', { name: 'Buka contoh Indonesia Raya' }));
    fireEvent.click(getByRole('button', { name: 'Aktifkan Mode Gelap' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    const results = await axe.run(container, AXE_OPTIONS);
    expect(results.violations, formatViolations(results.violations)).toEqual([]);
  }, 15000);

  it('<VocalStudioModal /> has zero axe-core violations across all three tabs', async () => {
    const { container, getByText, getByRole } = render(
      <VocalStudioModal
        isOpen={true}
        initialTab="phonemes"
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        playbackMode="vocal-formant"
        onChangePlaybackMode={vi.fn()}
        vocalLanguage="id"
        onChangeVocalLanguage={vi.fn()}
        onUpdateTrackVocalSettings={vi.fn()}
        humanAudioFingerprint={null}
        onHumanAudioChanged={vi.fn()}
        onPlayScore={vi.fn()}
      />
    );

    const phonemesResult = await axe.run(container, AXE_OPTIONS);
    expect(phonemesResult.violations, formatViolations(phonemesResult.violations)).toEqual([]);

    fireEvent.click(getByText('Uji Kualitas Vokal'));
    const qualityEmptyResult = await axe.run(container, AXE_OPTIONS);
    expect(qualityEmptyResult.violations, formatViolations(qualityEmptyResult.violations)).toEqual([]);

    fireEvent.click(getByRole('button', { name: 'Generate Klip Uji' }));
    const qualityGeneratedResult = await axe.run(container, AXE_OPTIONS);
    expect(
      qualityGeneratedResult.violations,
      formatViolations(qualityGeneratedResult.violations)
    ).toEqual([]);

    fireEvent.click(getByText('Suara Manusia (DiffSinger / OpenUTAU)'));
    const humanResult = await axe.run(container, AXE_OPTIONS);
    expect(humanResult.violations, formatViolations(humanResult.violations)).toEqual([]);
  }, 15000);

  it('<ExportModal />, <LyricModal />, and <TransposeModal /> have zero axe-core violations', async () => {
    const { container: exportContainer } = render(
      <ExportModal
        isOpen={true}
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        svgElement={null}
      />
    );
    const exportResults = await axe.run(exportContainer, AXE_OPTIONS);
    expect(exportResults.violations, formatViolations(exportResults.violations)).toEqual([]);

    const { container: lyricContainer } = render(
      <LyricModal
        isOpen={true}
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        onApplyLyrics={vi.fn()}
      />
    );
    const lyricResults = await axe.run(lyricContainer, AXE_OPTIONS);
    expect(lyricResults.violations, formatViolations(lyricResults.violations)).toEqual([]);

    const { container: transposeContainer } = render(
      <TransposeModal
        isOpen={true}
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        onApplyTranspose={vi.fn()}
      />
    );
    const transposeResults = await axe.run(transposeContainer, AXE_OPTIONS);
    expect(transposeResults.violations, formatViolations(transposeResults.violations)).toEqual([]);
  }, 15000);

  it('<ErrorBoundary /> page and panel fallback UIs have zero axe-core violations', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Crasher = () => {
      throw new Error('Simulasi gangguan tampilan');
    };

    const { container: panelContainer } = render(
      <ErrorBoundary variant="panel" panelName="Kanvas Notasi">
        <Crasher />
      </ErrorBoundary>
    );
    const panelResults = await axe.run(panelContainer, AXE_OPTIONS);
    expect(panelResults.violations, formatViolations(panelResults.violations)).toEqual([]);

    const { container: pageContainer } = render(
      <ErrorBoundary variant="page">
        <Crasher />
      </ErrorBoundary>
    );
    const pageResults = await axe.run(pageContainer, AXE_OPTIONS);
    expect(pageResults.violations, formatViolations(pageResults.violations)).toEqual([]);
  }, 15000);

  it('<PrierFileCompatibilityModal /> has zero axe-core violations across upgrade, newer-schema, and checksum-mismatch modes', async () => {
    const { container: upgradeContainer } = render(
      <PrierFileCompatibilityModal
        inspection={{
          status: 'needs-upgrade',
          fileName: 'lama.prier',
          sourceSchemaVersion: 0,
          targetSchemaVersion: 1,
          sourceAppVersion: null,
          minCompatibleAppVersion: null,
          plannedMigrations: [{ fromVersion: 0, toVersion: 1, summary: 'Upgrade ke v1' }],
          unknownFieldPaths: [],
          checksumStatus: 'absent',
          scoreTitle: 'Indonesia Raya',
        }}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const upgradeResults = await axe.run(upgradeContainer, AXE_OPTIONS);
    expect(upgradeResults.violations, formatViolations(upgradeResults.violations)).toEqual([]);

    const { container: newerContainer } = render(
      <PrierFileCompatibilityModal
        inspection={{
          status: 'newer-schema',
          fileName: 'baru.prier',
          sourceSchemaVersion: 3,
          targetSchemaVersion: 1,
          sourceAppVersion: '2.4.0',
          minCompatibleAppVersion: '2.0.0',
          plannedMigrations: [],
          unknownFieldPaths: ['extensions.dynamics', 'metadata.publisherId'],
          checksumStatus: 'mismatch',
          expectedDigest: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
          actualDigest: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
          scoreTitle: 'Simfoni Nusantara',
        }}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    const newerResults = await axe.run(newerContainer, AXE_OPTIONS);
    expect(newerResults.violations, formatViolations(newerResults.violations)).toEqual([]);
  }, 15000);
});
