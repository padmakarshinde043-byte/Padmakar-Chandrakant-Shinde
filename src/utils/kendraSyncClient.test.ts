import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeDiaryByUpdatedAt,
  mergeSetupByUpdatedAt,
  normalizeSetupProfile,
} from './kendraSyncClient';
import type { KendraSetupProfile, StoredMonthDiary } from './kendraDiary';

function makeSetup(updatedAt: string, schools: string[]): KendraSetupProfile {
  return {
    kendraPramukhName: 'श्री. राजेंद्र खैरनार',
    mobile: '9860704098',
    kendraName: 'पाटणे',
    taluka: 'मालेगाव',
    district: 'नाशिक',
    panchayatSamiti: 'पंचायत समिती मालेगाव',
    zillaParishad: 'जिल्हा परिषद नाशिक',
    schools,
    updatedAt,
  };
}

function makeDiary(updatedAt: string, label: string): StoredMonthDiary {
  return {
    year: 2026,
    monthIndex: 11,
    monthName: 'डिसेंबर',
    updatedAt,
    records: [
      {
        daynum: 1,
        dateLabel: '1 डिसेंबर',
        dayName: 'मंगळवार',
        isSunday: false,
        isHoliday: false,
        holidayReason: '',
        isSplit: false,
        plannedMorning: {
          school: label,
          text: label,
          workType: 'नियोजित शाळा भेट',
          workText: 'नियोजित शाळा भेट',
        },
        plannedAfternoon: { school: '', text: '', workType: '', workText: '' },
        actualOverridden: false,
        actualMorning: {
          school: label,
          text: label,
          workType: 'नियोजित शाळा भेट',
          workText: 'नियोजित शाळा भेट',
        },
        actualAfternoon: { school: '', text: '', workType: '', workText: '' },
      },
    ],
  };
}

test('mergeSetupByUpdatedAt pulls cloud setup onto fresh mobile browser with empty localStorage', () => {
  const cloud = makeSetup('2026-12-12T10:00:00.000Z', ['शाळा 1', 'शाळा 2', 'शाळा 3']);
  const res = mergeSetupByUpdatedAt(cloud, null);
  assert.equal(res.shouldCacheServer, true);
  assert.equal(res.shouldPushLocal, false);
  assert.deepEqual(res.winner?.schools, ['शाळा 1', 'शाळा 2', 'शाळा 3']);
});

test('mergeSetupByUpdatedAt pushes pre-existing laptop localStorage setup when cloud is empty', () => {
  const local = makeSetup('2026-12-12T09:00:00.000Z', ['जुनी शाळा अ', 'जुनी शाळा ब']);
  const res = mergeSetupByUpdatedAt(null, local);
  assert.equal(res.shouldPushLocal, true);
  assert.equal(res.shouldCacheServer, false);
  assert.deepEqual(res.winner?.schools, ['जुनी शाळा अ', 'जुनी शाळा ब']);
});

test('mergeSetupByUpdatedAt prefers whichever timestamp is newer', () => {
  const olderCloud = makeSetup('2026-12-12T08:00:00.000Z', ['शाळा जुनी']);
  const newerLocal = makeSetup('2026-12-12T12:00:00.000Z', ['शाळा नवी']);
  const res1 = mergeSetupByUpdatedAt(olderCloud, newerLocal);
  assert.equal(res1.shouldPushLocal, true);
  assert.deepEqual(res1.winner?.schools, ['शाळा नवी']);

  const newerCloud = makeSetup('2026-12-12T14:00:00.000Z', ['क्लाउड शाळा']);
  const res2 = mergeSetupByUpdatedAt(newerCloud, newerLocal);
  assert.equal(res2.shouldCacheServer, true);
  assert.deepEqual(res2.winner?.schools, ['क्लाउड शाळा']);
});

test('mergeDiaryByUpdatedAt reconciles laptop and mobile month diaries cleanly', () => {
  const cloudDiary = makeDiary('2026-12-12T11:00:00.000Z', 'शाळा पाटणे');
  const mobileRes = mergeDiaryByUpdatedAt(cloudDiary, null);
  assert.equal(mobileRes.shouldCacheServer, true);
  assert.equal(mobileRes.winner?.records[0].plannedMorning.school, 'शाळा पाटणे');

  const newerMobileDiary = makeDiary('2026-12-12T12:30:00.000Z', 'शाळा सावरगाव');
  const syncUpRes = mergeDiaryByUpdatedAt(cloudDiary, newerMobileDiary);
  assert.equal(syncUpRes.shouldPushLocal, true);
  assert.equal(syncUpRes.winner?.records[0].plannedMorning.school, 'शाळा सावरगाव');
});

test('normalizeSetupProfile deduplicates and trims school list safely', () => {
  const normalized = normalizeSetupProfile({
    kendraName: '  पाटणे  ',
    schools: ['  शाळा अ ', 'शाळा अ', '', 'शाळा ब'],
  });
  assert.equal(normalized?.kendraName, 'पाटणे');
  assert.deepEqual(normalized?.schools, ['शाळा अ', 'शाळा ब']);
});
