import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDistrictPinLoginStats,
  buildDistrictPinStatsCsv,
} from './memberPinStats';

test('computeDistrictPinLoginStats aggregates PIN users by canonical district and excludes empty OTP placeholders', () => {
  const summary = computeDistrictPinLoginStats({
    approvedMembers: [
      {
        phone: '+91 98607 04098',
        salutation: 'श्री.',
        fullName: 'राजेंद्र खैरनार',
        memberNumber: 'MS/2026/00001',
        district: 'नाशिक',
        taluka: 'मालेगाव',
        centerName: 'पाटणे',
      },
      {
        phone: '7219123699',
        salutation: 'श्री.',
        fullName: 'पद्माकर शिंदे',
        memberNumber: 'MS/2026/00002',
        district: 'औरंगाबाद', // legacy alias -> छत्रपती संभाजीनगर
        taluka: 'अमळनेर',
        centerName: 'सावरगाव',
      },
      {
        phone: '9999988888',
        fullName: 'मंजूर पण पिन नाही',
        district: 'छत्रपती संभाजीनगर',
      },
    ],
    pinRecords: [
      {
        phone: '9860704098',
        pinHash: 'scrypt$salt$hash1',
        pinCreatedAt: '2026-12-10T10:00:00.000Z',
        lastLoginAt: '2026-12-12T06:00:00.000Z',
        loginCount: 3,
      },
      {
        phone: '7219123699',
        pinHash: 'scrypt$salt$hash2',
        updatedAt: '2026-12-11T08:00:00.000Z',
        loginCount: 0, // falls back to 1
      },
      {
        // OTP-only placeholder row without PIN set should NOT be counted
        phone: '9999988888',
        pinHash: '',
        updatedAt: '2026-12-12T05:00:00.000Z',
      },
    ],
    kendraSetupPhones: ['7219123699'],
    nowIso: '2026-12-12T08:00:00.000Z',
  });

  assert.equal(summary.totalApprovedMembers, 3);
  assert.equal(summary.totalPinCreatedUsers, 2);
  assert.equal(summary.totalLoginsCount, 4); // 3 + 1 fallback
  assert.equal(summary.totalKendraSyncedUsers, 1);
  assert.equal(summary.activeDistrictsCount, 2);

  const csNagar = summary.districts.find((d) => d.district === 'छत्रपती संभाजीनगर');
  assert.ok(csNagar);
  assert.equal(csNagar.pinUsersCount, 1);
  assert.equal(csNagar.approvedMembersCount, 2);
  assert.equal(csNagar.adoptionPercent, 50);
  assert.equal(csNagar.kendraSetupCount, 1);

  const nashik = summary.districts.find((d) => d.district === 'नाशिक');
  assert.ok(nashik);
  assert.equal(nashik.pinUsersCount, 1);
  assert.equal(nashik.totalLoginsCount, 3);

  const csv = buildDistrictPinStatsCsv(summary);
  assert.ok(csv.includes('छत्रपती संभाजीनगर'));
  assert.ok(csv.includes('नाशिक'));
});
