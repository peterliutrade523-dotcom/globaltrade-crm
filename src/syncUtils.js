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
 * Merge local customers with cloud rows, cloud authoritative.
 * - A dirty record wins only while based on the current cloud version;
 * if cloud version has moved past it, the stale local copy is dropped
 * from display in favour of cloud.
 * - Non-dirty local cache never wins over cloud on load/refresh.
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
    // Cloud is authoritative on load/refresh. A pending local edit only
    // wins while it is based on the current cloud version; once cloud has
    // moved past that base version the local copy is stale and must not
    // be displayed (or uploaded) over the cloud record.
    if (
      localItem &&
      !tombstones.has(item.id) &&
      dirty.has(item.id) &&
      localVersion >= cloudVersion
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

/**
 * Drop outbox entries the cloud has already superseded: cloud version past
 * the entry's base version, or (no versions) cloud updated after the entry
 * was queued with different content. Identical payload = already synced.
 * Genuine pending edits based on the current cloud version are kept.
 */
export function pruneOutboxAgainstCloud(outbox, cloudRows) {
  const cloudMap = new Map();
  (Array.isArray(cloudRows) ? cloudRows : []).forEach((row) => {
    const item = row && row.payload ? row.payload : row;
    if (item && item.id) cloudMap.set(item.id, { item, row });
  });
  const kept = {};
  const droppedStale = [];
  const droppedSynced = [];
  Object.entries(outbox && typeof outbox === 'object' ? outbox : {}).forEach(([id, entry]) => {
    const customer = entry?.customer;
    const cloud = cloudMap.get(id);
    if (!customer || !cloud) { kept[id] = entry; return; }
    const cloudVersion = Number(cloud.row?.version ?? cloud.item.version) || 0;
    const baseVersion = Number(customer.version) || 0;
    const sameContent = serializeMeta({ ...customer, version: undefined, updatedAt: undefined }) ===
      serializeMeta({ ...cloud.item, version: undefined, updatedAt: undefined });
    if (sameContent) { droppedSynced.push(id); return; }
    if (cloudVersion > baseVersion) { droppedStale.push(id); return; }
    if (cloudVersion === 0 && baseVersion === 0) {
      const cloudTime = toTime(cloud.row?.updated_at || cloud.item.updatedAt);
      const queuedTime = toTime(entry.queuedAt || customer.updatedAt);
      if (cloudTime > queuedTime) { droppedStale.push(id); return; }
    }
    kept[id] = entry;
  });
  return { outbox: kept, droppedStale, droppedSynced };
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

const COUNTRY_ALIASES = {
  沙特: "沙特阿拉伯",
  saudiarabia: "沙特阿拉伯",
  ksa: "沙特阿拉伯",
  阿联酋: "阿拉伯联合酋长国",
  uae: "阿拉伯联合酋长国",
  unitedarabemirates: "阿拉伯联合酋长国",
};

export function normalizeCountry(value) {
  const normalized = normalizeText(value);
  return COUNTRY_ALIASES[normalized] || normalized;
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

  const phonesA = [candidate.phone, candidate.whatsapp].map(normalizePhone).filter(Boolean);
  const phonesB = [existing.phone, existing.whatsapp].map(normalizePhone).filter(Boolean);
  if (phonesA.some((a) => phonesB.includes(a))) return "电话/WhatsApp相同";

  const companyA = normalizeText(candidate.companyName);
  const companyB = normalizeText(existing.companyName);
  if (!companyA || companyA !== companyB) return "";

  // Same normalized company name in the same country (or country unknown on
  // either side) is a duplicate even when the contact details differ or are
  // complementary -- e.g. the Bahra case: existing record had a contact
  // person but no email, the import had email/phone but no contact person,
  // so company+phone / company+contact matching both missed. Same name in
  // two different countries is NOT a duplicate.
  const countryA = normalizeCountry(candidate.country);
  const countryB = normalizeCountry(existing.country);
  if (!countryA || !countryB || countryA === countryB) {
    // CRM is per-person: same company with two different named contacts
    // (and different phones when both present) are separate records.
    const contactA = normalizeText(candidate.contactName);
    const contactB = normalizeText(existing.contactName);
    const phoneA = normalizePhone(candidate.phone);
    const phoneB = normalizePhone(existing.phone);
    if (
      contactA &&
      contactB &&
      contactA !== contactB &&
      (!phoneA || !phoneB || phoneA !== phoneB)
    ) {
      return "";
    }
    return "公司名+国家相同";
  }
  return "";
}


/**
 * Suspected-duplicate matches for the customer form (company / phone / email).
 * Recycle-bin (deleted) records never trigger the warning: a merged-away
 * record sitting in trash must not flag its surviving twin. Active records
 * still match, and the record being edited is excluded by id.
 */
export function findDuplicateMatches(form, existingCustomers, editingId) {
  const comp = String(form?.companyName || "").trim().toLowerCase();
  const phoneDigits = String(form?.phone || "").replace(/\D/g, "");
  const email = String(form?.email || "").trim().toLowerCase();
  if (!comp && phoneDigits.length < 6 && !email) return [];
  const matches = [];
  (Array.isArray(existingCustomers) ? existingCustomers : []).forEach((c) => {
    if (!c || c.isDeleted || c.deletedAt) return;
    if (editingId && c.id === editingId) return;
    const reasons = [];
    if (comp && String(c.companyName || "").trim().toLowerCase() === comp) reasons.push("公司名称");
    if (phoneDigits.length >= 6) {
      const cDigits = String(c.phone || "").replace(/\D/g, "");
      if (cDigits && (cDigits === phoneDigits || (cDigits.length >= 6 && (cDigits.endsWith(phoneDigits) || phoneDigits.endsWith(cDigits))))) {
        reasons.push("电话/WhatsApp");
      }
    }
    if (email && String(c.email || "").trim().toLowerCase() === email) reasons.push("邮箱");
    if (reasons.length > 0) {
      matches.push({ id: c.id, customerCode: c.customerCode, companyName: c.companyName, ownerName: c.ownerName, reasons });
    }
  });
  return matches;
}

/**
 * Hard duplicates (user rule 2026-12-23): same email or same phone/WhatsApp
 * (symbols stripped, phone and WhatsApp cross-compared) as an active record
 * blocks creating a second record. Company-name similarity stays a warning
 * (findDuplicateMatches), since one company may have several contacts.
 */
export function findHardDuplicateMatches(form, existingCustomers, editingId) {
  const email = normalizeEmail(form?.email);
  const phones = [form?.phone, form?.whatsapp].map(normalizePhone).filter((v) => v.length >= 6);
  if (!email && phones.length === 0) return [];
  const matches = [];
  (Array.isArray(existingCustomers) ? existingCustomers : []).forEach((c) => {
    if (!c || c.isDeleted || c.deletedAt) return;
    if (editingId && c.id === editingId) return;
    const reasons = [];
    if (email && normalizeEmail(c.email) === email) reasons.push("邮箱相同");
    const cPhones = [c.phone, c.whatsapp].map(normalizePhone).filter(Boolean);
    if (phones.some((v) => cPhones.includes(v))) reasons.push("电话/WhatsApp相同");
    if (reasons.length > 0) {
      matches.push({ id: c.id, customerCode: c.customerCode, companyName: c.companyName, contactName: c.contactName, reasons });
    }
  });
  return matches;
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

const MERGE_FILL_FIELDS = [
  "contactName",
  "jobTitle",
  "phone",
  "email",
  "website",
  "linkedin",
  "whatsapp",
  "facebook",
  "instagram",
  "country",
  "productInterest",
  "estimatedQuantity",
  "source",
  "stage",
  "nextFollowup",
];

function isEmptyValue(value) {
  return value === null || value === undefined || String(value).trim() === "";
}

/**
 * Merge a duplicate (source) customer record into the kept (target) record.
 * Target values always win; source only fills fields the target lacks.
 * Notes are concatenated (skipped if already present, so a retried merge
 * does not duplicate them) and followup entries are unioned by id.
 * Identity fields (id, customerCode, owner, deleted state) stay target's.
 */
export function mergeCustomerRecords(target, source) {
  const merged = { ...(target || {}) };
  const src = source || {};
  MERGE_FILL_FIELDS.forEach((field) => {
    if (isEmptyValue(merged[field]) && !isEmptyValue(src[field])) {
      merged[field] = src[field];
    }
  });

  const targetNotes = String(merged.notes || "").trim();
  const sourceNotes = String(src.notes || "").trim();
  if (sourceNotes && !targetNotes.includes(sourceNotes)) {
    const label = src.customerCode ? `【合并自 ${src.customerCode}】` : "【合并记录】";
    merged.notes = targetNotes
      ? `${targetNotes}\n${label}\n${sourceNotes}`
      : `${label}\n${sourceNotes}`;
  }

  const followupByKey = new Map();
  [...(Array.isArray(src.followups) ? src.followups : []),
   ...(Array.isArray(merged.followups) ? merged.followups : [])].forEach((entry) => {
    if (!entry) return;
    const key = entry.id || `${entry.date || ""}|${entry.summary || ""}`;
    followupByKey.set(key, entry);
  });
  merged.followups = Array.from(followupByKey.values()).sort((a, b) =>
    String(b?.date || "").localeCompare(String(a?.date || "")),
  );

  const aliasSet = new Set(
    [...(Array.isArray(merged.codeAliases) ? merged.codeAliases : []),
     ...(Array.isArray(src.codeAliases) ? src.codeAliases : []),
     src.customerCode]
      .map((c) => String(c || "").trim().toUpperCase())
      .filter((c) => c && c !== String(merged.customerCode || "").trim().toUpperCase()),
  );
  merged.codeAliases = Array.from(aliasSet);

  merged.customValues = {
    ...(src.customValues || {}),
    ...(merged.customValues || {}),
  };
  if (
    (!merged.scoringSelections || Object.keys(merged.scoringSelections).length === 0) &&
    src.scoringSelections
  ) {
    merged.scoringSelections = src.scoringSelections;
  }
  if (!(Number(merged.score) > 0) && Number(src.score) > 0) {
    merged.score = src.score;
    merged.tier = src.tier || merged.tier;
  }
  merged.manualSuperTier = Boolean(merged.manualSuperTier || src.manualSuperTier);

  const createdDates = [merged.createdAt, src.createdAt].filter(Boolean).sort();
  if (createdDates.length > 0) merged.createdAt = createdDates[0];
  const contactDates = [merged.lastContact, src.lastContact].filter(Boolean).sort();
  if (contactDates.length > 0) merged.lastContact = contactDates[contactDates.length - 1];

  return merged;
}

/**
 * Build the daily auto-backup snapshot stored in crm_meta
 * (key auto_backup_latest). Same shape as the manual JSON export so it can
 * be restored through the existing restore path; passwords never included.
 */
export function buildAutoBackupSnapshot(data, exportedAt) {
  const src = data || {};
  return {
    app: "GlobalTrade CRM",
    schemaVersion: 3,
    exportedAt: exportedAt || new Date().toISOString(),
    passwordsStripped: true,
    autoBackup: true,
    data: {
      customers: Array.isArray(src.customers) ? src.customers : [],
      teamMembers: stripMemberPasswords(src.teamMembers),
      currentUserId: src.currentUserId || "",
      transferRequests: Array.isArray(src.transferRequests) ? src.transferRequests : [],
      scoringDimensions: src.scoringDimensions || [],
      codeRules: src.codeRules || null,
      usedCodesHistory: Array.isArray(src.usedCodesHistory) ? src.usedCodesHistory : [],
      customFieldsConfig: src.customFieldsConfig || null,
      followupMethods: Array.isArray(src.followupMethods) ? src.followupMethods : [],
    },
  };
}

/** True when no auto backup exists yet or the latest one is not from today (local date). */
export function shouldWriteAutoBackup(existingBackup, todayStr) {
  const exportedAt = existingBackup?.exportedAt;
  if (!exportedAt || typeof exportedAt !== "string") return true;
  const parsed = new Date(exportedAt);
  if (Number.isNaN(parsed.getTime())) return true;
  // Compare in Beijing time, matching getTodayStr() in followupUtils.js,
  // so the daily gate does not depend on the browser timezone.
  const beijingDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(parsed);
  return beijingDate !== todayStr;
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

/**
 * Daily follow-up board (每日跟进看板): read-only statistics over each
 * customer's followups array. Entries are { id, date, method, stageAfter,
 * summary, nextDate } where date is "YYYY-MM-DD" or "YYYY-MM-DD HH:mm".
 * One interaction = one record; customer counts are de-duplicated while
 * record counts keep every entry.
 */
export const FOLLOWUP_METHOD_CATEGORIES = [
  { key: 'email', label: '邮件' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'linkedin', label: '领英' },
  { key: 'wechat', label: '微信' },
  { key: 'phone', label: '电话' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'meeting', label: '面谈' },
  { key: 'other', label: '其他' },
];

/** Normalize a free-form follow-up method into a board category. */
export function normalizeFollowupMethod(method) {
  const raw = String(method || '').trim();
  const lower = raw.toLowerCase().replace(/[\s_-]+/g, '');
  if (!raw) return { key: 'other', label: '其他', raw: '未填写' };
  if (lower.includes('whatsapp') || lower === 'wa') {
    return { key: 'whatsapp', label: 'WhatsApp', raw };
  }
  if (lower.includes('linkedin') || raw.includes('领英')) {
    return { key: 'linkedin', label: '领英', raw };
  }
  if (lower.includes('wechat') || raw.includes('微信')) {
    return { key: 'wechat', label: '微信', raw };
  }
  if (lower.includes('facebook') || lower === 'fb') {
    return { key: 'facebook', label: 'Facebook', raw };
  }
  if (
    lower.includes('email') ||
    lower.includes('mail') ||
    raw.includes('邮件') ||
    raw.includes('邮箱')
  ) {
    return { key: 'email', label: '邮件', raw };
  }
  if (
    lower.includes('phone') ||
    lower.includes('call') ||
    raw.includes('电话') ||
    raw.includes('通话')
  ) {
    return { key: 'phone', label: '电话', raw };
  }
  if (lower.includes('meeting') || raw.includes('面谈') || raw.includes('拜访')) {
    return { key: 'meeting', label: '面谈', raw };
  }
  return { key: 'other', label: '其他', raw };
}

/** "2026-12-15 14:42" / "2026/12/15" -> "2026-12-15"; '' when unparseable. */
export function followupDateKey(dateValue) {
  const text = String(dateValue || '').trim().replace(/\//g, '-');
  const match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return '';
  const [, y, m, d] = match;
  return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

function shiftDateKey(dateKey, offsetDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d + offsetDays);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Monday..Sunday range containing dateKey. */
export function weekRangeOf(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay(); // 0=Sunday
  const mondayOffset = day === 0 ? -6 : 1 - day;
  const start = shiftDateKey(dateKey, mondayOffset);
  return { start, end: shiftDateKey(start, 6) };
}

/**
 * Summarize follow-ups for one selected date, plus the week (Mon-Sun) and
 * month containing that date. Returns de-duplicated customer counts, record
 * counts, per-method counts for the selected date (unknown methods grouped
 * under 其他 with their original labels kept), and the day's entries sorted
 * newest first, each entry keeping its customer reference.
 */
export function summarizeFollowups(customers, selectedDate) {
  const dateKey = followupDateKey(selectedDate);
  const week = dateKey ? weekRangeOf(dateKey) : { start: '', end: '' };
  const monthPrefix = dateKey ? dateKey.slice(0, 7) : '';

  const dayEntries = [];
  const dayCustomerIds = new Set();
  const weekCustomerIds = new Set();
  const monthCustomerIds = new Set();
  let weekRecordCount = 0;
  let monthRecordCount = 0;
  const methodCounts = {};
  FOLLOWUP_METHOD_CATEGORIES.forEach(({ key }) => {
    methodCounts[key] = 0;
  });
  const otherRawCounts = {};

  (Array.isArray(customers) ? customers : []).forEach((customer) => {
    const followups = Array.isArray(customer?.followups) ? customer.followups : [];
    followups.forEach((entry) => {
      const entryDate = followupDateKey(entry?.date);
      if (!entryDate || !dateKey) return;
      if (entryDate >= week.start && entryDate <= week.end) {
        weekRecordCount += 1;
        weekCustomerIds.add(customer.id);
      }
      if (entryDate.startsWith(monthPrefix)) {
        monthRecordCount += 1;
        monthCustomerIds.add(customer.id);
      }
      if (entryDate !== dateKey) return;
      const method = normalizeFollowupMethod(entry?.method);
      methodCounts[method.key] += 1;
      if (method.key === 'other') {
        otherRawCounts[method.raw] = (otherRawCounts[method.raw] || 0) + 1;
      }
      dayCustomerIds.add(customer.id);
      dayEntries.push({
        entryId: entry?.id || `${customer.id}-${dayEntries.length}`,
        customer,
        date: String(entry?.date || ''),
        time: String(entry?.date || '').slice(11, 16),
        methodKey: method.key,
        methodLabel: method.label,
        methodRaw: method.raw,
        summary: String(entry?.summary || '').trim(),
        stageAfter: entry?.stageAfter || '',
      });
    });
  });

  dayEntries.sort((a, b) => b.date.localeCompare(a.date));

  return {
    date: dateKey,
    customerCount: dayCustomerIds.size,
    recordCount: dayEntries.length,
    methodCounts,
    otherRawCounts,
    entries: dayEntries,
    week: {
      start: week.start,
      end: week.end,
      customerCount: weekCustomerIds.size,
      recordCount: weekRecordCount,
    },
    month: {
      month: monthPrefix,
      customerCount: monthCustomerIds.size,
      recordCount: monthRecordCount,
    },
  };
}

/** Unique-index violation on customer_code (Postgres 23505 / PostgREST 409). */
export function isUniqueCodeError(err) {
  const msg = String(err?.message || err || '');
  return msg.includes('23505') || msg.includes('customers_customer_code_unique') ||
    (msg.includes('(409)') && msg.toLowerCase().includes('duplicate'));
}

/** Temporary code used in phase 1 of a renumber so shifts never collide. */
export function tempCodeFor(id) {
  return `TMP-${String(id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-12)}`;
}

/** Code a soft-deleted (recycle-bin) row is moved to, freeing its number. */
export function freedTrashCode(code, id) {
  return `${code}-DEL-${String(id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-6)}`;
}

/** Auth token expired (PostgREST 401 / PGRST303 JWT expired): refresh + retry once. */
export function isAuthExpiredError(err) {
  const msg = String(err?.message || err || '');
  return msg.includes('PGRST303') || /JWT expired/i.test(msg) ||
    (msg.includes('(401)') && /jwt|token|expired/i.test(msg));
}

/** Exponential backoff for sync retries: 15s,30s,60s,120s cap. */
export function syncBackoffDelay(failures) {
  const n = Math.max(0, Number(failures) || 0);
  return Math.min(120000, 15000 * 2 ** n);
}

/** Pending queue alone is not an error; only a real failure is. */
export function syncStatusFor({ failed, pending }) {
  if (failed) return 'ERROR';
  return pending > 0 ? 'SYNCING' : 'SYNCED';
}
