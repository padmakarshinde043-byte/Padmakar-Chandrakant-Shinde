import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAllDropdownSchools,
  buildDiaryCsvExport,
  buildInitialMonthDiary,
  formatAdminBodyWithParent,
  parseBulkSchoolsText,
  redistributePlannedSchools,
  resetActualDayToPlanned,
  resolveEffectiveActualForDay,
  updateActualDayRecord,
  updatePlannedDayRecord,
} from './kendraDiary';

test('parseBulkSchoolsText cleans numbering, whitespace, and duplicates', () => {
  const parsed = parseBulkSchoolsText(
    '1. जि.प.प्रा.शाळा सावरगाव\n2) जि.प.प्रा.शाळा हरकी निमगाव\nजि.प.प्रा.शाळा सावरगाव\n\n3 - माध्य विद्या सावरगाव'
  );
  assert.deepEqual(parsed, [
    'जि.प.प्रा.शाळा सावरगाव',
    'जि.प.प्रा.शाळा हरकी निमगाव',
    'माध्य विद्या सावरगाव',
  ]);
});

test('buildInitialMonthDiary skips Sundays and assigns one school per working day then leaves overflow open', () => {
  const schools = ['शाळा १', 'शाळा २', 'शाळा ३'];
  // August 2026: Aug 1 is Saturday, Aug 2 is Sunday
  const records = buildInitialMonthDiary(2026, 7, schools);
  assert.equal(records.length, 31);

  // Day 1 (Saturday) -> शाळा १
  assert.equal(records[0].isSunday, false);
  assert.equal(records[0].plannedMorning.school, 'शाळा १');
  assert.equal(records[0].actualMorning.school, 'शाळा १');

  // Day 2 (Sunday) -> Sunday holiday
  assert.equal(records[1].isSunday, true);
  assert.equal(records[1].isHoliday, true);
  assert.equal(records[1].plannedMorning.school, '');

  // Day 3 (Monday) -> शाळा २
  assert.equal(records[2].isSunday, false);
  assert.equal(records[2].plannedMorning.school, 'शाळा २');

  // Day 4 (Tuesday) -> शाळा ३
  assert.equal(records[3].plannedMorning.school, 'शाळा ३');

  // Day 5 (Wednesday) -> Overflow (schools exhausted -> empty so dropdown stays open)
  assert.equal(records[4].isSunday, false);
  assert.equal(records[4].plannedMorning.school, '');
});

test('Planned edits automatically sync to Actual until Actual is edited independently', () => {
  const records = buildInitialMonthDiary(2026, 7, ['शाळा अ', 'शाळा ब']);
  let day1 = records[0];

  // Edit Planned -> Actual follows automatically
  day1 = updatePlannedDayRecord(day1, (prev) => ({
    ...prev,
    plannedMorning: {
      ...prev.plannedMorning,
      school: 'शाळा क',
      text: 'शाळा क - तपासणी',
    },
  }));
  assert.equal(resolveEffectiveActualForDay(day1).morning.text, 'शाळा क - तपासणी');

  // Edit Actual independently -> actualOverridden = true
  day1 = updateActualDayRecord(day1, (eff) => ({
    ...eff,
    morning: {
      ...eff.morning,
      text: 'प्रत्यक्ष शाळा ड (तातडीची भेट)',
      workType: 'आकस्मिक शाळा भेट',
      workText: 'आकस्मिक शाळा भेट',
    },
  }));
  assert.equal(day1.actualOverridden, true);
  assert.equal(day1.plannedMorning.text, 'शाळा क - तपासणी');
  assert.equal(resolveEffectiveActualForDay(day1).morning.text, 'प्रत्यक्ष शाळा ड (तातडीची भेट)');

  // Further Planned edit must NOT overwrite customized Actual
  day1 = updatePlannedDayRecord(day1, (prev) => ({
    ...prev,
    plannedMorning: {
      ...prev.plannedMorning,
      text: 'शाळा क - बदललेले नियोजन',
    },
  }));
  assert.equal(day1.plannedMorning.text, 'शाळा क - बदललेले नियोजन');
  assert.equal(resolveEffectiveActualForDay(day1).morning.text, 'प्रत्यक्ष शाळा ड (तातडीची भेट)');

  // Resetting Actual back to Planned restores sync
  day1 = resetActualDayToPlanned(day1);
  assert.equal(day1.actualOverridden, false);
  assert.equal(resolveEffectiveActualForDay(day1).morning.text, 'शाळा क - बदललेले नियोजन');
});

test('redistributePlannedSchools skips user-marked holidays when reallocating schools', () => {
  let records = buildInitialMonthDiary(2026, 7, ['शाळा १', 'शाळा २']);
  // Mark Day 1 (Saturday) as holiday
  records[0] = updatePlannedDayRecord(records[0], (prev) => ({
    ...prev,
    isHoliday: true,
    holidayReason: 'स्थानिक सुट्टी',
  }));
  // Day 2 is Sunday, Day 3 is Monday, Day 4 is Tuesday
  records = redistributePlannedSchools(records, ['शाळा १', 'शाळा २']);
  assert.equal(records[0].isHoliday, true);
  assert.equal(records[2].plannedMorning.school, 'शाळा १');
  assert.equal(records[3].plannedMorning.school, 'शाळा २');
});

test('buildAllDropdownSchools includes Kendra & BEO office options and buildDiaryCsvExport emits BOM + Marathi', () => {
  const list = buildAllDropdownSchools({
    schools: ['जि.प.प्रा.शाळा सावरगाव'],
    kendraName: 'सावरगाव',
    taluka: 'माजलगाव',
  });
  assert.deepEqual(list, [
    'जि.प.प्रा.शाळा सावरगाव',
    'समूह साधन केंद्र सावरगाव',
    'गटशिक्षणाधिकारी कार्यालय माजलगाव',
  ]);

  const records = buildInitialMonthDiary(2026, 7, ['जि.प.प्रा.शाळा सावरगाव']);
  const csv = buildDiaryCsvExport(
    {
      kendraPramukhName: 'शिंदे पदमाकर चंद्रकांत',
      mobile: '7219123699',
      kendraName: 'सावरगाव',
      taluka: 'माजलगाव',
      district: 'बीड',
      panchayatSamiti: 'माजलगाव',
      zillaParishad: 'बीड',
      schools: ['जि.प.प्रा.शाळा सावरगाव'],
      updatedAt: '2026-08-01T00:00:00Z',
    },
    2026,
    7,
    records
  );
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('पंचायत समिती: माजलगाव'));
  assert.ok(csv.includes('नियोजित भेट,नियोजित कामाचे स्वरूप,प्रत्यक्ष भेट,प्रत्यक्ष कामाचे स्वरूप'));
});

test('formatAdminBodyWithParent suppresses duplicate taluka or district names cleanly', () => {
  assert.equal(formatAdminBodyWithParent('पंचायत समिती माजलगाव', 'माजलगाव'), 'पंचायत समिती माजलगाव');
  assert.equal(formatAdminBodyWithParent('माजलगाव', 'माजलगाव'), 'माजलगाव');
  assert.equal(formatAdminBodyWithParent('जिल्हा परिषद बीड', 'बीड'), 'जिल्हा परिषद बीड');
  assert.equal(formatAdminBodyWithParent('पंचायत समिती सावरगाव', 'माजलगाव'), 'पंचायत समिती सावरगाव (माजलगाव)');
  assert.equal(formatAdminBodyWithParent('', 'बीड'), 'बीड');
  assert.equal(formatAdminBodyWithParent('', ''), '-');
});

