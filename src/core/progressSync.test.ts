import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_MISSIONS, INITIAL_SUBJECTS } from '../demo/demoData';
import {
  buildParentChildSummaryFromCloud,
  bumpTodayWeeklyStudy,
  deriveStudentFocusTopic,
  formatRelativeTimeId,
  hydrateMissionsFromCloud,
  hydrateSubjectsFromCloud,
  hydrateWeeklyStudyFromCloud,
  serializeMissionsToCloud,
  serializeSubjectsToCloud,
  serializeWeeklyStudyToCloud,
} from './progressSync';

test('serializeSubjectsToCloud & hydrateSubjectsFromCloud preserve per-subject and chapter progress across devices', () => {
  const modified = INITIAL_SUBJECTS.map((subj) =>
    subj.id === 'matematika'
      ? {
          ...subj,
          level: 7,
          xp: 1240,
          academicScore: 96,
          masteryPercent: 92,
          starsEarned: 8,
          chapters: subj.chapters.map((ch, idx) =>
            idx === 0 || idx === 1
              ? { ...ch, status: 'completed' as const, starsEarned: 3 }
              : ch
          ),
        }
      : subj
  );

  const cloudPayload = serializeSubjectsToCloud(modified);
  assert.ok(cloudPayload.matematika);
  assert.equal(cloudPayload.matematika.academicScore, 96);
  assert.deepEqual(cloudPayload.matematika.completedChapters, ['mat-1', 'mat-2']);
  assert.equal(cloudPayload.matematika.chapterStars['mat-2'], 3);

  const restored = hydrateSubjectsFromCloud(INITIAL_SUBJECTS, cloudPayload);
  const restoredMath = restored.find((s) => s.id === 'matematika')!;
  assert.equal(restoredMath.level, 7);
  assert.equal(restoredMath.xp, 1240);
  assert.equal(restoredMath.academicScore, 96);
  assert.equal(restoredMath.masteryPercent, 92);
  assert.equal(restoredMath.chapters[1].status, 'completed');
  assert.equal(restoredMath.chapters[1].starsEarned, 3);
  // Chapter 3 automatically unlocks once chapter 2 is completed
  assert.equal(restoredMath.chapters[2].status, 'active');
});

test('serializeSubjectsToCloud ignores non-allowlisted subject IDs', () => {
  const fakeSubject = { ...INITIAL_SUBJECTS[0], id: 'injected_hack' };
  const payload = serializeSubjectsToCloud([INITIAL_SUBJECTS[0], fakeSubject]);
  assert.equal('injected_hack' in payload, false);
  assert.equal('matematika' in payload, true);
});

test('serializeMissionsToCloud & hydrateMissionsFromCloud preserve progress and claimed state', () => {
  const updated = INITIAL_MISSIONS.map((m, idx) =>
    idx === 0 ? { ...m, progress: m.target, claimed: true } : m
  );
  const cloud = serializeMissionsToCloud(updated);
  const restored = hydrateMissionsFromCloud(INITIAL_MISSIONS, cloud);
  assert.equal(restored[0].claimed, true);
  assert.equal(restored[0].progress, restored[0].target);
});

test('weekly study serialization clamps bounds and bumps today study minutes/XP', () => {
  const base = [
    { day: 'Sen', minutes: 20, xp: 100 },
    { day: 'Sel', minutes: 35, xp: 200 },
  ];
  const bumped = bumpTodayWeeklyStudy(base, 15, 120, 1);
  assert.equal(bumped[1].minutes, 50);
  assert.equal(bumped[1].xp, 320);

  const clamped = serializeWeeklyStudyToCloud([{ day: 'SeninPanjangSekaliBanget', minutes: 9999, xp: -10 }]);
  assert.equal(clamped[0].day.length <= 16, true);
  assert.equal(clamped[0].minutes, 600);
  assert.equal(clamped[0].xp, 0);

  const restored = hydrateWeeklyStudyFromCloud(base, bumped);
  assert.equal(restored[1].minutes, 50);
});

test('buildParentChildSummaryFromCloud and deriveStudentFocusTopic reflect real cloud subjectStates', () => {
  const cloudStates = serializeSubjectsToCloud(
    INITIAL_SUBJECTS.map((s) =>
      s.id === 'ipas'
        ? { ...s, academicScore: 99, masteryPercent: 95 }
        : s.id === 'bahasa-inggris'
          ? { ...s, academicScore: 70, masteryPercent: 40 }
          : s
    )
  );
  const docData = {
    studentName: 'Bima Cloud',
    grade: 4,
    classCode: '4A',
    linkCode: 'SKA-BIMA-04',
    avatarId: 'explorer',
    academicAverage: 88,
    masteryPercent: 75,
    dailyLimitMinutes: 50,
    streakDays: 7,
    subjectStates: cloudStates,
    weeklyStudy: [
      { day: 'Sen', minutes: 30, xp: 150 },
      { day: 'Sel', minutes: 45, xp: 220 },
    ],
    lastActivitySummary: 'Kuis Pecahan · Skor 100',
  };

  const summary = buildParentChildSummaryFromCloud('stu-1', docData, INITIAL_SUBJECTS, 'SD Nusantara Ceria');
  assert.equal(summary.name, 'Bima Cloud');
  assert.equal(summary.weeklyMinutes, 75);
  assert.equal(summary.strongSubject, 'IPAS');
  assert.equal(summary.focusSubject, 'Bahasa Inggris');
  assert.equal(summary.recentNotes[0].title, 'Kuis Pecahan · Skor 100');

  const focus = deriveStudentFocusTopic(docData, INITIAL_SUBJECTS);
  assert.equal(focus, 'Bahasa Inggris (40%)');
});

test('formatRelativeTimeId outputs kid-friendly Indonesian labels', () => {
  const now = 1_700_000_000_000;
  assert.equal(formatRelativeTimeId(now - 20_000, now), 'Baru saja');
  assert.equal(formatRelativeTimeId(now - 5 * 60_000, now), '5 menit lalu');
  assert.equal(formatRelativeTimeId(now - 3 * 3600_000, now), '3 jam lalu');
  assert.equal(formatRelativeTimeId(now - 26 * 3600_000, now), 'Kemarin');
});
