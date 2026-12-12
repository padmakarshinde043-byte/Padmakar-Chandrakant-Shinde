import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getKendraDiaryStorageKey,
  getKendraSetupStorageKey,
  isRealMemberAuthEmail,
  isValidFourDigitPinFormat,
  maskEmailForDisplay,
  normalizeFourDigitPin,
  normalizeMemberPhone10,
  normalizeSixDigitOtp,
} from './memberAuth';

test('normalizeMemberPhone10 handles Marathi digits, spaces, and +91 prefix', () => {
  assert.equal(normalizeMemberPhone10('+91 ७२१९१ २३६९९'), '7219123699');
  assert.equal(normalizeMemberPhone10('09860704098'), '9860704098');
  assert.equal(normalizeMemberPhone10('12345'), '');
});

test('PIN and OTP normalization/validation accept Marathi & English digits cleanly', () => {
  assert.equal(normalizeFourDigitPin('१२३४'), '1234');
  assert.equal(isValidFourDigitPinFormat('१२३४'), true);
  assert.equal(isValidFourDigitPinFormat('123'), false);
  assert.equal(isValidFourDigitPinFormat('12ab'), false);
  assert.equal(normalizeSixDigitOtp('९८७६५४'), '987654');
});

test('isRealMemberAuthEmail rejects synthetic phone placeholders and masks real emails', () => {
  assert.equal(isRealMemberAuthEmail('7219123699@mahasangh.in'), false);
  assert.equal(isRealMemberAuthEmail('padmakarshinde043@gmail.com'), true);
  assert.equal(maskEmailForDisplay('padmakarshinde043@gmail.com'), 'pa***@gmail.com');
  assert.equal(maskEmailForDisplay('invalid'), '');
});

test('storage keys scope by normalized 10-digit member phone', () => {
  assert.equal(getKendraSetupStorageKey('+91 7219123699'), 'mahasangh_kendra_setup_v1_7219123699');
  assert.equal(getKendraDiaryStorageKey('7219123699', 2026, 7), 'mahasangh_kendra_diary_v1_7219123699_2026_7');
});
