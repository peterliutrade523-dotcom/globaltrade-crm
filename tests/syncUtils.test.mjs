import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MetaSyncGuard,
  mergeCustomers,
  pruneOutboxAgainstCloud,
  fetchAllPages,
  chunkArray,
  dedupeImportedCustomers,
  escapeCsvCell,
  stripMemberPasswords,
  mergeRestoredMembers,
  mergeCustomerRecords,
  buildAutoBackupSnapshot,
  shouldWriteAutoBackup,
  normalizeFollowupMethod,
  summarizeFollowups,
  findHardDuplicateMatches,
} from "../src/syncUtils.js";

test("sync echo: three polling clients never overwrite a teammate member change", () => {
  // Fake shared cloud holding the team_members whole package.
  const cloud = { team_members: [{ id: "u1" }, { id: "u2" }, { id: "u3" }] };
  let cloudWrites = 0;

  const makeClient = () => {
    const guard = new MetaSyncGuard();
    let local = null;
    return {
      pull() {
        // Applying a cloud pull (what setTeamMembers does), then the effect fires.
        local = JSON.parse(JSON.stringify(cloud.team_members));
        guard.markCloud("team_members", local);
        this.effect();
      },
      effect() {
        if (guard.shouldUpload("team_members", local)) {
          cloud.team_members = JSON.parse(JSON.stringify(local));
          cloudWrites += 1;
          guard.markUploaded("team_members", local);
        }
      },
      edit(next) {
        local = next;
        this.effect();
      },
      get local() {
        return local;
      },
    };
  };

  const a = makeClient();
  const b = makeClient();
  const c = makeClient();
  a.pull();
  b.pull();
  c.pull();
  assert.equal(cloudWrites, 0, "pulling must not echo-upload");

  // B adds a 4th member; A and C keep polling with stale snapshots meanwhile.
  b.edit([{ id: "u1" }, { id: "u2" }, { id: "u3" }, { id: "u4" }]);
  assert.equal(cloud.team_members.length, 4);
  for (let i = 0; i < 50; i += 1) {
    a.pull();
    c.pull();
    a.effect();
    c.effect();
  }
  assert.equal(
    cloud.team_members.length,
    4,
    "stale pollers must not shrink the list",
  );
  assert.equal(cloudWrites, 1, "only the real edit is uploaded");

  // Deletion also sticks.
  b.pull();
  b.edit([{ id: "u1" }, { id: "u2" }, { id: "u3" }]);
  for (let i = 0; i < 50; i += 1) {
    a.pull();
    c.pull();
  }
  assert.equal(
    cloud.team_members.length,
    3,
    "deleted member must not resurrect",
  );
});

test("meta guard: failed upload stays dirty and differs from cloud snapshot", () => {
  const guard = new MetaSyncGuard();
  guard.markCloud("team_members", [{ id: "u1" }]);
  assert.equal(guard.shouldUpload("team_members", [{ id: "u1" }]), false);
  assert.equal(
    guard.shouldUpload("team_members", [{ id: "u1" }, { id: "u2" }]),
    true,
  );
  guard.markDirty("team_members");
  assert.equal(guard.isDirty("team_members"), true);
  guard.markUploaded("team_members", [{ id: "u1" }, { id: "u2" }]);
  assert.equal(guard.isDirty("team_members"), false);
  assert.equal(
    guard.shouldUpload("team_members", [{ id: "u1" }, { id: "u2" }]),
    false,
  );
});

test("merge: local dirty customer is not wiped by cloud snapshot", () => {
  const local = [
    { id: "c1", companyName: "Old", updatedAt: "2026-12-14T00:00:00Z" },
    {
      id: "c2",
      companyName: "New local only",
      updatedAt: "2026-12-14T01:00:00Z",
    },
  ];
  const cloud = [
    {
      id: "c1",
      payload: {
        id: "c1",
        companyName: "Old",
        updatedAt: "2026-12-14T00:00:00Z",
      },
      updated_at: "2026-12-14T00:00:00Z",
    },
  ];
  const merged = mergeCustomers(local, cloud, new Set(["c2"]));
  assert.equal(merged.length, 2);
  assert.ok(merged.some((c) => c.id === "c2"));
});

