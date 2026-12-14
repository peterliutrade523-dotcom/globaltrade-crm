// Pure sync / import helpers for GlobalTrade CRM (phase-0 stop-bleeding).
// Kept free of React and browser APIs so they can be unit-tested with node --test.

export function serializeMeta(value) {
  return JSON.stringify(value === undefined ? null : value);
}

/**
 * Guards crm_meta whole-package uploads against the "sync echo":
 * a value that was just pulled from the cloud must never be uploaded back,
 * otherwise every polling client re-writes its (possibly stale) snapshot
 * over teammates' newer edits. Only values that differ from the last known
 * cloud snapshot are uploaded. Keys whose upload failed are marked dirty so
 * the next cloud pull does not overwrite the unsynced local change.
 */
export class MetaSyncGuard {
  constructor() {
    this.snapshots = new Map(); // metaKey -> serialized last known cloud value
    this.dirtyKeys = new Set(); // metaKey with a local change not yet confirmed in cloud
    this.versions = new Map(); // metaKey -> crm_meta.version (phase 1+2 optimistic lock)
  }

  markCloud(key, value, version) {
    this.snapshots.set(key, serializeMeta(value));
    if (Number.isFinite(Number(version))) this.versions.set(key, Number(version));
  }

  versionOf(key) {
    return this.versions.has(key) ? this.versions.get(key) : null;
  }

  hasSnapshot(key) {
    return this.snapshots.has(key);
  }

  shouldUpload(key, value) {
    return this.snapshots.get(key) !== serializeMeta(value);
  }

  markUploaded(key, value, version) {
    this.snapshots.set(key, serializeMeta(value));
    if (Number.isFinite(Number(version))) this.versions.set(key, Number(version));
    this.dirtyKeys.delete(key);
  }

  markDirty(key) {
    this.dirtyKeys.add(key);
  }

  clearDirty(key) {
    this.dirtyKeys.delete(key);
  }

  isDirty(key) {
    return this.dirtyKeys.has(key);
  }
}

function toTime(value) {
  const t = Date.parse(value || "");
  return Number.isFinite(t) ? t : 0;
}

/**
 * Merge local customers with cloud rows without wiping unsynced local work.
 * - Records in dirtyIds (created/edited locally, not yet confirmed in cloud)
 * always win over the cloud snapshot and survive even if absent in cloud.
 * - Otherwise the record with the newer updatedAt wins, so a stale page
 * cannot resurrect a soft-deleted customer or roll back a newer edit
 * just by syncing.
 * - Local-only records that are not dirty are dropped (cloud is truth for
 * records this browser has no pending write for).
 */
export function mergeCustomers(localList, cloudRows, dirtyIds = new Set(), tombstoneIds = new Set()) {
  const dirty = dirtyIds instanceof Set ? dirtyIds : new Set(dirtyIds || []);
  const tombstones =
    tombstoneIds instanceof Set ? tombstoneIds : new Set(tombstoneIds || []);
  const localMap = new Map();
  (Array.isArray(localList) ? localList : []).forEach((c) => {
    if (c && c.id) localMap.set(c.id, c);
  });

  const result = [];
  const seen = new Set();
  (Array.isArray(cloudRows) ? cloudRows : []).forEach((row) => {
    const item = row && row.payload ? row.payload : row;
    if (!item || !item.id || seen.has(item.id) || tombstones.has(item.id)) return;
    seen.add(item.id);
    let cloudItem = { ...item };
    if (row && row.owner_id) cloudItem.ownerId = row.owner_id;
    if (row && Number.isFinite(Number(row.version))) cloudItem.version = Number(row.version);
    if (row && row.updated_at && toTime(row.updated_at) > toTime(cloudItem.updatedAt)) {
      cloudItem.updatedAt = row.updated_at;
    }
    const localItem = localMap.get(item.id);
    const localVersion = Number(localItem?.version) || 0;
    const cloudVersion = Number(cloudItem.version) || 0;
    if (
      localItem &&
      !tombstones.has(item.id) &&
      (dirty.has(item.id) ||
        localVersion > cloudVersion ||
        (localVersion === cloudVersion &&
          toTime(localItem.updatedAt) > toTime(cloudItem.updatedAt)))
    ) {
      result.push(localItem);
    } else {
      result.push(cloudItem);
    }
  });

  localMap.forEach((localItem, id) => {
    if (!seen.has(id) && dirty.has(id) && !tombstones.has(id)) {
      result.unshift(localItem);
    }
  });

  return result;
}

