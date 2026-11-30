import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_APPOINTED_POSTS, OfficialMember } from '../data/rkMaharashtraData';
import { MembershipApplication } from '../data/mahasanghData';
import {
  buildDistrictContactDirectory,
  filterDistrictContactDirectory,
  buildTelHref,
  buildWhatsAppHref,
} from './mahasanghContactBuilder';

const sampleOfficials: OfficialMember[] = [
  {
    id: 'o3',
    salutation: 'श्री.',
    firstName: 'प्रदीप',
    lastName: 'जाधव',
    appointedPost: 'तालुका अध्यक्ष',
    district: 'बीड',
    taluka: 'गेवराई',
    currentCadre: 'केंद्रप्रमुख',
    workingPlace: 'केंद्र गेवराई',
    mobile: '9822000003',
    updatedAt: '2026-01-03T00:00:00.000Z',
  },
  {
    id: 'o2',
    salutation: 'श्री.',
    firstName: 'संतोष',
    lastName: 'देशमुख',
    appointedPost: 'जिल्हाध्यक्ष',
    district: 'बीड',
    taluka: 'बीड',
    currentCadre: 'केंद्रप्रमुख',
    workingPlace: 'केंद्र पाली',
    mobile: '9822000002',
    updatedAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'o1',
    salutation: 'श्री.',
    firstName: 'राजेंद्र',
    lastName: 'पाटील',
    appointedPost: 'राज्य प्रतिनिधी',
    district: 'बीड',
    taluka: '',
    currentCadre: 'केंद्रप्रमुख',
    workingPlace: '',
    mobile: '9822000001',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'o_other',
    salutation: 'श्री.',
    firstName: 'इतर',
    lastName: 'जिल्हा',
    appointedPost: 'जिल्हाध्यक्ष',
    district: 'पुणे',
    taluka: 'हवेली',
    currentCadre: 'केंद्रप्रमुख',
    workingPlace: 'केंद्र पुणे',
    mobile: '9822000099',
    updatedAt: '2026-01-04T00:00:00.000Z',
  },
];

const sampleApprovedMembers: MembershipApplication[] = [
  // Same mobile as राज्य प्रतिनिधी (should enrich taluka/center AND be deduplicated from members)
  {
    id: 'm1',
    applicationNumber: 'APP-1',
    salutation: 'श्री.',
    fullName: 'राजेंद्र पाटील',
    phone: '9822000001',
    email: 'r@example.com',
    address: 'बीड',
    district: 'बीड',
    taluka: 'अंबाजोगाई',
    centerName: 'केंद्र अंबाजोगाई शहर',
    education: 'M.A.',
    professional: 'केंद्रप्रमुख',
    status: 'approved',
    memberNumber: 'MS-001',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'm2',
    applicationNumber: 'APP-2',
    salutation: 'श्री.',
    fullName: 'विजय कुलकर्णी',
    phone: '9822000010',
    email: 'v@example.com',
    address: 'केज',
    district: 'बीड',
    taluka: 'केज',
    centerName: 'केंद्र युसुफवडगाव',
    education: 'B.Ed.',
    professional: 'केंद्रप्रमुख',
    status: 'approved',
    memberNumber: 'MS-002',
    createdAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'm3',
    applicationNumber: 'APP-3',
    salutation: 'श्रीमती',
    fullName: 'सुनीता मोरे',
    phone: '9822000011',
    email: 's@example.com',
    address: 'अंबाजोगाई',
    district: 'बीड',
    taluka: 'अंबाजोगाई',
    centerName: 'केंद्र बर्दापूर',
    education: 'M.Ed.',
    professional: 'केंद्रप्रमुख',
    status: 'approved',
    memberNumber: 'MS-003',
    createdAt: '2026-01-03T00:00:00.000Z',
  },
  {
    id: 'm_pune',
    applicationNumber: 'APP-4',
    salutation: 'श्री.',
    fullName: 'पुणे सदस्य',
    phone: '9822000012',
    email: 'p@example.com',
    address: 'पुणे',
    district: 'पुणे',
    taluka: 'हवेली',
    centerName: 'केंद्र हवेली',
    education: 'B.A.',
    professional: 'केंद्रप्रमुख',
    status: 'approved',
    memberNumber: 'MS-004',
    createdAt: '2026-01-04T00:00:00.000Z',
  },
];

test('sorts officials from राज्य प्रतिनिधी onward, enriches center/taluka, deduplicates officials from members, and groups remaining members taluka-wise', () => {
  const dir = buildDistrictContactDirectory({
    district: 'बीड',
    officials: sampleOfficials,
    approvedMembers: sampleApprovedMembers,
    postsList: DEFAULT_APPOINTED_POSTS,
  });

  // 3 Beed officials ranked strictly starting from राज्य प्रतिनिधी
  assert.equal(dir.totalOfficials, 3);
  assert.equal(dir.officials[0].rawPost, 'राज्य प्रतिनिधी');
  assert.equal(dir.officials[0].srNo, 1);
  assert.equal(dir.officials[0].taluka, 'अंबाजोगाई');
  assert.equal(dir.officials[0].centerName, 'केंद्र अंबाजोगाई शहर');
  assert.equal(dir.officials[1].rawPost, 'जिल्हाध्यक्ष');
  assert.equal(dir.officials[2].rawPost, 'तालुका अध्यक्ष');

  // Remaining approved Beed members (deduplicated: m1 excluded, m_pune excluded -> 2 members across 2 talukas)
  assert.equal(dir.totalMembers, 2);
  assert.equal(dir.totalTalukas, 2);
  assert.deepEqual(
    dir.talukaGroups.map((g) => g.taluka),
    ['अंबाजोगाई', 'केज']
  );
  assert.equal(dir.talukaGroups[0].members[0].roleLabel, 'सदस्य');
  assert.equal(dir.talukaGroups[0].members[0].centerName, 'केंद्र बर्दापूर');
});

test('quick search filters across officials and taluka groups by name, center, or mobile digits', () => {
  const dir = buildDistrictContactDirectory({
    district: 'बीड',
    officials: sampleOfficials,
    approvedMembers: sampleApprovedMembers,
    postsList: DEFAULT_APPOINTED_POSTS,
  });

  const byCenter = filterDistrictContactDirectory(dir, 'युसुफवडगाव');
  assert.equal(byCenter.totalOfficials, 0);
  assert.equal(byCenter.totalMembers, 1);
  assert.equal(byCenter.talukaGroups[0].taluka, 'केज');

  const byMobileMarathi = filterDistrictContactDirectory(dir, '०००१');
  assert.equal(byMobileMarathi.totalOfficials, 1);
  assert.equal(byMobileMarathi.officials[0].rawPost, 'राज्य प्रतिनिधी');

  assert.equal(buildTelHref('+91 98220-00001'), 'tel:+919822000001');
  assert.equal(buildWhatsAppHref('9822000001'), 'https://wa.me/919822000001');
});
