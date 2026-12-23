// Customer code allocation.
// Rule (user, 2026-12-21): codes must be sequential per country with no gaps,
// so the count tells how many customers a country has. Allocation is based on
// the maximum existing code for the prefix + 1. A stored counter (nextSeq) or
// a used-codes history must never push allocation past a gap left by a
// delete/merge/renumber.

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
