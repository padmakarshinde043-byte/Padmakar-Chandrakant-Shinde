import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_FIRST_TIME_REVIEWER,
  computeEligibilityFromRecords,
  matchMemberCredentials,
  type CredentialCandidate,
  type MemberChangeRequestRecord,
} from './memberChangeRequestLogic';

const SAMPLE_MEMBERS: CredentialCandidate[] = [
  {
    id: 'app-1',
    status: 'approved',
    phone: '9876543210',
    email: 'Rajesh.Patil@Example.com',
    fullName: 'राजेश पाटील',
    memberNumber: 'MS/2026/MAHA/0001',
  },
  {
    id: 'app-2',
    status: 'pending',
    phone: '9822222222',
    email: 'pending@example.com',
    fullName: 'प्रलंबित सदस्य',
  },
];

function makeRecord(
  overrides: Partial<MemberChangeRequestRecord>
): MemberChangeRequestRecord {
  return {
    id: 'mcr-1',
    applicationId: 'app-1',
    memberNumber: 'MS/2026/MAHA/0001',
    applicantName: 'राजेश पाटील',
    applicantPhone: '9876543210',
    applicantDistrict: 'पुणे',
    currentSnapshot: {},
    proposedChanges: { fullName: 'राजेश पाटील (सुधारित)' },
    reason: 'नावातील स्पेलिंग दुरुस्तीसाठी',
    status: 'approved',
    reviewedBy: AUTO_FIRST_TIME_REVIEWER,
    reviewNote: '',
    createdAt: '2026-11-29T00:00:00.000Z',
    reviewedAt: '2026-11-29T00:00:00.000Z',
    ...overrides,
  };
}

test('matchMemberCredentials matches exact phone and case-insensitive email', () => {
  const res = matchMemberCredentials(SAMPLE_MEMBERS, '9876543210', '  rajesh.patil@example.com ');
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.member.id, 'app-1');
  }
});

test('matchMemberCredentials accepts Devanagari digits for phone', () => {
  const res = matchMemberCredentials(SAMPLE_MEMBERS, '९८७६५४३२१०', 'rajesh.patil@example.com');
  assert.equal(res.ok, true);
});

test('matchMemberCredentials returns EMAIL_MISMATCH when phone matches but email does not', () => {
  const res = matchMemberCredentials(SAMPLE_MEMBERS, '9876543210', 'wrong@example.com');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.code, 'EMAIL_MISMATCH');
    assert.match(res.message, /ईमेल आयडी जुळत नाही/);
  }
});

test('matchMemberCredentials returns PHONE_MISMATCH when email matches but phone does not', () => {
  const res = matchMemberCredentials(SAMPLE_MEMBERS, '9111111111', 'rajesh.patil@example.com');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.code, 'PHONE_MISMATCH');
    assert.match(res.message, /मोबाईल नंबर जुळत नाही/);
  }
});

test('matchMemberCredentials ignores pending (non-approved) records', () => {
  const res = matchMemberCredentials(SAMPLE_MEMBERS, '9822222222', 'pending@example.com');
  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.code, 'CREDENTIAL_MISMATCH');
  }
});

test('computeEligibilityFromRecords marks first request as instant auto-approved tier', () => {
  const el = computeEligibilityFromRecords([]);
  assert.equal(el.eligible, true);
  assert.equal(el.isFirstTime, true);
  assert.equal(el.approvedCount, 0);
  assert.equal(el.hasPending, false);
});

test('computeEligibilityFromRecords allows second change immediately after 1st auto-approved change (routed to Admin Panel)', () => {
  const now = new Date('2026-11-29T05:00:00.000Z').getTime();
  const firstAuto = makeRecord({
    status: 'approved',
    reviewedBy: AUTO_FIRST_TIME_REVIEWER,
    createdAt: '2026-11-29T04:55:00.000Z',
    reviewedAt: '2026-11-29T04:55:00.000Z',
  });
  const el = computeEligibilityFromRecords([firstAuto], now);
  assert.equal(el.eligible, true);
  assert.equal(el.isFirstTime, false);
  assert.equal(el.approvedCount, 1);
  assert.equal(el.cooldownDaysRemaining, 0);
});

test('computeEligibilityFromRecords blocks while a 2nd-time request is pending in Admin Panel', () => {
  const firstAuto = makeRecord({ id: 'mcr-1', status: 'approved', reviewedBy: AUTO_FIRST_TIME_REVIEWER });
  const secondPending = makeRecord({
    id: 'mcr-2',
    status: 'pending',
    reviewedBy: '',
    createdAt: '2026-11-29T05:00:00.000Z',
    reviewedAt: '',
  });
  const el = computeEligibilityFromRecords([firstAuto, secondPending]);
  assert.equal(el.eligible, false);
  assert.equal(el.hasPending, true);
  assert.equal(el.pendingRequestId, 'mcr-2');
});

test('computeEligibilityFromRecords enforces 30-day cooldown after Admin-approved 2nd change', () => {
  const now = new Date('2026-11-29T05:00:00.000Z').getTime();
  const adminApproved = makeRecord({
    id: 'mcr-2',
    status: 'approved',
    reviewedBy: 'padmakarshinde043@gmail.com',
    reviewedAt: '2026-11-25T05:00:00.000Z',
  });
  const el = computeEligibilityFromRecords([adminApproved], now);
  assert.equal(el.eligible, false);
  assert.equal(el.isFirstTime, false);
  assert.equal(el.cooldownDaysRemaining, 26);
});