/** Fetch every page until a short page comes back (PostgREST caps rows per request). */
export async function fetchAllPages(
  fetchPage,
  pageSize = 1000,
  maxPages = 1000,
) {
  const all = [];
  for (let page = 0; page < maxPages; page += 1) {
    const rows = await fetchPage(pageSize, page * pageSize);
    if (!Array.isArray(rows) || rows.length === 0) break;
    all.push(...rows);
    if (rows.length < pageSize) break;
  }
  return all;
}

export function chunkArray(list, size = 100) {
  const chunks = [];
  const arr = Array.isArray(list) ? list : [];
  for (let i = 0; i < arr.length; i += size) {
    chunks.push(arr.slice(i, i + size));
  }
  return chunks;
}

export function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s\-_.,'’"()（）[\]/\\]+/g, "");
}

export function normalizeEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

export function normalizePhone(value) {
  const digits = String(value || "")
    .replace(/\D/g, "")
    .replace(/^00/, "");
  // Compare on the trailing digits so +86 / country-code differences still match.
  return digits.length > 9 ? digits.slice(-9) : digits;
}

function duplicateReason(candidate, existing) {
  const codeA = String(candidate.customerCode || "")
    .trim()
    .toUpperCase();
  const codeB = String(existing.customerCode || "")
    .trim()
    .toUpperCase();
  if (codeA && codeB && codeA === codeB) return "客户编号相同";

  const emailA = normalizeEmail(candidate.email);
  const emailB = normalizeEmail(existing.email);
  if (emailA && emailB && emailA === emailB) return "邮箱相同";

  const companyA = normalizeText(candidate.companyName);
  const companyB = normalizeText(existing.companyName);
  if (!companyA || companyA !== companyB) return "";

  const phoneA = normalizePhone(candidate.phone);
  const phoneB = normalizePhone(existing.phone);
  if (phoneA && phoneB && phoneA === phoneB) return "公司名+电话相同";

  const contactA = normalizeText(candidate.contactName);
  const contactB = normalizeText(existing.contactName);
  if (contactA && contactB && contactA === contactB) return "公司名+联系人相同";

  const candidateHasContact = Boolean(emailA || phoneA || contactA);
  const existingHasContact = Boolean(emailB || phoneB || contactB);
  if (!candidateHasContact || !existingHasContact) return "公司名相同";
  return "";
}

/**
 * Split imported candidates into accepted vs duplicates, checking against
 * existing customers (including recycle-bin records) and within the file.
 */
export function dedupeImportedCustomers(candidates, existingCustomers) {
  const pool = [...(Array.isArray(existingCustomers) ? existingCustomers : [])];
  const accepted = [];
  const duplicates = [];
  (Array.isArray(candidates) ? candidates : []).forEach((candidate) => {
    let reason = "";
    for (const existing of pool) {
      reason = duplicateReason(candidate, existing);
      if (reason) break;
    }
    if (reason) {
      duplicates.push({ customer: candidate, reason });
    } else {
      accepted.push(candidate);
      pool.push(candidate);
    }
  });
  return { accepted, duplicates };
}

/** Quote a CSV cell and neutralize spreadsheet formula injection (= + - @...). */
export function escapeCsvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function stripMemberPasswords(members) {
  return (Array.isArray(members) ? members : []).map((member) => {
    if (!member || typeof member !== "object") return member;
    const { password: _password, ...rest } = member;
    return rest;
  });
}

