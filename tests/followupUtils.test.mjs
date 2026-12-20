import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getTodayStr, getOffsetDateStr, getFollowupStatus, defaultNextFollowupDate,
} from '../src/followupUtils.js';

test('today is Beijing date regardless of browser timezone', () => {
  // 2026-12-19 23:14 in Los Angeles = 2026-12-20 15:14 in Beijing
  assert.equal(getTodayStr(new Date('2026-12-20T07:14:00Z')), '2026-12-20');
  assert.equal(getOffsetDateStr(2, new Date('2026-12-20T07:14:00Z')), '2026-12-22');
});

test('overdue only when due date passed and not yet handled', () => {
  const today = '2026-12-20';
  assert.equal(getFollowupStatus('2026-12-17', '跟进中', '2026-12-15', today), 'overdue');
  assert.equal(getFollowupStatus('2026-12-20', '跟进中', '2026-12-15', today), 'today');
  assert.equal(getFollowupStatus('2026-12-27', '跟进中', '2026-12-20', today), 'future');
});

test('followed up today clears the warning even without a new date', () => {
  const today = '2026-12-20';
  // due earlier, contacted today
  assert.equal(getFollowupStatus('2026-12-17', '跟进中', '2026-12-20', today), 'none');
  // due today, contacted today
  assert.equal(getFollowupStatus('2026-12-20', '跟进中', '2026-12-20', today), 'none');
  // due earlier, contacted after the due date
  assert.equal(getFollowupStatus('2026-12-17', '跟进中', '2026-12-19', today), 'none');
});

test('default next date never re-saves an overdue date', () => {
  const today = '2026-12-20';
  assert.equal(defaultNextFollowupDate('2026-12-17', today), '2026-12-22');
  assert.equal(defaultNextFollowupDate('2026-12-20', today), '2026-12-22');
  assert.equal(defaultNextFollowupDate('', today), '2026-12-22');
  assert.equal(defaultNextFollowupDate('2026-12-27', today), '2026-12-27');
});

test('first contact defaults to two weeks out', () => {
  const today = '2026-12-20';
  assert.equal(defaultNextFollowupDate('', today, true), '2027-01-03');
  assert.equal(defaultNextFollowupDate('2026-12-27', today, true), '2027-01-03');
});
