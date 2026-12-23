// Customer website / social profile links.
// Stored as plain strings on the customer payload (website, linkedin,
// whatsapp, facebook, instagram); old records without them are fine.

export const CUSTOMER_LINK_FIELDS = [
  { id: 'website', label: '官网', placeholder: 'www.example.com' },
  { id: 'linkedin', label: 'LinkedIn', placeholder: 'linkedin.com/company/... 或个人主页链接' },
  { id: 'whatsapp', label: 'WhatsApp', placeholder: '号码含区号，如 +9665xxxxxxxx，或 wa.me 链接' },
  { id: 'facebook', label: 'Facebook', placeholder: 'facebook.com/...' },
  { id: 'instagram', label: 'Instagram', placeholder: 'instagram.com/...' },
];

// Turn a user-typed value into a safe external href, or '' when unusable.
// Bare domains get https:// prepended; non-http(s) schemes are rejected so a
// pasted javascript: value can never become a clickable link.
export function normalizeExternalUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return '';
  return `https://${raw.replace(/^\/+/, '')}`;
}

// WhatsApp field accepts a phone number or a wa.me / api.whatsapp.com link.
export function whatsappHref(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/wa\.me\/|api\.whatsapp\.com/i.test(raw)) return normalizeExternalUrl(raw);
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) return '';
  return `https://wa.me/${digits}`;
}

// Zoho Mail web composer with the recipient pre-filled (user rule
// 2026-12-23: Email button must open Zoho, not the OS default mail app).
// Uses Zoho's documented mailto-handler endpoint; ct carries a mailto URI
// so the remark name "CODE Company" rides along when Zoho parses it.
export function zohoComposeUrl(customer) {
  const email = String(customer?.email || '').trim();
  if (!email) return '';
  const remark = [customer?.customerCode, customer?.companyName || customer?.contactName]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/["<>]/g, '');
  const recipient = remark ? `"${remark}" <${email}>` : email;
  const ct = encodeURIComponent(`mailto:${recipient}`);
  return `https://mail.zoho.com/mail/compose.do?extsrc=mailto&mode=compose&tp=zb&ct=${ct}`;
}

export function customerLinkHref(fieldId, value) {
  return fieldId === 'whatsapp' ? whatsappHref(value) : normalizeExternalUrl(value);
}

// Only the links actually filled in, for the detail drawer (no empty rows).
export function filledCustomerLinks(customer) {
  if (!customer) return [];
  return CUSTOMER_LINK_FIELDS.map((field) => {
    const value = String(customer[field.id] || '').trim();
    const href = value ? customerLinkHref(field.id, value) : '';
    return href ? { ...field, value, href } : null;
  }).filter(Boolean);
}
