import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MetaSyncGuard,
  mergeCustomers,
  fetchAllPages,
  chunkArray,
  dedupeImportedCustomers,
  escapeCsvCell,
  stripMemberPasswords,
  mergeRestoredMembers,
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

test("merge: newer updatedAt wins, soft-delete is not resurrected by stale local", () => {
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
  assert.equal(merged2[0].companyName, "Edited");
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
      phone: "+966599998888",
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
    "new company and same-company-different-contact branch pass",
  );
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
