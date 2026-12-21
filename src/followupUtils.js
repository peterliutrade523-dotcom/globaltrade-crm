// Follow-up date logic. All "today" calculations use Beijing time
// (Asia/Shanghai) regardless of the browser's timezone, so a browser
// set to another region cannot shift overdue warnings by a day.

const BEIJING_TZ = 'Asia/Shanghai';

function beijingParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BEIJING_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
  };
}

export function getTodayStr(date = new Date()) {
  const p = beijingParts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

export function getOffsetDateStr(offsetDays, date = new Date()) {
  const today = getTodayStr(date);
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function getCurrentDateTimeLocalStr(date = new Date()) {
  const p = beijingParts(date);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// Status for the overdue/today warning. A customer whose latest contact
// is on or after the scheduled follow-up date has already handled that
// due date, so they must not stay in the warning even if no new future
// date was set yet.
export function getFollowupStatus(nextFollowupStr, stage, lastContactStr = '', todayStr = getTodayStr()) {
  if (stage === '已成交') return 'completed';
  if (!nextFollowupStr) return 'none';
  const lastContact = String(lastContactStr || '').slice(0, 10);
  if (nextFollowupStr <= todayStr && lastContact && lastContact >= nextFollowupStr) {
    return 'none';
  }
  if (nextFollowupStr < todayStr) return 'overdue';
  if (nextFollowupStr === todayStr) return 'today';
  const dToday = new Date(`${todayStr}T00:00:00Z`);
  const dNext = new Date(`${nextFollowupStr}T00:00:00Z`);
  const diffDays = Math.round((dNext - dToday) / (1000 * 60 * 60 * 24));
  if (diffDays >= 1 && diffDays <= 3) return 'upcoming3';
  return 'future';
}

// Default "next follow-up" offered when writing a follow-up record.
// First contact: two weeks out (a reply naturally brings it forward).
// Later contacts: keep a still-future scheduled date, otherwise push
// out from today instead of re-saving an already-overdue date.
export function defaultNextFollowupDate(existingNextFollowup, todayStr = getTodayStr(), isFirstContact = false) {
  if (!isFirstContact && existingNextFollowup && existingNextFollowup > todayStr) return existingNextFollowup;
  const d = new Date(`${todayStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + (isFirstContact ? 14 : 2));
  return d.toISOString().slice(0, 10);
}

// Set the customer's next follow-up date directly, without inventing a
// follow-up record. Customers with records keep the invariant that the
// latest record's nextDate matches nextFollowup, so sync that entry;
// customers with no records (new leads in the pool) just store the date.
export function applyNextFollowupDate(customer, dateStr) {
  const nextFollowup = String(dateStr || '').trim();
  const followups = Array.isArray(customer?.followups) ? customer.followups : [];
  if (followups.length === 0) {
    return { ...customer, nextFollowup, followups };
  }
  let latestIdx = 0;
  followups.forEach((item, idx) => {
    if (String(item?.date || '') > String(followups[latestIdx]?.date || '')) latestIdx = idx;
  });
  return {
    ...customer,
    nextFollowup,
    followups: followups.map((item, idx) =>
      idx === latestIdx ? { ...item, nextDate: nextFollowup } : item
    ),
  };
}

// Snooze target date: push out from the scheduled date when it is still
// today/future, otherwise from today (an overdue date snoozed by 3 weeks
// lands 3 weeks from today, not 3 weeks after the missed date).
export function snoozeNextFollowupDate(existingNextFollowup, days, todayStr = getTodayStr()) {
  const base =
    existingNextFollowup && existingNextFollowup >= todayStr ? existingNextFollowup : todayStr;
  const d = new Date(`${base}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Canonical follow-up method names. Legacy/custom aliases (Email, 邮件,
// WhatsApp, ...) collapse to one option so the dropdown never shows both
// "Email" and "Email跟进".
export function normalizeFollowupMethod(name) {
  const raw = String(name || '').trim();
  const lower = raw.toLowerCase().replace(/\s+/g, '');
  if (['email', 'email跟进', '邮件', '邮件跟进', '邮箱', '邮箱跟进'].includes(lower)) return 'Email跟进';
  if (['whatsapp', 'whatsapp跟进', 'wa'].includes(lower)) return 'WhatsApp跟进';
  return raw;
}

export function mergeFollowupMethods(...lists) {
  const seen = new Set();
  const out = [];
  lists.flat().forEach((m) => {
    const name = normalizeFollowupMethod(m);
    if (!name || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());
    out.push(name);
  });
  return out;
}
