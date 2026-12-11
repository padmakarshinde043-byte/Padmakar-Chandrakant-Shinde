import {
  OfficialMember,
  AppointedPostItem,
  formatAppointedPostWithTaluka,
} from '../data/rkMaharashtraData';
import { MembershipApplication } from '../data/mahasanghData';
import { filterAndSortDistrictOfficials, matchesDistrictName } from './officialsCache';
import { toEnglishDigits } from './formatters';
import {
  deriveGenderFromSalutation,
  resolveMemberGender,
  type MemberGender,
} from './memberGender';

export type ContactGenderFilter = 'female' | 'all' | 'male';

export interface MahasanghContactEntry {
  id: string;
  srNo: number;
  fullName: string;
  gender: MemberGender;
  roleLabel: string;
  rawPost: string;
  isOfficial: boolean;
  isTopStateRank: boolean;
  district: string;
  taluka: string;
  centerName: string;
  locationLine: string;
  mobileDigits: string;
  displayMobile: string;
  memberNumber?: string;
}

export interface TalukaMemberGroup {
  taluka: string;
  members: MahasanghContactEntry[];
}

export interface DistrictContactDirectory {
  district: string;
  officials: MahasanghContactEntry[];
  talukaGroups: TalukaMemberGroup[];
  totalOfficials: number;
  totalMembers: number;
  totalTalukas: number;
}

const UNKNOWN_TALUKA_LABEL = 'इतर / तालुका नोंद नाही';

