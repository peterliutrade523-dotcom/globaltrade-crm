import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MetaSyncGuard, mergeCustomers, profileToMember, canHardDelete,
  classifyVersionedWrite, normalizeLoginIdentifier,
} from '../src/syncUtils.js';

test('profileToMember maps roles and never carries a password', () => {
  const m = profileToMember({ id: 'u1', email: 'a@b.com', name: 'A', role: 'admin', region: 'SA', is_active: true });
  assert.equal(m.role, 'ADMIN');
  assert.equal('password' in m, false);
  assert.equal(profileToMember({ id: 'u2', role: 'sales', is_active: false }).isActive, false);
});

test('hard delete is admin-only and inactive admin cannot', () => {
  assert.equal(canHardDelete({ role: 'ADMIN', isActive: true }), true);
  assert.equal(canHardDelete({ role: 'SALES', isActive: true }), false);
  assert.equal(canHardDelete({ role: 'ADMIN', isActive: false }), false);
  assert.equal(canHardDelete(null), false);
});

test('versioned write classification', () => {
  assert.equal(classifyVersionedWrite([{ id: 'x', version: 3 }]), 'ok');
  assert.equal(classifyVersionedWrite([]), 'conflict');
  assert.equal(classifyVersionedWrite(null), 'conflict');
});

test('merge: higher cloud version wins, tombstone never resurrects', () => {
  const local = [
    { id: 'c1', companyName: 'Old', version: 2, updatedAt: '2026-12-14T10:00:00Z' },
    { id: 'c2', companyName: 'Gone', version: 5, updatedAt: '2026-12-14T10:00:00Z' },
  ];
  const cloud = [
    { id: 'c1', version: 3, owner_id: 'owner-uuid', updated_at: '2026-12-14T09:00:00Z',
      payload: { id: 'c1', companyName: 'New', version: 2, updatedAt: '2026-12-14T09:00:00Z' } },
    { id: 'c2', version: 6, updated_at: '2026-12-14T11:00:00Z',
      payload: { id: 'c2', companyName: 'Gone' } },
  ];
  const merged = mergeCustomers(local, cloud, new Set(['c2']), new Set(['c2']));
  assert.equal(merged.length, 1);
  assert.equal(merged[0].companyName, 'New');
  assert.equal(merged[0].version, 3);
  assert.equal(merged[0].ownerId, 'owner-uuid');
});

test('meta guard tracks optimistic-lock versions', () => {
  const g = new MetaSyncGuard();
  g.markCloud('code_rules', { a: 1 }, 4);
  assert.equal(g.versionOf('code_rules'), 4);
  assert.equal(g.shouldUpload('code_rules', { a: 1 }), false);
  g.markUploaded('code_rules', { a: 2 }, 5);
  assert.equal(g.versionOf('code_rules'), 5);
});

test('login identifier: phone maps to internal auth email', () => {
  assert.deepEqual(normalizeLoginIdentifier(' Peter@GangChuangMachine.com '),
    { type: 'email', authEmail: 'peter@gangchuangmachine.com', display: 'peter@gangchuangmachine.com' });
  const phone = normalizeLoginIdentifier('+86 134-0316-1956');
  assert.equal(phone.type, 'phone');
  assert.equal(phone.authEmail, '8613403161956@phone.gangchuang-crm.local');
  assert.equal(normalizeLoginIdentifier('13403161956').authEmail, phone.authEmail);
  assert.equal(normalizeLoginIdentifier('12345').type, 'invalid');
});