test("merge: cloud wins over non-dirty local cache on refresh", () => {
  const local = [
    { id: "c1", isDeleted: false, updatedAt: "2026-12-13T00:00:00Z" },
  ];
  const cloud = [
    {
      id: "c1",
      payload: { id: "c1", isDeleted: true, updatedAt: "2026-12-14T00:00:00Z" },
      updated_at: "2026-12-14T00:00:00Z",
    },
  ];
  const merged = mergeCustomers(local, cloud, new Set());
  assert.equal(merged[0].isDeleted, true);

  const localNewer = [
    { id: "c1", companyName: "Edited", updatedAt: "2026-12-15T00:00:00Z" },
  ];
  const merged2 = mergeCustomers(localNewer, cloud, new Set());
  assert.equal(merged2[0].companyName, undefined);
  assert.equal(merged2[0].isDeleted, true);
});

test("merge: local-only non-dirty record is dropped (cloud truth)", () => {
  const merged = mergeCustomers([{ id: "demo" }], [], new Set());
  assert.equal(merged.length, 0);
});

test("pagination: fetches beyond the 1000-row cap", async () => {
  const total = 2500;
  const fetchPage = async (limit, offset) =>
    Array.from(
      { length: Math.max(0, Math.min(limit, total - offset)) },
      (_, i) => offset + i,
    );
  const all = await fetchAllPages(fetchPage, 1000);
  assert.equal(all.length, total);
  assert.equal(all[total - 1], total - 1);
});