export function normalizeContactMobile10(raw?: string | null): string {
  const digits = toEnglishDigits(String(raw || '')).replace(/\D/g, '');
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

function normalizeNameKey(raw?: string | null): string {
  return String(raw || '')
    .replace(/^(श्री\.?|श्रीमती\.?|सौ\.?|डॉ\.?|प्रा\.?|ॲड\.?)\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function buildOfficialFullName(o: OfficialMember): string {
  return [o.salutation, o.firstName, o.middleName, o.lastName]
    .map((p) => String(p || '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveOfficialGender(
  o: OfficialMember,
  matchedMember?: MembershipApplication
): MemberGender {
  const fromSal = deriveGenderFromSalutation(o.salutation);
  if (fromSal) return fromSal;

  if (matchedMember) {
    const fromMatchedMember = resolveMemberGender(matchedMember);
    if (fromMatchedMember) return fromMatchedMember;
  }

  const rawPost = String(o.appointedPost || '');
  if (rawPost.includes('महिला')) return 'स्त्री';

  return resolveMemberGender({
    salutation: o.salutation || '',
    fullName: buildOfficialFullName(o),
    gender: '',
  });
}

function buildMemberFullName(m: MembershipApplication): string {
  const rawName = String(m.fullName || '').trim().replace(/\s+/g, ' ');
  const sal = String(m.salutation || '').trim();
  if (!rawName) return sal || 'अनामिक सदस्य';
  if (sal && !rawName.startsWith(sal.replace(/\.$/, ''))) {
    return `${sal} ${rawName}`.replace(/\s+/g, ' ').trim();
  }
  return rawName;
}

export function formatLocationCenterTaluka(centerName?: string, taluka?: string): string {
  const cleanCenter = String(centerName || '').trim();
  const cleanTaluka = String(taluka || '').trim();

  if (cleanCenter && cleanTaluka && cleanTaluka !== UNKNOWN_TALUKA_LABEL) {
    // Avoid duplicating taluka name if center string already ends with it
    if (cleanCenter.includes(cleanTaluka)) {
      return cleanCenter;
    }
    return `${cleanCenter} · ता. ${cleanTaluka}`;
  }
  if (cleanCenter) return cleanCenter;
  if (cleanTaluka && cleanTaluka !== UNKNOWN_TALUKA_LABEL) return `ता. ${cleanTaluka}`;
  return 'केंद्र / तालुका नोंद नाही';
}

export function buildDistrictContactDirectory(params: {
  district: string;
  officials: OfficialMember[];
  approvedMembers: MembershipApplication[];
  postsList: AppointedPostItem[];
}): DistrictContactDirectory {
  const { district, officials, approvedMembers, postsList } = params;

  // Filter approved members strictly to selected district
  const districtMembers = (approvedMembers || []).filter(
    (m) => m && matchesDistrictName(m.district, district)
  );

  // Index approved members by mobile & memberNumber to enrich officials with missing taluka/center info
  const memberByMobile = new Map<string, MembershipApplication>();
  const memberByNumber = new Map<string, MembershipApplication>();
  for (const m of districtMembers) {
    const mob = normalizeContactMobile10(m.phone);
    if (mob.length === 10 && !memberByMobile.has(mob)) {
      memberByMobile.set(mob, m);
    }
    const memNo = String(m.memberNumber || '').trim();
    if (memNo && !memberByNumber.has(memNo)) {
      memberByNumber.set(memNo, m);
    }
  }

  // 1. Sort district officials strictly by rank starting from 'राज्य प्रतिनिधी'
  const sortedOfficials = filterAndSortDistrictOfficials(officials || [], district, postsList);

  const officialMobileSet = new Set<string>();
  const officialMemberNoSet = new Set<string>();
  const officialNameSet = new Set<string>();

  const officialEntries: MahasanghContactEntry[] = sortedOfficials.map((o, idx) => {
    const mobileDigits = normalizeContactMobile10(o.mobile);
    const fullName = buildOfficialFullName(o);
    const matchedMember =
      (mobileDigits.length === 10 ? memberByMobile.get(mobileDigits) : undefined) ||
      (o.memberNumber ? memberByNumber.get(String(o.memberNumber).trim()) : undefined);

    const taluka = String(o.taluka || matchedMember?.taluka || '').trim();
    const centerName = String(o.workingPlace || matchedMember?.centerName || '').trim();
    const rawPost = String(o.appointedPost || '').trim();
    const roleLabel = rawPost
      ? formatAppointedPostWithTaluka(rawPost, o.taluka)
      : 'पदाधिकारी';
    const isTopStateRank =
      rawPost.includes('राज्य प्रतिनिधी') ||
      rawPost.includes('विभाग प्रतिनिधी') ||
      rawPost === 'जिल्हाध्यक्ष';

    if (mobileDigits.length === 10) officialMobileSet.add(mobileDigits);
    if (o.memberNumber) officialMemberNoSet.add(String(o.memberNumber).trim());
    const nameKey = normalizeNameKey(fullName);
    if (nameKey) officialNameSet.add(nameKey);

    return {
      id: `official-${o.id || idx}`,
      srNo: idx + 1,
      fullName,
      gender: resolveOfficialGender(o, matchedMember),
      roleLabel,
      rawPost,
      isOfficial: true,
      isTopStateRank,
      district: o.district || district,
      taluka,
      centerName,
      locationLine: formatLocationCenterTaluka(centerName, taluka),
      mobileDigits,
      displayMobile: mobileDigits || String(o.mobile || '').trim(),
      memberNumber: o.memberNumber || matchedMember?.memberNumber,
    };
  });

  // 2. Remaining approved members (deduplicated against officials and against duplicate member mobiles)
  const seenMemberMobiles = new Set<string>();
  const talukaMap = new Map<string, MahasanghContactEntry[]>();

  for (const m of districtMembers) {
    const mobileDigits = normalizeContactMobile10(m.phone);
    const memNo = String(m.memberNumber || '').trim();
    const fullName = buildMemberFullName(m);
    const nameKey = normalizeNameKey(fullName);

    // Exclude anyone already appearing in the Officials list
    if (mobileDigits.length === 10 && officialMobileSet.has(mobileDigits)) continue;
    if (memNo && officialMemberNoSet.has(memNo)) continue;
    if (nameKey && officialNameSet.has(nameKey)) continue;

    // Avoid duplicate entries for the same mobile inside members list
    if (mobileDigits.length === 10) {
      if (seenMemberMobiles.has(mobileDigits)) continue;
      seenMemberMobiles.add(mobileDigits);
    }

    const talukaKey = String(m.taluka || '').trim() || UNKNOWN_TALUKA_LABEL;
    const centerName = String(m.centerName || '').trim();

    const entry: MahasanghContactEntry = {
      id: `member-${m.id || memNo || mobileDigits || nameKey}`,
      srNo: 0, // assigned after sorting within taluka
      fullName,
      gender: resolveMemberGender(m),
      roleLabel: 'सदस्य',
      rawPost: 'सदस्य',
      isOfficial: false,
      isTopStateRank: false,
      district: m.district || district,
      taluka: talukaKey,
      centerName,
      locationLine: formatLocationCenterTaluka(centerName, talukaKey),
      mobileDigits,
      displayMobile: mobileDigits || String(m.phone || '').trim(),
      memberNumber: memNo || undefined,
    };

    const bucket = talukaMap.get(talukaKey) || [];
    bucket.push(entry);
    talukaMap.set(talukaKey, bucket);
  }

  // Sort talukas in Marathi alphabetical order (push unknown taluka to bottom)
  const sortedTalukaNames = Array.from(talukaMap.keys()).sort((a, b) => {
    if (a === UNKNOWN_TALUKA_LABEL) return 1;
    if (b === UNKNOWN_TALUKA_LABEL) return -1;
    return a.localeCompare(b, 'mr');
  });

  const talukaGroups: TalukaMemberGroup[] = sortedTalukaNames.map((talukaName) => {
    const members = (talukaMap.get(talukaName) || [])
      .sort((a, b) => a.fullName.localeCompare(b.fullName, 'mr'))
      .map((entry, idx) => ({
        ...entry,
        srNo: idx + 1,
      }));
    return {
      taluka: talukaName,
      members,
    };
  });

  const totalMembers = talukaGroups.reduce((acc, g) => acc + g.members.length, 0);

  return {
    district,
    officials: officialEntries,
    talukaGroups,
    totalOfficials: officialEntries.length,
    totalMembers,
    totalTalukas: talukaGroups.length,
  };
}

export function filterContactDirectoryByGender(
  directory: DistrictContactDirectory,
  genderFilter: ContactGenderFilter
): DistrictContactDirectory {
  if (genderFilter === 'all') return directory;

  const targetGender: MemberGender = genderFilter === 'female' ? 'स्त्री' : 'पुरुष';

  const filteredOfficials = directory.officials
    .filter((entry) => entry.gender === targetGender)
    .map((entry, idx) => ({ ...entry, srNo: idx + 1 }));

  const filteredTalukaGroups: TalukaMemberGroup[] = [];
  for (const group of directory.talukaGroups) {
    const matchingMembers = group.members
      .filter((entry) => entry.gender === targetGender)
      .map((entry, idx) => ({ ...entry, srNo: idx + 1 }));

    if (matchingMembers.length > 0) {
      filteredTalukaGroups.push({
        taluka: group.taluka,
        members: matchingMembers,
      });
    }
  }

  const totalMembers = filteredTalukaGroups.reduce((acc, g) => acc + g.members.length, 0);

  return {
    district: directory.district,
    officials: filteredOfficials,
    talukaGroups: filteredTalukaGroups,
    totalOfficials: filteredOfficials.length,
    totalMembers,
    totalTalukas: filteredTalukaGroups.length,
  };
}

export function filterDistrictContactDirectory(
  directory: DistrictContactDirectory,
  rawQuery: string
): DistrictContactDirectory {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return directory;
  const qDigits = toEnglishDigits(q).replace(/\D/g, '');

  const matchesEntry = (entry: MahasanghContactEntry): boolean => {
    const haystack = `${entry.fullName} ${entry.roleLabel} ${entry.taluka} ${entry.centerName} ${entry.displayMobile} ${entry.memberNumber || ''}`.toLowerCase();
    if (haystack.includes(q)) return true;
    if (qDigits.length >= 3 && entry.mobileDigits.includes(qDigits)) return true;
    return false;
  };

  const filteredOfficials = directory.officials
    .filter(matchesEntry)
    .map((entry, idx) => ({ ...entry, srNo: idx + 1 }));

  const filteredTalukaGroups: TalukaMemberGroup[] = [];
  for (const group of directory.talukaGroups) {
    const talukaMatchesDirectly = group.taluka.toLowerCase().includes(q);
    const matchingMembers = talukaMatchesDirectly
      ? group.members
      : group.members.filter(matchesEntry);

    if (matchingMembers.length > 0) {
      filteredTalukaGroups.push({
        taluka: group.taluka,
        members: matchingMembers.map((entry, idx) => ({ ...entry, srNo: idx + 1 })),
      });
    }
  }

  const totalMembers = filteredTalukaGroups.reduce((acc, g) => acc + g.members.length, 0);

  return {
    district: directory.district,
    officials: filteredOfficials,
    talukaGroups: filteredTalukaGroups,
    totalOfficials: filteredOfficials.length,
    totalMembers,
    totalTalukas: filteredTalukaGroups.length,
  };
}

export function buildTelHref(mobileDigits: string): string {
  const clean = normalizeContactMobile10(mobileDigits);
  if (clean.length === 10) return `tel:+91${clean}`;
  if (clean.length > 0) return `tel:${clean}`;
  return '';
}

export function buildWhatsAppHref(mobileDigits: string): string {
  const clean = normalizeContactMobile10(mobileDigits);
  if (clean.length === 10) return `https://wa.me/91${clean}`;
  return '';
}
