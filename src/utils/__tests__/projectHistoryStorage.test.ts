import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
  PROJECT_HISTORY_STORAGE_KEY,
  MAX_HISTORY_PROJECTS,
  createScoreFromTemplate,
  loadProjectHistory,
  saveProjectHistory,
  upsertProjectInHistory,
  togglePinProjectInHistory,
  duplicateProjectInHistory,
  deleteProjectFromHistory,
  filterProjectHistory,
  formatRelativeProjectTime,
  sortProjectHistory,
  ProjectHistoryItem,
} from '../projectHistoryStorage';
import { INDONESIA_RAYA_SCORE, BAGIMU_NEGERI_SCORE } from '../sampleScores';

describe('projectHistoryStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('createScoreFromTemplate', () => {
    it('creates a valid 4-voice SATB score with specified metadata and measure count', () => {
      const score = createScoreFromTemplate({
        title: 'Mars Nusantara',
        composer: 'Budi Santoso',
        arranger: 'Tim Koor',
        template: 'satb',
        keyRoot: 'G',
        keyMode: 'major',
        timeSignature: { beats: 4, beatType: 4 },
        bpm: 112,
        measureCount: 8,
      });

      expect(score.metadata.title).toBe('Mars Nusantara');
      expect(score.metadata.composer).toBe('Budi Santoso');
      expect(score.metadata.arranger).toBe('Tim Koor');
      expect(score.metadata.keyRoot).toBe('G');
      expect(score.metadata.keyMode).toBe('major');
      expect(score.metadata.timeSignature).toEqual({ beats: 4, beatType: 4 });
      expect(score.metadata.bpm).toBe(112);
      expect(score.tracks).toHaveLength(4);
      expect(score.tracks.map((t) => t.shortName)).toEqual(['S', 'A', 'T', 'B']);
      expect(score.tracks[0].measures).toHaveLength(8);
      expect(score.tracks[0].measures[0].notes).toHaveLength(4);
      expect(score.tracks[0].measures[0].notes[0].numeral).toBe(1);
      expect(score.tracks[0].measures[0].notes[0].midiPitch).toBe(67); // G4
      expect(score.tracks[0].measures[7].barlineType).toBe('final');
    });

    it('supports SSA, Duet SA, Solo templates, minor mode, 6/8 time signature, and clamps invalid inputs', () => {
      const ssa = createScoreFromTemplate({
        title: '   ',
        template: 'ssa',
        keyRoot: 'A',
        keyMode: 'minor',
        timeSignature: { beats: 6, beatType: 8 },
        bpm: 500,
        measureCount: 0,
      });

      expect(ssa.metadata.title).toBe('Komposisi Baru');
      expect(ssa.tracks).toHaveLength(3);
      expect(ssa.metadata.bpm).toBe(240);
      expect(ssa.tracks[0].measures).toHaveLength(1);
      expect(ssa.tracks[0].measures[0].notes).toHaveLength(6);
      expect(ssa.tracks[0].measures[0].notes[0].duration).toBe(0.5);
      expect(ssa.tracks[0].measures[0].notes[0].numeral).toBe(6); // La tonic for minor

      const duet = createScoreFromTemplate({
        title: 'Duet Malam',
        template: 'duet-sa',
        keyRoot: 'C',
        keyMode: 'major',
        timeSignature: { beats: 3, beatType: 4 },
        bpm: 10,
        measureCount: 50,
      });
      expect(duet.tracks).toHaveLength(2);
      expect(duet.metadata.bpm).toBe(40);
      expect(duet.tracks[0].measures).toHaveLength(32);

      const solo = createScoreFromTemplate({
        title: 'Solo Senja',
        template: 'solo',
        keyRoot: 'D',
        keyMode: 'major',
        timeSignature: { beats: 2, beatType: 7 }, // invalid beatType falls back to 4
        bpm: Number.NaN,
        measureCount: 4,
      });
      expect(solo.tracks).toHaveLength(1);
      expect(solo.metadata.timeSignature.beatType).toBe(4);
      expect(solo.metadata.bpm).toBe(96);
    });

    it('supports SAB and TTBB templates and optional anacrusis (pickupBeats) measure generation', () => {
      const sab = createScoreFromTemplate({
        title: 'Madah Pagi',
        template: 'sab',
        keyRoot: 'F',
        keyMode: 'major',
        timeSignature: { beats: 4, beatType: 4 },
        bpm: 92,
        measureCount: 4,
      });
      expect(sab.tracks.map((t) => t.shortName)).toEqual(['S', 'A', 'B']);
      expect(sab.tracks[2].clef).toBe('bass');

      const ttbb = createScoreFromTemplate({
        title: 'Hymne Pria',
        template: 'ttbb',
        keyRoot: 'C',
        keyMode: 'major',
        timeSignature: { beats: 3, beatType: 4 },
        bpm: 84,
        measureCount: 4,
        pickupBeats: 1,
      });
      expect(ttbb.tracks.map((t) => t.shortName)).toEqual(['T1', 'T2', 'Br', 'B']);
      expect(ttbb.tracks[0].clef).toBe('treble');
      expect(ttbb.tracks[2].clef).toBe('bass');
      expect(ttbb.tracks[3].clef).toBe('bass');
      // 1 pickup measure (m0) + 4 regular measures = 5 total measures
      expect(ttbb.tracks[0].measures).toHaveLength(5);
      expect(ttbb.tracks[0].measures[0].isPickup).toBe(true);
      expect(ttbb.tracks[0].measures[0].measureNumber).toBe(0);
      expect(ttbb.tracks[0].measures[0].notes).toHaveLength(1);
      expect(ttbb.tracks[0].measures[0].notes[0].numeral).toBe(5);
      // Measure 1 follows cleanly with full 3 beats
      expect(ttbb.tracks[0].measures[1].measureNumber).toBe(1);
      expect(ttbb.tracks[0].measures[1].notes).toHaveLength(3);
    });
  });

  describe('persistence, sorting, pinning, duplicating, deleting, and quota fallback', () => {
    it('upserts, loads, pins, duplicates, and deletes projects safely', () => {
      const first = upsertProjectInHistory([], {
        score: INDONESIA_RAYA_SCORE,
        source: 'created',
        nowIso: '2026-01-01T10:00:00.000Z',
      });
      expect(first.items).toHaveLength(1);

      const second = upsertProjectInHistory(first.items, {
        score: BAGIMU_NEGERI_SCORE,
        source: 'imported',
        nowIso: '2026-01-02T10:00:00.000Z',
      });
      expect(second.items).toHaveLength(2);
      expect(second.items[0].score.metadata.title).toBe('Bagimu Negeri');

      // Reload from localStorage
      const loaded = loadProjectHistory();
      expect(loaded).toHaveLength(2);
      expect(loaded[0].id).toBe(second.item.id);

      // Pin older project -> moves to top
      const pinned = togglePinProjectInHistory(loaded, first.item.id);
      expect(pinned[0].id).toBe(first.item.id);
      expect(pinned[0].pinned).toBe(true);

      // Update existing pinned project -> preserves pinned status & createdAt
      const updatedScore = {
        ...INDONESIA_RAYA_SCORE,
        metadata: { ...INDONESIA_RAYA_SCORE.metadata, bpm: 104 },
      };
      const updated = upsertProjectInHistory(pinned, {
        id: first.item.id,
        score: updatedScore,
        nowIso: '2026-01-03T10:00:00.000Z',
      });
      expect(updated.item.pinned).toBe(true);
      expect(updated.item.createdAt).toBe('2026-01-01T10:00:00.000Z');
      expect(updated.item.score.metadata.bpm).toBe(104);

      // Duplicate project
      const dup = duplicateProjectInHistory(updated.items, first.item.id, '2026-01-04T10:00:00.000Z');
      expect(dup.duplicated).not.toBeNull();
      expect(dup.duplicated?.score.metadata.title).toBe('Indonesia Raya (Salinan)');
      expect(dup.duplicated?.pinned).toBe(false);
      expect(dup.duplicated?.source).toBe('duplicated');

      // Duplicating an already-copied title does not stack (Salinan)
      const dup2 = duplicateProjectInHistory(dup.items, dup.duplicated!.id, '2026-01-05T10:00:00.000Z');
      expect(dup2.duplicated?.score.metadata.title).toBe('Indonesia Raya (Salinan)');

      // Duplicating unknown ID is a no-op
      const missingDup = duplicateProjectInHistory(dup2.items, 'nonexistent');
      expect(missingDup.duplicated).toBeNull();

      // Delete project
      const afterDelete = deleteProjectFromHistory(dup2.items, first.item.id);
      expect(afterDelete.some((item) => item.id === first.item.id)).toBe(false);
    });

    it('gracefully handles malformed or corrupted localStorage payloads', () => {
      window.localStorage.setItem(PROJECT_HISTORY_STORAGE_KEY, '{broken');
      expect(loadProjectHistory()).toEqual([]);

      window.localStorage.setItem(PROJECT_HISTORY_STORAGE_KEY, JSON.stringify({ notArray: true }));
      expect(loadProjectHistory()).toEqual([]);

      window.localStorage.setItem(
        PROJECT_HISTORY_STORAGE_KEY,
        JSON.stringify([
          null,
          { id: 'bad', score: { invalid: true } },
          {
            id: '',
            pinned: false,
            createdAt: 'not-a-date',
            updatedAt: 'not-a-date',
            source: 'unknown',
            score: INDONESIA_RAYA_SCORE,
          },
        ])
      );
      const recovered = loadProjectHistory();
      expect(recovered).toHaveLength(1);
      expect(recovered[0].source).toBe('created');
      expect(recovered[0].id).toMatch(/^proj_/);
    });

    it('enforces MAX_HISTORY_PROJECTS cap while keeping pinned items prioritized', () => {
      let items: ProjectHistoryItem[] = [];
      for (let i = 0; i < MAX_HISTORY_PROJECTS + 4; i++) {
        const score = createScoreFromTemplate({
          title: `Proyek ${i + 1}`,
          template: 'solo',
          keyRoot: 'C',
          keyMode: 'major',
          timeSignature: { beats: 4, beatType: 4 },
          bpm: 96,
          measureCount: 2,
        });
        const res = upsertProjectInHistory(items, {
          score,
          pinned: i < 2,
          nowIso: new Date(2026, 0, i + 1).toISOString(),
        });
        items = res.items;
      }
      expect(items).toHaveLength(MAX_HISTORY_PROJECTS);
      expect(items.filter((x) => x.pinned)).toHaveLength(2);
    });

    it('trims oldest unpinned entries when localStorage throws QuotaExceededError', () => {
      const items: ProjectHistoryItem[] = [
        {
          id: 'p1',
          pinned: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          source: 'created',
          score: INDONESIA_RAYA_SCORE,
        },
        {
          id: 'p2',
          pinned: false,
          createdAt: '2026-01-02T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          source: 'created',
          score: BAGIMU_NEGERI_SCORE,
        },
      ];

      const origSetItem = Storage.prototype.setItem;
      let attempts = 0;
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
        this: Storage,
        key: string,
        val: string
      ) {
        attempts += 1;
        if (attempts === 1) {
          throw new DOMException('Quota exceeded', 'QuotaExceededError');
        }
        return origSetItem.call(this, key, val);
      });

      expect(saveProjectHistory(items)).toBe(true);
      expect(attempts).toBe(2);
      const saved = loadProjectHistory();
      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe('p1');
    });

    it('returns false if localStorage always fails even when trimmed to empty', () => {
      vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('Storage disabled');
      });
      const items: ProjectHistoryItem[] = [
        {
          id: 'p1',
          pinned: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          source: 'created',
          score: INDONESIA_RAYA_SCORE,
        },
      ];
      expect(saveProjectHistory(items)).toBe(false);
    });
  });

  describe('filterProjectHistory, sortProjectHistory, and formatRelativeProjectTime', () => {
    it('filters by title, composer, keyRoot, and pinned status while preserving sort order', () => {
      const items = sortProjectHistory([
        {
          id: 'a',
          pinned: false,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          source: 'created',
          score: INDONESIA_RAYA_SCORE,
        },
        {
          id: 'b',
          pinned: true,
          createdAt: '2026-01-02T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          source: 'created',
          score: BAGIMU_NEGERI_SCORE,
        },
      ]);

      expect(filterProjectHistory(items, '', 'all').map((x) => x.id)).toEqual(['b', 'a']);
      expect(filterProjectHistory(items, '', 'pinned').map((x) => x.id)).toEqual(['b']);
      expect(filterProjectHistory(items, 'kusbini', 'all').map((x) => x.id)).toEqual(['b']);
      expect(filterProjectHistory(items, 'do = g', 'all').map((x) => x.id)).toEqual(['a']);
      expect(filterProjectHistory(items, 'tidak-ada', 'all')).toEqual([]);
    });

    it('formats Indonesian relative timestamps accurately', () => {
      const now = Date.parse('2026-06-15T12:00:00.000Z');
      expect(formatRelativeProjectTime('invalid-date', now)).toBe('Baru saja');
      expect(formatRelativeProjectTime('2026-06-15T11:59:30.000Z', now)).toBe('Baru saja');
      expect(formatRelativeProjectTime('2026-06-15T11:45:00.000Z', now)).toBe('15 mnt lalu');
      expect(formatRelativeProjectTime('2026-06-15T09:00:00.000Z', now)).toBe('3 jam lalu');
      expect(formatRelativeProjectTime('2026-06-12T12:00:00.000Z', now)).toBe('3 hari lalu');
      expect(formatRelativeProjectTime('2026-05-01T12:00:00.000Z', now)).toMatch(/^\d{2}\/\d{2}\/2026$/);
    });
  });
});
