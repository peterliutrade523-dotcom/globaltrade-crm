import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeExternalUrl,
  whatsappHref,
  filledCustomerLinks,
} from '../src/customerLinks.js';

test('bare domains get https, full urls pass through', () => {
  assert.equal(normalizeExternalUrl('www.example.com'), 'https://www.example.com');
  assert.equal(normalizeExternalUrl('linkedin.com/company/acme'), 'https://linkedin.com/company/acme');
  assert.equal(normalizeExternalUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(normalizeExternalUrl(''), '');
  assert.equal(normalizeExternalUrl('  '), '');
});

test('dangerous schemes are rejected', () => {
  assert.equal(normalizeExternalUrl('javascript:alert(1)'), '');
  assert.equal(normalizeExternalUrl('data:text/html,x'), '');
});

test('whatsapp accepts number or link', () => {
  assert.equal(whatsappHref('+966 57 814 9631'), 'https://wa.me/966578149631');
  assert.equal(whatsappHref('https://wa.me/966578149631'), 'https://wa.me/966578149631');
  assert.equal(whatsappHref('wa.me/966578149631'), 'https://wa.me/966578149631');
  assert.equal(whatsappHref('123'), '');
  assert.equal(whatsappHref(''), '');
});

test('filled links skip empty fields and old records', () => {
  assert.deepEqual(filledCustomerLinks({}), []);
  assert.deepEqual(filledCustomerLinks(null), []);
  const links = filledCustomerLinks({
    website: 'example.com',
    linkedin: '',
    whatsapp: '+8613403161956',
    facebook: 'facebook.com/acme',
  });
  assert.deepEqual(links.map((l) => l.id), ['website', 'whatsapp', 'facebook']);
  assert.equal(links[1].href, 'https://wa.me/8613403161956');
});

import { zohoComposeUrl, zohoRecipient } from '../src/customerLinks.js';
test('zoho compose url uses current zm route and carries recipient', () => {
  const customer = { email: 'a@b.com', customerCode: 'SA-0001', companyName: 'Acme Co' };
  const url = zohoComposeUrl(customer);
  assert.ok(url.startsWith('https://mail.zoho.com/zm/#compose?to='));
  assert.ok(!url.includes('compose.do'));
  assert.ok(decodeURIComponent(url).includes('"SA-0001 Acme Co" <a@b.com>'));
  assert.equal(zohoRecipient(customer), '"SA-0001 Acme Co" <a@b.com>');
  assert.equal(zohoComposeUrl({ email: '' }), '');
  assert.equal(zohoRecipient({ email: '' }), '');
});
