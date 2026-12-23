// Customer code allocation.
// Rule (user, 2026-12-23, supersedes 2026-12-21 no-gap rule): codes are
// system-allocated, only ever increase, and are never reused. Delete/merge
// gaps are kept (no renumbering), so allocation must consider existing
// customers AND the used-codes history / aliases: next = max seen + 1.

// Rule (user, 2026-12-23): customers whose country is not confirmed yet use
// the UN prefix. GL was the old default; a stored defaultCode of GL (local or
// cloud code_rules config) must be treated as UN so no new GL codes appear.
// Existing customer codes are never rewritten by this migration.
export const UNKNOWN_COUNTRY_CODE = 'UN';
export const LEGACY_UNKNOWN_COUNTRY_CODE = 'GL';

export function normalizeDefaultCountryCode(rawCode) {
  const cleaned = String(rawCode || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleaned || cleaned === LEGACY_UNKNOWN_COUNTRY_CODE) return UNKNOWN_COUNTRY_CODE;
  return cleaned;
}

export function parseCustomerCode(code) {
  const m = String(code || '').trim().toUpperCase().match(/^([A-Z0-9]+)-(\d+)$/);
  if (!m) return null;
  return { prefix: m[1], seq: Number(m[2]) };
}

export function maxSeqForPrefix(prefix, customersList = []) {
  const p = String(prefix || '').trim().toUpperCase();
  let max = 0;
  (customersList || []).forEach((c) => {
    const parsed = parseCustomerCode(c?.customerCode ?? c);
    if (parsed && parsed.prefix === p) max = Math.max(max, parsed.seq);
  });
  return max;
}

export function formatCode(prefix, seq, digits = 4) {
  const safeDigits = Math.max(2, Math.min(8, Number(digits) || 4));
  return `${String(prefix).toUpperCase()}-${String(Math.max(1, seq)).padStart(safeDigits, '0')}`;
}

// allocatedCodes: iterable of code strings already taken (existing customers
// plus any codes allocated earlier in the same batch). The next code is
// max(existing seq for prefix) + 1, skipping only codes actually taken.
export function allocateNextCode(prefix, digits, allocatedCodes = []) {
  const list = [...(allocatedCodes || [])].map((code) => ({ customerCode: code }));
  let seq = maxSeqForPrefix(prefix, list) + 1;
  const taken = new Set(list.map((c) => String(c.customerCode).trim().toUpperCase()));
  while (taken.has(formatCode(prefix, seq, digits))) seq += 1;
  return { code: formatCode(prefix, seq, digits), seq, nextSeqAfterAllocation: seq + 1 };
}

export function isUnknownCountryCode(code) {
  return parseCustomerCode(code)?.prefix === UNKNOWN_COUNTRY_CODE;
}

// Append an old code to a customer's searchable alias list (UN -> formal
// code conversion, admin renumber, merge). Aliases are never reallocated.
export function withCodeAlias(customer, oldCode) {
  const alias = String(oldCode || '').trim().toUpperCase();
  const current = String(customer?.customerCode || '').trim().toUpperCase();
  const existing = Array.isArray(customer?.codeAliases) ? customer.codeAliases : [];
  const aliases = Array.from(new Set(existing.map((c) => String(c).trim().toUpperCase()).filter(Boolean)));
  if (alias && alias !== current && !aliases.includes(alias)) aliases.push(alias);
  return { ...customer, codeAliases: aliases };
}
