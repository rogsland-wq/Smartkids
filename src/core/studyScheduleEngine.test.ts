import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStudyScheduleStats,
  createStarterStudySchedules,
  getLocalDateKey,
  getTodayStudyDay,
  isScheduleCompletedOnDate,
  sortStudySchedules,
  toggleScheduleCompletedDate,
  validateStudyScheduleInput,
} from './studyScheduleEngine';

test('validateStudyScheduleInput enforces time, duration, and topic constraints', () => {
  const bad = validateStudyScheduleInput({
    studentId: '',
    studentName: '',
    dayOfWeek: 'senin',
    startTime: '25:99',
    durationMinutes: 5,
    subjectId: '',
    subjectName: '',
    activityType: 'materi',
    topicTitle: 'ab',
    notes: '',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.studentId);
  assert.ok(bad.errors.startTime);
  assert.ok(bad.errors.durationMinutes);
  assert.ok(bad.errors.subjectId);
  assert.ok(bad.errors.topicTitle);

  const good = validateStudyScheduleInput({
    studentId: 'stu-1',
    studentName: 'Bima',
    dayOfWeek: 'rabu',
    startTime: '16:30',
    durationMinutes: 30,
    subjectId: 'matematika',
    subjectName: 'Matematika',
    activityType: 'latihan',
    topicTitle: 'Latihan Pecahan Bab 2',
    notes: 'Kerjakan 10 soal',
  });
  assert.equal(good.valid, true);
});

test('sortStudySchedules orders Senin to Minggu and chronologically within a day', () => {
  const starter = createStarterStudySchedules({
    studentId: 'stu-1',
    studentName: 'Bima',
    parentId: 'par-1',
  });
  const reversed = [...starter].reverse();
  const sorted = sortStudySchedules(reversed);
  assert.equal(sorted[0].dayOfWeek, 'senin');
  assert.equal(sorted[sorted.length - 1].dayOfWeek, 'jumat');
});

test('toggleScheduleCompletedDate and computeStudyScheduleStats track daily completion accurately', () => {
  const starter = createStarterStudySchedules({
    studentId: 'stu-1',
    studentName: 'Bima',
    parentId: 'par-1',
  });
  const dateKey = getLocalDateKey(new Date(2026, 4, 4)); // Monday 2026-05-04
  assert.equal(dateKey, '2026-05-04');
  assert.equal(getTodayStudyDay(new Date(2026, 4, 4)), 'senin');

  const toggled = toggleScheduleCompletedDate(starter[0], dateKey);
  assert.equal(isScheduleCompletedOnDate(toggled, dateKey), true);

  const updatedList = [toggled, ...starter.slice(1)];
  const stats = computeStudyScheduleStats(updatedList, 'senin', dateKey);
  assert.equal(stats.totalWeeklySessions, 5);
  assert.equal(stats.todayTotal, 1);
  assert.equal(stats.todayCompleted, 1);
  assert.equal(stats.todayPercent, 100);

  const untoggled = toggleScheduleCompletedDate(toggled, dateKey);
  assert.equal(isScheduleCompletedOnDate(untoggled, dateKey), false);
});
