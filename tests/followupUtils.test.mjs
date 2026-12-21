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

import { applyNextFollowupDate, snoozeNextFollowupDate } from '../src/followupUtils.js';

test('no-record lead: date stored directly, no record invented', () => {
  const c = { id: 'a', nextFollowup: '2026-12-21', followups: [] };
  const out = applyNextFollowupDate(c, '2027-01-11');
  assert.equal(out.nextFollowup, '2027-01-11');
  assert.equal(out.followups.length, 0);
});

test('with records: latest record nextDate synced, older untouched', () => {
  const c = {
    id: 'b',
    nextFollowup: '2026-12-21',
    followups: [
      { id: 'f1', date: '2026-12-10 09:00', nextDate: '2026-12-17' },
      { id: 'f2', date: '2026-12-16 14:00', nextDate: '2026-12-21' },
    ],
  };
  const out = applyNextFollowupDate(c, '2027-01-11');
  assert.equal(out.nextFollowup, '2027-01-11');
  assert.equal(out.followups.find((f) => f.id === 'f2').nextDate, '2027-01-11');
  assert.equal(out.followups.find((f) => f.id === 'f1').nextDate, '2026-12-17');
});

test('snooze 3 weeks lands 2027-01-11 from 2026-12-21', () => {
  assert.equal(snoozeNextFollowupDate('2026-12-21', 21, '2026-12-21'), '2027-01-11');
  // overdue date snoozes from today, not from the missed date
  assert.equal(snoozeNextFollowupDate('2026-12-20', 21, '2026-12-21'), '2027-01-11');
  assert.equal(snoozeNextFollowupDate('2026-12-21', 1, '2026-12-21'), '2026-12-22');
});

import { normalizeFollowupMethod, mergeFollowupMethods } from '../src/followupUtils.js';

test('followup methods: Email/WhatsApp aliases collapse, no duplicates', () => {
  assert.equal(normalizeFollowupMethod('Email'), 'Email跟进');
  assert.equal(normalizeFollowupMethod('邮件'), 'Email跟进');
  assert.equal(normalizeFollowupMethod('WhatsApp'), 'WhatsApp跟进');
  assert.deepEqual(
    mergeFollowupMethods(['Email跟进', 'WhatsApp跟进'], ['Email', 'WhatsApp跟进', '邮件', '微信']),
    ['Email跟进', 'WhatsApp跟进', '微信']
  );
});

test('snooze options land correctly (1/3/7/14/21 days)', () => {
  assert.equal(snoozeNextFollowupDate('2026-12-21', 3, '2026-12-21'), '2026-12-24');
  assert.equal(snoozeNextFollowupDate('2026-12-21', 7, '2026-12-21'), '2026-12-28');
  assert.equal(snoozeNextFollowupDate('2026-12-21', 14, '2026-12-21'), '2027-01-04');
});
