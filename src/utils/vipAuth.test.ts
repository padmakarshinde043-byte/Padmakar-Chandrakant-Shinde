import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toVipPublicProfile,
  validateVipPasswordStrength,
  buildVipDisplayOptionLabel,
  normalizeVipRecordList,
  VipStoredRecord,
} from './vipAuth';

test('toVipPublicProfile strips passwordHash and exposes boolean hasPassword accurately', () => {
  const withPass: VipStoredRecord = {
    id: 'vip-1',
    name: 'श्री. राजेंद्र खैरनार',
    designation: 'संस्थापक राज्याध्यक्ष',
    district: 'नाशिक',
    phone: '9860704098',
    sourceType: 'leader',
    isActive: true,
    passwordHash: 'scrypt:abc:def',
    createdAt: '2026-12-24T00:00:00Z',
    updatedAt: '2026-12-24T00:00:00Z',
  };

  const pubWithPass = toVipPublicProfile(withPass) as unknown as Record<string, unknown>;
  assert.equal(pubWithPass.hasPassword, true);
  assert.equal('passwordHash' in pubWithPass, false);

  const withoutPass: VipStoredRecord = { ...withPass, id: 'vip-2', passwordHash: '' };
  const pubWithoutPass = toVipPublicProfile(withoutPass);
  assert.equal(pubWithoutPass.hasPassword, false);
});

test('validateVipPasswordStrength enforces minimum 4 and maximum 128 characters', () => {
  assert.equal(validateVipPasswordStrength('').ok, false);
  assert.equal(validateVipPasswordStrength('123').ok, false);
  assert.equal(validateVipPasswordStrength('   abc   ').ok, false);
  assert.equal(validateVipPasswordStrength('1234').ok, true);
  assert.equal(validateVipPasswordStrength('Vip@2026').ok, true);
  assert.equal(validateVipPasswordStrength('x'.repeat(129)).ok, false);
});

test('buildVipDisplayOptionLabel avoids duplicating district when already in designation', () => {
  assert.equal(
    buildVipDisplayOptionLabel({
      name: 'श्री. महेश लबडे',
      designation: 'जिल्हाध्यक्ष, पुणे',
      district: 'पुणे',
    }),
    'श्री. महेश लबडे (जिल्हाध्यक्ष, पुणे)'
  );
  assert.equal(
    buildVipDisplayOptionLabel({
      name: 'श्री. सुभाष पाटील',
      designation: 'राज्य उपाध्यक्ष',
      district: 'नाशिक',
    }),
    'श्री. सुभाष पाटील (राज्य उपाध्यक्ष · नाशिक)'
  );
});

test('normalizeVipRecordList deduplicates IDs and drops invalid entries', () => {
  const result = normalizeVipRecordList([
    { id: '', name: 'Missing Id' },
    { id: 'vip-a', name: '' },
    { id: 'vip-1', name: '  श्री. अनंत कुलकर्णी ', phone: '+91 9823456789', isActive: true, passwordHash: 'hash1' },
    { id: 'vip-1', name: 'Duplicate ID' },
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].name, 'श्री. अनंत कुलकर्णी');
  assert.equal(result[0].phone, '9823456789');
  assert.equal(result[0].passwordHash, 'hash1');
});