test("chunkArray splits import batches", () => {
  assert.deepEqual(chunkArray([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
});

test("import dedupe: code/email/company+phone/company+contact and in-file dupes", () => {
  const existing = [
    {
      id: "e1",
      customerCode: "SA-0001",
      companyName: "Acme Steel",
      contactName: "Ali",
      email: "ali@acme.com",
      phone: "+966 50 123 4567",
      country: "沙特阿拉伯",
    },
    {
      id: "e2",
      customerCode: "SA-0002",
      companyName: "Beta Co",
      contactName: "Bob",
      email: "",
      phone: "",
    },
  ];
  const candidates = [
    { companyName: "Other", customerCode: "sa-0001" },
    { companyName: "Other2", email: "ALI@acme.com" },
    { companyName: "Acme  Steel", phone: "0501234567" },
    { companyName: "beta co", contactName: "bob" },
    {
      companyName: "Gamma Ltd",
      contactName: "Gina",
      email: "gina@gamma.com",
      phone: "+966511112222",
    },
    { companyName: "Gamma Ltd", contactName: "Gina", email: "gina@gamma.com" },
    {
      companyName: "Acme Steel",
      contactName: "Different Person",
      email: "other@acme.com",
      phone: "+971599998888",
      country: "阿联酋",
    },
  ];
  const { accepted, duplicates } = dedupeImportedCustomers(
    candidates,
    existing,
  );
  assert.equal(duplicates.length, 5);
  assert.equal(
    accepted.length,
    2,
    "new company and same-name-different-country pass",
  );
});

test("import dedupe: Bahra case - same company+country, complementary contact info", () => {
  // Existing record: contact person, no email/phone. Import: email/phone,
  // no contact person. Company+phone and company+contact matching both
  // missed this before; company+country must catch it.
  const existing = [
    {
      id: "bahra-old",
      customerCode: "SA-0003",
      companyName: "Bahra Electric",
      contactName: "Mahmoud Marouf",
      email: "",
      phone: "",
      country: "沙特阿拉伯",
    },
  ];
  const candidates = [
    {
      companyName: "Bahra Electric",
      contactName: "",
      email: "info@bahra-electric.com",
      phone: "+966 12 591 1115",
      country: "沙特阿拉伯",
    },
    // Same name, country blank on the import side: still a duplicate.
    { companyName: "bahra-electric", email: "sales@bahra.example", country: "" },
    // Same name in a different country: not a duplicate.
    { companyName: "Bahra Electric", email: "info@bahra.example", country: "阿联酋" },
  ];
  const { accepted, duplicates } = dedupeImportedCustomers(candidates, existing);
  assert.equal(duplicates.length, 2);
  assert.equal(accepted.length, 1);
  assert.equal(accepted[0].country, "阿联酋");
});

test("csv escape neutralizes formula injection", () => {
  assert.equal(escapeCsvCell("=2+2"), '"\'=2+2"');
  assert.equal(escapeCsvCell("+cmd"), '"\'+cmd"');
  assert.equal(escapeCsvCell("@SUM(A1)"), '"\'@SUM(A1)"');
  assert.equal(escapeCsvCell('normal "quoted"'), '"normal ""quoted"""');
  assert.equal(escapeCsvCell(42), '"42"');
});

test("backup strips passwords; restore keeps current passwords", () => {
  const members = [
    { id: "u1", name: "A", password: "secret" },
    { id: "u2", name: "B", password: "" },
  ];
  const stripped = stripMemberPasswords(members);
  assert.ok(!("password" in stripped[0]));
  const restored = mergeRestoredMembers(stripped, members);
  assert.equal(restored[0].password, "secret");
  const restoredNew = mergeRestoredMembers(
    [{ id: "u9", name: "New" }],
    members,
  );
  assert.equal(restoredNew[0].password, "");
});

test("mergeCustomerRecords: target wins, source fills gaps, notes/followups union", () => {
  const target = {
    id: "t1",
    customerCode: "SA-0003",
    companyName: "Bahra Electric",
    contactName: "Mahmoud Marouf",
    email: "",
    phone: "",
    country: "沙特阿拉伯",
    stage: "新线索",
    score: 25,
    tier: "C",
    notes: "领英开发",
    createdAt: "2026-11-11",
    lastContact: "2026-11-11",
    customValues: { a: "keep" },
    followups: [{ id: "f1", date: "2026-11-12 09:00", summary: "old" }],
  };
  const source = {
    id: "s1",
    customerCode: "SA-0021",
    companyName: "Bahra Electric",
    contactName: "",
    email: "info@bahra-electric.com",
    phone: "+966 12 591 1115",
    country: "沙特阿拉伯",
    stage: "有效回复",
    nextFollowup: "2026-12-20",
    score: 70,
    tier: "B",
    notes: "[B级] 详细备注",
    createdAt: "2026-12-14",
    lastContact: "2026-12-14",
    customValues: { a: "overwrite?", b: "fill" },
    followups: [
      { id: "f1", date: "2026-11-12 09:00", summary: "old" },
      { id: "f2", date: "2026-12-14 10:00", summary: "new" },
    ],
  };
  const merged = mergeCustomerRecords(target, source);
  assert.equal(merged.id, "t1");
  assert.equal(merged.customerCode, "SA-0003");
  assert.equal(merged.contactName, "Mahmoud Marouf", "target value wins");
  assert.equal(merged.email, "info@bahra-electric.com", "source fills gap");
  assert.equal(merged.phone, "+966 12 591 1115");
  assert.equal(merged.stage, "新线索", "non-empty target stage wins");
  assert.equal(merged.nextFollowup, "2026-12-20");
  assert.equal(merged.score, 25, "target score kept when present");
  assert.ok(merged.notes.includes("领英开发"));
  assert.ok(merged.notes.includes("【合并自 SA-0021】"));
  assert.ok(merged.notes.includes("[B级] 详细备注"));
  assert.equal(merged.followups.length, 2, "followups unioned by id");
  assert.equal(merged.followups[0].id, "f2", "newest followup first");
  assert.deepEqual(merged.customValues, { a: "keep", b: "fill" });
  assert.equal(merged.createdAt, "2026-11-11", "earliest createdAt");
  assert.equal(merged.lastContact, "2026-12-14", "latest lastContact");

  // Retrying the same merge must not duplicate the source notes.
  const retried = mergeCustomerRecords(merged, source);
  assert.equal(retried.notes, merged.notes);
});

test("auto backup snapshot strips passwords and daily gate works", () => {
  const snapshot = buildAutoBackupSnapshot(
    {
      customers: [{ id: "c1", companyName: "Acme" }],
      teamMembers: [{ id: "u1", name: "Peter", password: "secret" }],
      currentUserId: "u1",
      transferRequests: [],
      scoringDimensions: [{ id: "d1" }],
      codeRules: { digits: 4 },
      usedCodesHistory: ["SA-0001"],
      customFieldsConfig: { fieldOrder: [] },
      followupMethods: ["邮件"],
    },
    "2026-12-15T02:00:00.000Z",
  );
  assert.equal(snapshot.exportedAt, "2026-12-15T02:00:00.000Z");
  assert.equal(snapshot.passwordsStripped, true);
  assert.equal(snapshot.data.customers.length, 1);
  assert.ok(!("password" in snapshot.data.teamMembers[0]));
  assert.ok(!JSON.stringify(snapshot).includes("secret"));

  assert.equal(shouldWriteAutoBackup(null, "2026-12-15"), true);
  assert.equal(shouldWriteAutoBackup({}, "2026-12-15"), true);
  assert.equal(
    shouldWriteAutoBackup({ exportedAt: "2026-12-14T02:00:00.000Z" }, "2026-12-15"),
    true,
    "yesterday's backup is stale",
  );
  assert.equal(
    shouldWriteAutoBackup({ exportedAt: "2026-12-15T02:00:00.000Z" }, "2026-12-15"),
    false,
    "same day: do not rewrite",
  );
});

test("daily follow-up board: method normalization covers common spellings", () => {
  assert.equal(normalizeFollowupMethod("Email").key, "email");
  assert.equal(normalizeFollowupMethod("邮件").key, "email");
  assert.equal(normalizeFollowupMethod("WhatsApp").key, "whatsapp");
  assert.equal(normalizeFollowupMethod("LinkedIn消息").key, "linkedin");
  assert.equal(normalizeFollowupMethod("领英").key, "linkedin");
  assert.equal(normalizeFollowupMethod("WeChat").key, "wechat");
  assert.equal(normalizeFollowupMethod("微信").key, "wechat");
  assert.equal(normalizeFollowupMethod("Phone Call").key, "phone");
  assert.equal(normalizeFollowupMethod("电话").key, "phone");
  assert.equal(normalizeFollowupMethod("Facebook消息").key, "facebook");
  assert.equal(normalizeFollowupMethod("面谈").key, "meeting");
  const other = normalizeFollowupMethod("展会");
  assert.equal(other.key, "other");
  assert.equal(other.raw, "展会", "unknown method keeps its original label");
  assert.equal(normalizeFollowupMethod("").raw, "未填写");
});

test("daily follow-up board: dedupes customers, counts records, week and month", () => {
  // 2026-12-15 is a Tuesday; its week is Mon 2026-12-14 .. Sun 2026-12-20.
  const customers = [
    {
      id: "c1",
      customerCode: "SA-0013",
      followups: [
        { id: "f1", date: "2026-12-15 14:42", method: "Email", summary: "回信确认需求" },
        { id: "f2", date: "2026-12-15 15:00", method: "WhatsApp", summary: "自我介绍" },
        { id: "f3", date: "2026-12-14", method: "Email", summary: "首封开发信" },
        { id: "f4", date: "2026-12-01", method: "领英", summary: "月初联系" },
        { id: "f5", date: "2026-11-30", method: "Email", summary: "上月记录" },
      ],
    },
    {
      id: "c2",
      customerCode: "SA-0006",
      followups: [
        { id: "f6", date: "2026-12-15", method: "邮件", summary: "开发信" },
        { id: "f7", date: "2026-12-15", method: "展会", summary: "展会见面" },
      ],
    },
    { id: "c3", customerCode: "SA-0007", followups: [] },
    { id: "c4", customerCode: "SA-0008" },
  ];

  const board = summarizeFollowups(customers, "2026-12-15");
  assert.equal(board.customerCount, 2, "same customer twice in a day counts once");
  assert.equal(board.recordCount, 4, "every record counts");
  assert.equal(board.methodCounts.email, 2);
  assert.equal(board.methodCounts.whatsapp, 1);
  assert.equal(board.methodCounts.other, 1);
  assert.deepEqual(board.otherRawCounts, { "展会": 1 });
  assert.equal(board.entries.length, 4);
  assert.equal(board.entries[0].entryId, "f2", "newest first");
  assert.equal(board.entries[0].customer.id, "c1");

  assert.equal(board.week.start, "2026-12-14");
  assert.equal(board.week.end, "2026-12-20");
  assert.equal(board.week.customerCount, 2);
  assert.equal(board.week.recordCount, 5);
  assert.equal(board.month.customerCount, 2);
  assert.equal(board.month.recordCount, 6, "November record excluded");

  const empty = summarizeFollowups(customers, "2026-12-16");
  assert.equal(empty.customerCount, 0);
  assert.equal(empty.recordCount, 0);
  assert.equal(empty.week.recordCount, 5, "week total still covers the week");
});

test("merge: stale dirty local (old code) does not display over newer cloud", () => {
  const local = [{ id: "c1", customerCode: "SA-0059", version: 3 }];
  const cloud = [{ id: "c1", version: 5, payload: { id: "c1", customerCode: "SA-0056", version: 5 } }];
  const merged = mergeCustomers(local, cloud, new Set(["c1"]));
  assert.equal(merged[0].customerCode, "SA-0056");
});

test("merge: genuine pending edit based on current cloud version still wins", () => {
  const local = [{ id: "c1", customerCode: "SA-0038", companyName: "Edited", version: 5 }];
  const cloud = [{ id: "c1", version: 5, payload: { id: "c1", customerCode: "SA-0038", version: 5 } }];
  const merged = mergeCustomers(local, cloud, new Set(["c1"]));
  assert.equal(merged[0].companyName, "Edited");
});

test("prune: outbox entries superseded by cloud are dropped, current-base kept", () => {
  const outbox = {
    stale: { customer: { id: "stale", customerCode: "SA-0059", version: 3 }, queuedAt: "2026-12-21T00:00:00Z" },
    fresh: { customer: { id: "fresh", companyName: "New edit", version: 5 }, queuedAt: "2026-12-21T01:00:00Z" },
    synced: { customer: { id: "synced", companyName: "Same", version: 2 }, queuedAt: "2026-12-21T00:00:00Z" },
    brandNew: { customer: { id: "brandNew", companyName: "Offline new" }, queuedAt: "2026-12-21T01:00:00Z" },
  };
  const cloud = [
    { id: "stale", version: 6, payload: { id: "stale", customerCode: "SA-0056", version: 6 } },
    { id: "fresh", version: 5, payload: { id: "fresh", companyName: "Old", version: 5 } },
    { id: "synced", version: 4, payload: { id: "synced", companyName: "Same", version: 4 } },
  ];
  const { outbox: kept, droppedStale, droppedSynced } = pruneOutboxAgainstCloud(outbox, cloud);
  assert.deepEqual(droppedStale, ["stale"]);
  assert.deepEqual(droppedSynced, ["synced"]);
  assert.deepEqual(Object.keys(kept).sort(), ["brandNew", "fresh"]);
});

import { isUniqueCodeError, tempCodeFor, freedTrashCode } from '../src/syncUtils.js';
test('unique code error detection and renumber helpers', () => {
  assert.equal(isUniqueCodeError(new Error('Supabase 请求失败 (409)：{"code":"23505"}')), true);
  assert.equal(isUniqueCodeError(new Error('network down')), false);
  assert.notEqual(tempCodeFor('abc-123'), tempCodeFor('xyz-789'));
  assert.ok(freedTrashCode('SA-0038', 'id-abcdef').startsWith('SA-0038-DEL-'));
});

test('auth expiry detection, backoff, pending is not error', async () => {
  const { isAuthExpiredError, syncBackoffDelay, syncStatusFor } = await import('../src/syncUtils.js');
  assert.equal(isAuthExpiredError(new Error('Supabase 请求失败 (401)：{"code":"PGRST303","message":"JWT expired"}')), true);
  assert.equal(isAuthExpiredError(new Error('network down')), false);
  assert.deepEqual([0,1,2,3,9].map(syncBackoffDelay), [15000,30000,60000,120000,120000]);
  assert.equal(syncStatusFor({ failed: false, pending: 4 }), 'SYNCING');
  assert.equal(syncStatusFor({ failed: true, pending: 4 }), 'ERROR');
  assert.equal(syncStatusFor({ failed: false, pending: 0 }), 'SYNCED');
});

test('duplicate warning: trash records never trigger, active still do', async () => {
  const { findDuplicateMatches } = await import('../src/syncUtils.js');
  const form = { companyName: 'Osos Al Benaa', phone: '+966 56 370 2823', email: 'info@ososalbenaa.com' };
  const trash = { id: 't1', customerCode: 'SA-0038', companyName: 'Mohammed zafar', phone: '+966563702823', isDeleted: true, deletedAt: '2026-12-21T06:51:00Z' };
  const self = { id: 's1', customerCode: 'SA-0007', companyName: 'Osos Al Benaa', phone: '+966563702823', email: 'info@ososalbenaa.com' };
  // Editing SA-0007 with only its trashed twin present: no warning.
  assert.deepEqual(findDuplicateMatches(form, [self, trash], 's1'), []);
  // Same phone on an active record still warns.
  const active = { id: 'a1', customerCode: 'SA-0099', companyName: 'Other Co', phone: '966563702823' };
  const m = findDuplicateMatches(form, [self, trash, active], 's1');
  assert.equal(m.length, 1);
  assert.equal(m[0].customerCode, 'SA-0099');
  assert.deepEqual(m[0].reasons, ['电话/WhatsApp']);
});

test("hard duplicate: same email or phone/WhatsApp (symbols stripped, cross-field) blocks", () => {
  const existing = [{ id: "c1", customerCode: "SA-0001", companyName: "A", email: "Info@A.com", phone: "+966 55 123 4567", whatsapp: "" }];
  assert.equal(findHardDuplicateMatches({ email: "info@a.com" }, existing, null)[0].customerCode, "SA-0001");
  assert.equal(findHardDuplicateMatches({ whatsapp: "+966551234567" }, existing, null).length, 1);
  assert.equal(findHardDuplicateMatches({ phone: "00966551234567" }, existing, null).length, 1);
  assert.equal(findHardDuplicateMatches({ email: "b@b.com", phone: "+966550000000" }, existing, null).length, 0);
  // Editing the same record is not a duplicate; trash does not block.
  assert.equal(findHardDuplicateMatches({ email: "info@a.com" }, existing, "c1").length, 0);
  assert.equal(findHardDuplicateMatches({ email: "info@a.com" }, [{ ...existing[0], isDeleted: true }], null).length, 0);
  // Import dedupe also cross-compares WhatsApp vs phone.
  const { accepted, duplicates } = dedupeImportedCustomers(
    [{ companyName: "B", whatsapp: "+966551234567" }], existing);
  assert.equal(accepted.length, 0); assert.equal(duplicates.length, 1);
});

test("merge keeps source code as searchable alias", () => {
  const merged = mergeCustomerRecords(
    { id: "t", customerCode: "SA-0001", followups: [] },
    { id: "s", customerCode: "SA-0009", codeAliases: ["UN-0002"], followups: [] });
  assert.deepEqual(merged.codeAliases.sort(), ["SA-0009", "UN-0002"]);
});
