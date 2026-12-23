import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staffPhone } from '../src/lib/attendance-phone';

test('a phone is kept only if a WhatsApp chat with it can open', () => {
  const good: Record<string, string> = {
    '0532 123 45 67': '+905321234567',
    '532 123 45 67': '+905321234567',
    '90 532 123 45 67': '+905321234567',
    '+90 (532) 123-45-67': '+905321234567',
    '0090 532 123 45 67': '+905321234567',
    '0212 555 44 33': '+902125554433',
    '+49 1511 2345678': '+4915112345678',
    '0044 7911 123456': '+447911123456',
  };
  for (const [typed, kept] of Object.entries(good)) assert.equal(staffPhone(typed), kept, typed);

  // A digit missing or too many, a land without its code, not a number at all.
  for (const typed of ['0532 123 45 6', '0532 123 45 678', '+90 532 123 45 6', '+90 632 123 45 67', '0132 123 45 67', '4915112345678', '+0532 123 45 67', '1234', 'Ali', '', '+']) {
    assert.equal(staffPhone(typed), null, typed);
  }
});
