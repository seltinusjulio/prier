import { describe, it, expect } from 'vitest';
import {
  PRIER_FILE_FORMAT,
  CURRENT_PRIER_SCHEMA_VERSION,
  computeSha256Hex,
  canonicalStringify,
  computePrierPayloadDigest,
  inspectPrierFile,
  applyPrierFileImport,
  serializePrierFile,
  planMigrationSteps,
  runMigrationChain,
  createDefaultCompatibilityContext,
  PrierMigrationStep,
} from '../prierFileFormat';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';
import { ScoreData } from '../../types/music';

describe('prierFileFormat (versioned envelope, SHA-256, migrations, forward compatibility)', () => {
  it('computes exact FIPS 180-4 SHA-256 hex digests and canonicalizes object keys deterministically', () => {
    expect(computeSha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
    expect(computeSha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
    expect(computeSha256Hex('Partitur Not Angka — Prier')).toHaveLength(64);

    const a = { z: 1, a: { d: true, b: [3, undefined, 2] }, skip: undefined };
    const b = { a: { b: [3, undefined, 2], d: true }, z: 1 };
    expect(canonicalStringify(a)).toBe(canonicalStringify(b));
    expect(computePrierPayloadDigest(a)).toBe(computePrierPayloadDigest(b));
  });

  it('serializes a v1 .prier envelope with valid SHA-256 and round-trips full musical fidelity losslessly', () => {
    const richScore: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      metadata: {
        ...INDONESIA_RAYA_SCORE.metadata,
        showChords: true,
        chordNotationStyle: 'both',
      },
      tracks: INDONESIA_RAYA_SCORE.tracks.map((track, tIdx) => ({
        ...track,
        measures: track.measures.map((m, mIdx) => ({
          ...m,
          barlineType: mIdx === 0 ? 'repeat-left' : mIdx === 1 ? 'repeat-right' : m.barlineType,
          rehearsalMark: mIdx === 0 ? 'A' : undefined,
          timeSignature: mIdx === 1 ? { beats: 3, beatType: 4 } : undefined,
          notes: m.notes.map((n, nIdx) => ({
            ...n,
            isMelismaEnd: tIdx === 0 && mIdx === 0 && nIdx === 0 ? true : undefined,
            dynamic: tIdx === 0 && mIdx === 0 && nIdx === 0 ? ('mf' as const) : undefined,
            breathMark: tIdx === 0 && mIdx === 0 && nIdx === 0 ? true : undefined,
          })),
        })),
      })),
    };

    const serialized = serializePrierFile(richScore, createDefaultCompatibilityContext('2026-01-01T00:00:00.000Z'), {
      nowIso: '2026-01-02T00:00:00.000Z',
    });

    const parsed = JSON.parse(serialized);
    expect(parsed.format).toBe(PRIER_FILE_FORMAT);
    expect(parsed.schemaVersion).toBe(CURRENT_PRIER_SCHEMA_VERSION);
    expect(parsed.integrity.algorithm).toBe('sha256');
    expect(parsed.integrity.digest).toHaveLength(64);
    expect(parsed.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(parsed.updatedAt).toBe('2026-01-02T00:00:00.000Z');

    const inspection = inspectPrierFile('indonesia_raya.prier', serialized);
    expect(inspection.status).toBe('current');
    expect(inspection.checksumStatus).toBe('valid');
    expect(inspection.sourceSchemaVersion).toBe(1);
    expect(inspection.unknownFieldPaths).toEqual([]);

    const applied = applyPrierFileImport(inspection);
    expect(applied).not.toBeNull();
    expect(applied!.upgradedFromVersion).toBeNull();
    expect(applied!.score.metadata.showChords).toBe(true);
    expect(applied!.score.metadata.chordNotationStyle).toBe('both');
    expect(applied!.score.tracks[0].measures[0].barlineType).toBe('repeat-left');
    expect(applied!.score.tracks[0].measures[0].rehearsalMark).toBe('A');
    expect(applied!.score.tracks[0].measures[0].notes[0].isMelismaEnd).toBe(true);
    expect(applied!.score.tracks[0].measures[0].notes[0].dynamic).toBe('mf');
    expect(applied!.score.tracks[0].measures[0].notes[0].breathMark).toBe(true);
    expect(applied!.score.tracks[0].measures[1].barlineType).toBe('repeat-right');
    expect(applied!.score.tracks[0].measures[1].timeSignature).toEqual({ beats: 3, beatType: 4 });
  });

  it('detects legacy v0 raw unwrapped JSON scores as needs-upgrade and migrates them cleanly to v1', () => {
    const legacyV0 = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [
        {
          ...INDONESIA_RAYA_SCORE.tracks[0],
          measures: [
            {
              ...INDONESIA_RAYA_SCORE.tracks[0].measures[0],
              barlineType: 'repeat-start',
            },
            {
              ...INDONESIA_RAYA_SCORE.tracks[0].measures[1],
              barlineType: 'repeat-end',
            },
          ],
        },
      ],
    };

    const inspection = inspectPrierFile('lagu_lama.prier', JSON.stringify(legacyV0));
    expect(inspection.status).toBe('needs-upgrade');
    expect(inspection.sourceSchemaVersion).toBe(0);
    expect(inspection.targetSchemaVersion).toBe(1);
    expect(inspection.plannedMigrations).toHaveLength(1);
    expect(inspection.plannedMigrations[0].fromVersion).toBe(0);
    expect(inspection.plannedMigrations[0].toVersion).toBe(1);
    expect(inspection.checksumStatus).toBe('absent');

    const applied = applyPrierFileImport(inspection, { nowIso: '2026-06-01T10:00:00.000Z' });
    expect(applied).not.toBeNull();
    expect(applied!.upgradedFromVersion).toBe(0);
    expect(applied!.score.tracks[0].measures[0].barlineType).toBe('repeat-left');
    expect(applied!.score.tracks[0].measures[1].barlineType).toBe('repeat-right');
    expect(applied!.compatibility.migrationHistory).toHaveLength(1);
    expect(applied!.compatibility.migrationHistory[0]).toMatchObject({
      fromVersion: 0,
      toVersion: 1,
      migratedAt: '2026-06-01T10:00:00.000Z',
    });

    // Re-serializing produces a valid v1 envelope carrying the migration history
    const upgradedJson = serializePrierFile(applied!.score, applied!.compatibility);
    const reInspect = inspectPrierFile('lagu_lama_v1.prier', upgradedJson);
    expect(reInspect.status).toBe('current');
    expect(reInspect.checksumStatus).toBe('valid');
    expect(JSON.parse(upgradedJson).migrationHistory).toHaveLength(1);
  });

  it('executes multi-hop sequential schema migrations (v0 -> v1 -> v2 -> v3) and fails cleanly on missing migration hops', () => {
    const syntheticSteps: PrierMigrationStep[] = [
      {
        fromVersion: 0,
        toVersion: 1,
        summary: 'Bungkus ke amplop v1',
        migrate: (raw) => ({ format: PRIER_FILE_FORMAT, schemaVersion: 1, score: raw, extensions: {} }),
      },
      {
        fromVersion: 1,
        toVersion: 2,
        summary: 'Tambahkan blok dinamika v2',
        migrate: (env) => ({
          ...env,
          extensions: { ...(env.extensions as Record<string, unknown>), dynamicsLayer: 'enabled' },
        }),
      },
      {
        fromVersion: 2,
        toVersion: 3,
        summary: 'Tambahkan penanda ekspresi v3',
        migrate: (env) => ({
          ...env,
          extensions: { ...(env.extensions as Record<string, unknown>), expressionVersion: 3 },
        }),
      },
    ];

    const inspected = inspectPrierFile('future_test.prier', JSON.stringify(INDONESIA_RAYA_SCORE), {
      targetSchemaVersion: 3,
      migrationSteps: syntheticSteps,
    });
    expect(inspected.status).toBe('needs-upgrade');
    expect(inspected.plannedMigrations).toHaveLength(3);

    const chained = runMigrationChain(
      INDONESIA_RAYA_SCORE as unknown as Record<string, unknown>,
      0,
      3,
      syntheticSteps,
      '2027-01-01T00:00:00.000Z'
    );
    expect(chained.payload.schemaVersion).toBe(3);
    expect(chained.appliedRecords).toHaveLength(3);
    expect((chained.payload.extensions as Record<string, unknown>).dynamicsLayer).toBe('enabled');
    expect((chained.payload.extensions as Record<string, unknown>).expressionVersion).toBe(3);

    // Gap in chain (v1 -> v3 without v2)
    const brokenSteps = syntheticSteps.filter((s) => s.fromVersion !== 1);
    expect(planMigrationSteps(0, 3, brokenSteps)).toBeNull();
    expect(() =>
      runMigrationChain(INDONESIA_RAYA_SCORE as unknown as Record<string, unknown>, 0, 3, brokenSteps)
    ).toThrow(/Jalur migrasi skema Prier/);

    // Envelope with older schema missing migration path returns invalid inspection
    const v1Serialized = serializePrierFile(INDONESIA_RAYA_SCORE);
    const missingHop = inspectPrierFile('gap.prier', v1Serialized, {
      targetSchemaVersion: 4,
      migrationSteps: brokenSteps,
    });
    expect(missingHop.status).toBe('invalid');
    expect(missingHop.errorMessage).toMatch(/tidak ditemukan/i);
  });

  it('handles newer-schema files safely and preserves unknown foreign fields across edit & re-save round-trips', () => {
    const baseTrack = INDONESIA_RAYA_SCORE.tracks[0];
    const baseMeasure = baseTrack.measures[0];
    const baseNote = baseMeasure.notes[0];

    const futureScore = {
      ...INDONESIA_RAYA_SCORE,
      futureScoreTempoCurve: [{ beat: 0, factor: 1.05 }],
      metadata: {
        ...INDONESIA_RAYA_SCORE.metadata,
        publisherCatalogNo: 'PML-2029-88',
      },
      tracks: [
        {
          ...baseTrack,
          spatialPan: -0.35,
          measures: [
            {
              ...baseMeasure,
              codaSymbol: 'to-coda',
              notes: [
                {
                  ...baseNote,
                  vibratoCurve: 'wide',
                },
                ...baseMeasure.notes.slice(1),
              ],
            },
            ...baseTrack.measures.slice(1),
          ],
        },
      ],
    };

    const futureExtensions = {
      rehearsalAudioMarkers: [{ label: 'Refrain', beat: 16 }],
    };

    const futureEnvelope = {
      format: PRIER_FILE_FORMAT,
      schemaVersion: 3,
      minCompatibleAppVersion: '2.0.0',
      appVersion: '2.4.0',
      createdAt: '2029-05-01T00:00:00.000Z',
      updatedAt: '2029-05-01T00:00:00.000Z',
      futureTopLevelFlag: 'preserve-me',
      integrity: {
        algorithm: 'sha256',
        digest: computePrierPayloadDigest(futureScore, futureExtensions),
      },
      migrationHistory: [
        {
          fromVersion: 1,
          toVersion: 3,
          migratedAt: '2029-05-01T00:00:00.000Z',
          appVersion: '2.4.0',
          summary: 'Upgrade masa depan',
        },
      ],
      score: futureScore,
      extensions: futureExtensions,
    };

    const inspection = inspectPrierFile('masa_depan.prier', JSON.stringify(futureEnvelope));
    expect(inspection.status).toBe('newer-schema');
    expect(inspection.sourceSchemaVersion).toBe(3);
    expect(inspection.sourceAppVersion).toBe('2.4.0');
    expect(inspection.checksumStatus).toBe('valid');
    expect(inspection.unknownFieldPaths).toEqual(
      expect.arrayContaining([
        'futureTopLevelFlag',
        'extensions.rehearsalAudioMarkers',
        'score.futureScoreTempoCurve',
        'metadata.publisherCatalogNo',
        `tracks[${baseTrack.id}].spatialPan`,
        `measures[${baseMeasure.id}].codaSymbol`,
        `notes[${baseNote.id}].vibratoCurve`,
      ])
    );

    const applied = applyPrierFileImport(inspection);
    expect(applied).not.toBeNull();
    expect(applied!.compatibility.openedFromNewerSchema).toBe(true);
    expect(applied!.compatibility.migrationHistory).toHaveLength(1);

    // Simulate user editing the title in Prier v1 and re-saving
    const editedScore: ScoreData = {
      ...applied!.score,
      metadata: {
        ...applied!.score.metadata,
        title: 'Indonesia Raya (Suntingan v1)',
      },
    };

    const resaved = serializePrierFile(editedScore, applied!.compatibility);
    const reparsed = JSON.parse(resaved);

    // Edited known field is updated while EVERY foreign field is preserved intact
    expect(reparsed.score.metadata.title).toBe('Indonesia Raya (Suntingan v1)');
    expect(reparsed.futureTopLevelFlag).toBe('preserve-me');
    expect(reparsed.extensions.rehearsalAudioMarkers).toEqual([{ label: 'Refrain', beat: 16 }]);
    expect(reparsed.extensions.__prierForwardCompatOrigin).toMatchObject({
      sourceSchemaVersion: 3,
      sourceAppVersion: '2.4.0',
    });
    expect(reparsed.score.futureScoreTempoCurve).toEqual([{ beat: 0, factor: 1.05 }]);
    expect(reparsed.score.metadata.publisherCatalogNo).toBe('PML-2029-88');
    expect(reparsed.score.tracks[0].spatialPan).toBe(-0.35);
    expect(reparsed.score.tracks[0].measures[0].codaSymbol).toBe('to-coda');
    expect(reparsed.score.tracks[0].measures[0].notes[0].vibratoCurve).toBe('wide');

    // Fresh SHA-256 digest matches the resaved payload
    expect(inspectPrierFile('resaved.prier', resaved).checksumStatus).toBe('valid');
  });

  it('detects SHA-256 checksum mismatches on tampered v1 files and supports safe recovery open', () => {
    const validStr = serializePrierFile(INDONESIA_RAYA_SCORE);
    const tampered = JSON.parse(validStr);
    tampered.score.metadata.title = 'Judul Diubah Manual';

    const inspection = inspectPrierFile('tampered.prier', JSON.stringify(tampered));
    expect(inspection.status).toBe('checksum-mismatch');
    expect(inspection.checksumStatus).toBe('mismatch');
    expect(inspection.expectedDigest).not.toBe(inspection.actualDigest);

    const recovered = applyPrierFileImport(inspection);
    expect(recovered).not.toBeNull();
    expect(recovered!.compatibility.openedWithChecksumWarning).toBe(true);
    expect(recovered!.score.metadata.title).toBe('Judul Diubah Manual');
  });

  it('rejects invalid JSON, non-object payloads, foreign format identifiers, bad schemaVersion, and corrupt score structures', () => {
    expect(inspectPrierFile('bad.prier', '{not json').status).toBe('invalid');
    expect(inspectPrierFile('arr.prier', '[1,2,3]').status).toBe('invalid');
    expect(inspectPrierFile('other.prier', JSON.stringify({ format: 'other-app', score: {} })).status).toBe('invalid');
    expect(
      inspectPrierFile('badver.prier', JSON.stringify({ format: PRIER_FILE_FORMAT, schemaVersion: 0, score: INDONESIA_RAYA_SCORE }))
        .status
    ).toBe('invalid');
    expect(
      inspectPrierFile('noscore.prier', JSON.stringify({ format: PRIER_FILE_FORMAT, schemaVersion: 1 })).status
    ).toBe('invalid');
    expect(
      inspectPrierFile('corrupt.prier', JSON.stringify({ format: PRIER_FILE_FORMAT, schemaVersion: 1, score: { metadata: {}, tracks: [] } }))
        .status
    ).toBe('invalid');
    expect(applyPrierFileImport(inspectPrierFile('bad.prier', '{not json'))).toBeNull();
  });
});
