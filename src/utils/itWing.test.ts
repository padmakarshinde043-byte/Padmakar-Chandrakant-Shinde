import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IT_WING_36_DISTRICTS,
  IT_WING_SKILLS,
  IT_WING_EXCEL_HEADERS,
  normalizeItWingMobile10,
  validateItWingSubmission,
  normalizeItWingList,
  buildItWingExcelData,
} from './itWing';

test('IT_WING_36_DISTRICTS contains all 36 Maharashtra districts uniquely including Mumbai City and Suburban', () => {
  assert.equal(IT_WING_36_DISTRICTS.length, 36);
  assert.equal(new Set(IT_WING_36_DISTRICTS).size, 36);
  assert.equal(IT_WING_36_DISTRICTS.includes('मुंबई शहर'), true);
  assert.equal(IT_WING_36_DISTRICTS.includes('मुंबई उपनगर'), true);
  assert.equal(IT_WING_36_DISTRICTS.includes('नाशिक'), true);
  assert.equal(IT_WING_36_DISTRICTS.includes('पुणे'), true);
});

test('IT_WING_SKILLS contains all 6 exact requested technical skills', () => {
  assert.equal(IT_WING_SKILLS.length, 6);
  assert.equal(IT_WING_SKILLS[0], 'सोशल मीडिया कामकाज (Facebook, Instagram, X, YouTube)');
  assert.equal(IT_WING_SKILLS[3], 'वेब डेव्हलपमेंट');
  assert.equal(IT_WING_SKILLS[5], 'लेखन व मराठी टायपिंग');
});

test('normalizeItWingMobile10 converts Devanagari numerals and +91 prefix cleanly', () => {
  assert.equal(normalizeItWingMobile10('+91 ७२१९१२३६९९'), '7219123699');
  assert.equal(normalizeItWingMobile10('09822112233'), '9822112233');
  assert.equal(normalizeItWingMobile10('98221-12233'), '9822112233');
});

test('validateItWingSubmission accepts valid complete submission including optional social media channels', () => {
  const result = validateItWingSubmission({
    fullName: 'श्री. पदमाकर चंद्रकांत शिंदे',
    whatsappMobile: '७२१९१२३६९९',
    district: 'नाशिक',
    talukaAndCenter: 'नाशिक, केंद्र देवळाली',
    skills: [IT_WING_SKILLS[0], IT_WING_SKILLS[3]],
    facebookFollowers: '२५००',
    instagramFollowers: '1800',
    whatsappChannelInfo: 'केंद्रप्रमुख अपडेट्स (१२०० फॉलोअर्स)',
    youtubeChannelInfo: 'Tech Marathi (3500)',
    specialWorkOrLink: '',
    hasLaptopOrComputer: 'होय',
    consentAgreed: true,
  });

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.data.whatsappMobile, '7219123699');
    assert.equal(result.data.skills.length, 2);
    assert.equal(result.data.facebookFollowers, '2500');
    assert.equal(result.data.instagramFollowers, '1800');
    assert.equal(result.data.whatsappChannelInfo, 'केंद्रप्रमुख अपडेट्स (1200 फॉलोअर्स)');
    assert.equal(result.data.youtubeChannelInfo, 'Tech Marathi (3500)');
    assert.equal(result.data.hasLaptopOrComputer, 'होय');
    assert.equal(result.data.consentAgreed, true);
  }
});

test('validateItWingSubmission rejects missing required fields, invalid phone, unknown skills, and missing consent', () => {
  const missingConsent = validateItWingSubmission({
    fullName: 'अजय पाटील',
    whatsappMobile: '9822112233',
    district: 'पुणे',
    talukaAndCenter: 'हवेली, केंद्र उरुळी',
    skills: [IT_WING_SKILLS[1]],
    hasLaptopOrComputer: 'नाही',
    consentAgreed: false,
  });
  assert.equal(missingConsent.ok, false);
  if (!missingConsent.ok) {
    assert.ok(missingConsent.fieldErrors.consentAgreed);
  }

  const invalidMobile = validateItWingSubmission({
    fullName: 'अजय पाटील',
    whatsappMobile: '12345',
    district: 'पुणे',
    talukaAndCenter: 'हवेली, केंद्र उरुळी',
    skills: ['Invalid Unknown Skill'],
    hasLaptopOrComputer: 'होय',
    consentAgreed: true,
  });
  assert.equal(invalidMobile.ok, false);
  if (!invalidMobile.ok) {
    assert.ok(invalidMobile.fieldErrors.whatsappMobile);
    assert.ok(invalidMobile.fieldErrors.skills);
  }
});

test('normalizeItWingList sorts newest first and deduplicates by id, and buildItWingExcelData builds 14 columns', () => {
  const normalized = normalizeItWingList([
    {
      id: 'itw-1',
      fullName: 'पहिले नाव',
      whatsappMobile: '9811111111',
      district: 'सातारा',
      talukaAndCenter: 'कराड / केंद्र १',
      skills: [IT_WING_SKILLS[0]],
      specialWorkOrLink: '',
      hasLaptopOrComputer: 'नाही',
      consentAgreed: true,
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    },
    {
      id: 'itw-2',
      fullName: 'दुसरे नाव',
      whatsappMobile: '9822222222',
      district: 'नागपूर',
      talukaAndCenter: 'कामठी / केंद्र २',
      skills: [IT_WING_SKILLS[2], IT_WING_SKILLS[4]],
      facebookFollowers: '4500',
      instagramFollowers: '2100',
      whatsappChannelInfo: 'Mahasangh News (900)',
      youtubeChannelInfo: 'Edu Channel (5000)',
      specialWorkOrLink: 'https://example.com',
      hasLaptopOrComputer: 'होय',
      consentAgreed: true,
      createdAt: '2026-12-24T10:00:00.000Z',
      updatedAt: '2026-12-24T10:00:00.000Z',
    },
    {
      id: 'itw-2',
      fullName: 'Duplicate ID ignored',
      whatsappMobile: '9833333333',
      district: 'पुणे',
      talukaAndCenter: 'पुणे',
      skills: [IT_WING_SKILLS[0]],
      hasLaptopOrComputer: 'होय',
      consentAgreed: true,
      createdAt: '2026-12-25T10:00:00.000Z',
      updatedAt: '2026-12-25T10:00:00.000Z',
    },
  ]);

  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].id, 'itw-2');
  assert.equal(normalized[1].id, 'itw-1');
  assert.equal(normalized[1].facebookFollowers, '');

  const excel = buildItWingExcelData(normalized);
  assert.equal(excel.headerRow.length, IT_WING_EXCEL_HEADERS.length);
  assert.equal(excel.headerRow.length, 14);
  assert.equal(excel.rows.length, 2);
  assert.equal(excel.rows[0].length, 14);
  assert.equal(excel.stats.total, 2);
  assert.equal(excel.stats.laptopYesCount, 1);
  assert.equal(excel.stats.districtsCount, 2);
  assert.equal(excel.rows[0][2], '9822222222');
  assert.equal(excel.rows[0][7], '4500');
  assert.equal(excel.rows[0][10], 'Edu Channel (5000)');
});