/**
 * Restoring a backup must not wipe or roll back passwords: new backups carry
 * no password field at all, so keep the current password for known member ids.
 */
export function mergeRestoredMembers(restoredMembers, currentMembers) {
  const currentById = new Map(
    (Array.isArray(currentMembers) ? currentMembers : []).map((m) => [m.id, m]),
  );
  return (Array.isArray(restoredMembers) ? restoredMembers : []).map(
    (member) => {
      const current = currentById.get(member.id);
      if (current) return { ...member, password: current.password || "" };
      return { ...member, password: member.password || "" };
    },
  );
}

export function newId(prefix) {
  const uuid =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${uuid}`;
}


/** Map a profiles row (phase 1+2) to the member shape the UI already uses. */
export function profileToMember(profile) {
  if (!profile || !profile.id) return null;
  return {
    id: profile.id,
    name: profile.name || profile.email || '未命名成员',
    email: profile.email || '',
    role: profile.role === 'admin' ? 'ADMIN' : 'SALES',
    region: profile.region || '',
    isActive: profile.is_active !== false,
  };
}

/** Hard delete (彻底删除) is admin-only; RLS enforces the same rule server-side. */
export function canHardDelete(member) {
  return Boolean(member && member.role === 'ADMIN' && member.isActive !== false);
}

/**
 * Decide what an optimistic-lock write result means.
 * rows = representation returned by PostgREST; empty means the version
 * predicate matched nothing (someone else wrote first, or row is gone).
 */
export function classifyVersionedWrite(rows) {
  return Array.isArray(rows) && rows.length > 0 ? 'ok' : 'conflict';
}

/**
 * Phone + password login (user-confirmed, free): the mobile number is
 * normalized and mapped to an internal synthetic email for Supabase Auth
 * password login (86<number>@phone.gangchuang-crm.local). No SMS provider,
 * no real email is ever sent; users only see phone + password.
 */
export function normalizeLoginIdentifier(input) {
  const raw = String(input || '').trim();
  if (raw.includes('@')) {
    return { type: 'email', authEmail: raw.toLowerCase(), display: raw.toLowerCase() };
  }
  const digits = raw.replace(/\D/g, '').replace(/^00/, '');
  const national = digits.startsWith('86') && digits.length === 13 ? digits.slice(2) : digits;
  if (/^1[3-9]\d{9}$/.test(national)) {
    return {
      type: 'phone',
      authEmail: `86${national}@phone.gangchuang-crm.local`,
      display: `+86 ${national}`,
      phone: `+86${national}`,
    };
  }
  return { type: 'invalid', authEmail: '', display: raw };
}

/**
 * Decode a CSV file buffer to text. SheetJS XLSX.read(type:'array') guesses
 * a legacy Western codepage for CSV bytes without a BOM, which mojibakes
 * Chinese headers (公司名称 -> garbage) so header matching fails. Decode
 * ourselves instead: UTF-8 (BOM or not) first, GBK fallback for CSVs saved
 * by Chinese Windows Excel, UTF-16 when its BOM is present.
 */
export function decodeCsvBuffer(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('gbk').decode(bytes);
  }
}

/**
 * Parse CSV text into row objects keyed by the header row. Handles quoted
 * fields (embedded commas, quotes and newlines), CRLF and a leading BOM.
 */
export function parseCsvText(text) {
  const src = String(text || '').replace(/^\ufeff/, '');
  const records = [];
  let record = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      record.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      record.push(field); field = '';
      records.push(record); record = [];
    } else field += ch;
  }
  if (field !== '' || record.length > 0) { record.push(field); records.push(record); }
  const rows = records.filter((r) => r.some((c) => String(c).trim() !== ''));
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => String(h).trim());
  return rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = (cols[idx] ?? '').trim(); });
    return obj;
  });
}
