import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allocateNextCode, maxSeqForPrefix, parseCustomerCode, normalizeDefaultCountryCode, UNKNOWN_COUNTRY_CODE } from '../src/codeUtils.js';

const codes = (list) => list.map((customerCode) => ({ customerCode }));

test('parse and max seq', () => {
  assert.deepEqual(parseCustomerCode('sa-0050'), { prefix: 'SA', seq: 50 });
  assert.equal(parseCustomerCode('nonsense'), null);
  assert.equal(maxSeqForPrefix('SA', codes(['SA-0001', 'SA-0050', 'AE-0009'])), 50);
});

test('stale counter/history gap is not skipped: SA up to 0050 allocates 0051', () => {
  // Regression: counter remembered 53 after renumbering down to 0050, so new
  // customers jumped to SA-0053 leaving 0051/0052 empty.
  const existing = Array.from({ length: 50 }, (_, i) => `SA-${String(i + 1).padStart(4, '0')}`);
  assert.equal(allocateNextCode('SA', 4, existing).code, 'SA-0051');
});

test('after deleting the highest customer, next add does not skip', () => {
  const before = codes(['SA-0001', 'SA-0002', 'SA-0003']);
  assert.equal(allocateNextCode('SA', 4, before.map((c) => c.customerCode)).code, 'SA-0004');
  const afterDelete = before.slice(0, 2); // SA-0003 deleted
  assert.equal(allocateNextCode('SA', 4, afterDelete.map((c) => c.customerCode)).code, 'SA-0003');
});

test('after merge + renumber closing a gap, next add stays sequential', () => {
  // SA-0038 merged away, 0039..0050 shifted down: now continuous to 0049,
  // with 0053..0060 still present above the old gap.
  const list = [
    ...Array.from({ length: 49 }, (_, i) => `SA-${String(i + 1).padStart(4, '0')}`),
    'SA-0053', 'SA-0054', 'SA-0055', 'SA-0056', 'SA-0057', 'SA-0058', 'SA-0059', 'SA-0060',
  ];
  // Max+1 rule: next is after the current maximum, never a duplicate.
  assert.equal(allocateNextCode('SA', 4, list).code, 'SA-0061');
  // Once the tail is also shifted to close gaps (continuous to 0057):
  const closed = Array.from({ length: 57 }, (_, i) => `SA-${String(i + 1).padStart(4, '0')}`);
  assert.equal(allocateNextCode('SA', 4, closed).code, 'SA-0058');
});

test('batch allocation stays sequential and per-country', () => {
  const taken = ['EG-0001', 'PK-0001', 'PK-0002'];
  const a = allocateNextCode('PK', 4, taken); taken.push(a.code);
  const b = allocateNextCode('PK', 4, taken);
  assert.equal(a.code, 'PK-0003');
  assert.equal(b.code, 'PK-0004');
  assert.equal(allocateNextCode('EG', 4, taken).code, 'EG-0002');
  assert.equal(allocateNextCode('QA', 4, taken).code, 'QA-0001');
});

test('unknown-country default is UN; legacy stored GL migrates to UN', () => {
  assert.equal(UNKNOWN_COUNTRY_CODE, 'UN');
  assert.equal(normalizeDefaultCountryCode('GL'), 'UN');
  assert.equal(normalizeDefaultCountryCode('gl'), 'UN');
  assert.equal(normalizeDefaultCountryCode(''), 'UN');
  assert.equal(normalizeDefaultCountryCode(null), 'UN');
  assert.equal(normalizeDefaultCountryCode(undefined), 'UN');
  assert.equal(normalizeDefaultCountryCode('UN'), 'UN');
  // An explicitly configured other default is respected.
  assert.equal(normalizeDefaultCountryCode('sa'), 'SA');
});
