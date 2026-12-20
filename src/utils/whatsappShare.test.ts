import assert from 'node:assert/strict';
import test from 'node:test';
import {buildWhatsAppJid, formatWhatsAppNumber91} from './whatsappShare';

test('formatWhatsAppNumber91 formats valid Indian numbers with 91 prefix and rejects invalid ones', () => {
  assert.equal(formatWhatsAppNumber91('9823012345'), '919823012345');
  assert.equal(formatWhatsAppNumber91('+91 98230 12345'), '919823012345');
  assert.equal(formatWhatsAppNumber91('097654-32100'), '919765432100');
  assert.equal(formatWhatsAppNumber91('919876543210'), '919876543210');

  assert.equal(formatWhatsAppNumber91(''), null);
  assert.equal(formatWhatsAppNumber91(null), null);
  assert.equal(formatWhatsAppNumber91(undefined), null);
  assert.equal(formatWhatsAppNumber91('12345'), null);
  assert.equal(formatWhatsAppNumber91('5123456789'), null);
});

test('buildWhatsAppJid builds 91XXXXXXXXXX@s.whatsapp.net JID only for valid numbers', () => {
  assert.equal(buildWhatsAppJid('9823012345'), '919823012345@s.whatsapp.net');
  assert.equal(buildWhatsAppJid('+91 97654 32100'), '919765432100@s.whatsapp.net');
  assert.equal(buildWhatsAppJid(null), null);
  assert.equal(buildWhatsAppJid(''), null);
  assert.equal(buildWhatsAppJid('999'), null);
});
