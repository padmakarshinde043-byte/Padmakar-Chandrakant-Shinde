import { MAHARASHTRA_DISTRICTS } from '../data/mahasanghData';
import { normalizeDistrictKey } from './centerUpdateHelper';
import { normalizeMemberPhone10 } from './memberAuth';

export interface PinStatsApprovedMemberInput {
  phone: string;
  salutation?: string;
  fullName?: string;
  memberNumber?: string;
  district?: string;
  taluka?: string;
  centerName?: string;
  officialPost?: string;
}

export interface PinStatsPinRecordInput {
  phone: string;
  pinHash?: string;
  pinCreatedAt?: string;
  lastLoginAt?: string;
  loginCount?: number;
  updatedAt?: string;
}

export interface PinLoginMemberDetail {
  phone: string;
  memberNumber: string;
  fullName: string;
  district: string;
  taluka: string;
  centerName: string;
  officialPost: string;
  pinCreatedAt: string;
  lastLoginAt: string;
  loginCount: number;
  hasKendraSetup: boolean;
}

export interface DistrictPinLoginRow {
  district: string;
  pinUsersCount: number;
  approvedMembersCount: number;
  adoptionPercent: number;
  totalLoginsCount: number;
  kendraSetupCount: number;
  latestActivityAt: string;
}

export interface DistrictPinLoginStatsSummary {
  generatedAt: string;
  totalApprovedMembers: number;
  totalPinCreatedUsers: number;
  totalLoginsCount: number;
  totalKendraSyncedUsers: number;
  activeDistrictsCount: number;
  totalDistrictsCount: number;
  districts: DistrictPinLoginRow[];
  users: PinLoginMemberDetail[];
}

export const UNKNOWN_DISTRICT_LABEL = 'जिल्हा अद्ययावत नाही';

export function canonicalizeStatsDistrict(rawDistrict?: string | null): string {
  const norm = normalizeDistrictKey(rawDistrict);
  return norm || UNKNOWN_DISTRICT_LABEL;
}

export function computeDistrictPinLoginStats(params: {
  approvedMembers: PinStatsApprovedMemberInput[];
  pinRecords: PinStatsPinRecordInput[];
  kendraSetupPhones?: Iterable<string>;
  nowIso?: string;
}): DistrictPinLoginStatsSummary {
  const kendraSet = new Set<string>();
  if (params.kendraSetupPhones) {
    for (const raw of params.kendraSetupPhones) {
      const p10 = normalizeMemberPhone10(raw);
      if (p10.length === 10) kendraSet.add(p10);
    }
  }

  // Deduplicate approved members by 10-digit phone (preferring records with district & memberNumber)
  const memberByPhone = new Map<
    string,
    {
      phone: string;
      fullName: string;
      memberNumber: string;
      district: string;
      taluka: string;
      centerName: string;
      officialPost: string;
    }
  >();

  for (const m of params.approvedMembers || []) {
    const p10 = normalizeMemberPhone10(m?.phone);
    if (p10.length !== 10) continue;

    const fullTitle = [String(m.salutation || '').trim(), String(m.fullName || '').trim()]
      .filter(Boolean)
      .join(' ')
      .trim();
    const district = canonicalizeStatsDistrict(m.district);
    const memberNumber = String(m.memberNumber || '').trim();
    const nextEntry = {
      phone: p10,
      fullName: fullTitle || p10,
      memberNumber,
      district,
      taluka: String(m.taluka || '').trim(),
      centerName: String(m.centerName || '').trim(),
      officialPost: String(m.officialPost || '').trim(),
    };

    const existing = memberByPhone.get(p10);
    if (!existing) {
      memberByPhone.set(p10, nextEntry);
    } else {
      const existingHasRealDist = existing.district !== UNKNOWN_DISTRICT_LABEL;
      const nextHasRealDist = nextEntry.district !== UNKNOWN_DISTRICT_LABEL;
      const existingScore = (existingHasRealDist ? 2 : 0) + (existing.memberNumber ? 1 : 0);
      const nextScore = (nextHasRealDist ? 2 : 0) + (nextEntry.memberNumber ? 1 : 0);
      if (nextScore > existingScore) {
        memberByPhone.set(p10, nextEntry);
      }
    }
  }

  const districtOrder = new Map<string, number>();
  const districtBuckets = new Map<
    string,
    {
      district: string;
      pinUsersCount: number;
      approvedMembersCount: number;
      totalLoginsCount: number;
      kendraSetupCount: number;
      latestActivityAt: string;
    }
  >();

  const ensureBucket = (districtName: string) => {
    let bucket = districtBuckets.get(districtName);
    if (!bucket) {
      bucket = {
        district: districtName,
        pinUsersCount: 0,
        approvedMembersCount: 0,
        totalLoginsCount: 0,
        kendraSetupCount: 0,
        latestActivityAt: '',
      };
      districtBuckets.set(districtName, bucket);
    }
    return bucket;
  };

  MAHARASHTRA_DISTRICTS.forEach((d, idx) => {
    const canon = canonicalizeStatsDistrict(d);
    districtOrder.set(canon, idx);
    ensureBucket(canon);
  });

  for (const member of memberByPhone.values()) {
    const bucket = ensureBucket(member.district);
    bucket.approvedMembersCount += 1;
  }

  const seenPinPhones = new Set<string>();
  const users: PinLoginMemberDetail[] = [];
  let totalLoginsCount = 0;
  let totalKendraSyncedUsers = 0;

  for (const rec of params.pinRecords || []) {
    const p10 = normalizeMemberPhone10(rec?.phone);
    if (p10.length !== 10 || seenPinPhones.has(p10)) continue;
    const hasPinHash = Boolean(String(rec?.pinHash || '').trim());
    if (!hasPinHash) continue;

    seenPinPhones.add(p10);
    const member = memberByPhone.get(p10);
    const district = member ? member.district : UNKNOWN_DISTRICT_LABEL;
    const bucket = ensureBucket(district);

    const pinCreatedAt = String(rec.pinCreatedAt || rec.updatedAt || '').trim();
    const lastLoginAt = String(rec.lastLoginAt || rec.updatedAt || rec.pinCreatedAt || '').trim();
    const loginCount = Math.max(1, Number(rec.loginCount || 0) || 1);
    const hasKendraSetup = kendraSet.has(p10);

    bucket.pinUsersCount += 1;
    bucket.totalLoginsCount += loginCount;
    if (hasKendraSetup) {
      bucket.kendraSetupCount += 1;
      totalKendraSyncedUsers += 1;
    }
    if (lastLoginAt && (!bucket.latestActivityAt || lastLoginAt > bucket.latestActivityAt)) {
      bucket.latestActivityAt = lastLoginAt;
    }

    totalLoginsCount += loginCount;

    users.push({
      phone: p10,
      memberNumber: member?.memberNumber || '',
      fullName: member?.fullName || p10,
      district,
      taluka: member?.taluka || '',
      centerName: member?.centerName || '',
      officialPost: member?.officialPost || '',
      pinCreatedAt,
      lastLoginAt,
      loginCount,
      hasKendraSetup,
    });
  }

  // Remove UNKNOWN_DISTRICT_LABEL bucket if it has 0 approved members and 0 PIN users
  const unknownBucket = districtBuckets.get(UNKNOWN_DISTRICT_LABEL);
  if (unknownBucket && unknownBucket.approvedMembersCount === 0 && unknownBucket.pinUsersCount === 0) {
    districtBuckets.delete(UNKNOWN_DISTRICT_LABEL);
  }

  const districts: DistrictPinLoginRow[] = Array.from(districtBuckets.values())
    .map((b) => ({
      district: b.district,
      pinUsersCount: b.pinUsersCount,
      approvedMembersCount: b.approvedMembersCount,
      adoptionPercent:
        b.approvedMembersCount > 0
          ? Math.min(100, Math.round((b.pinUsersCount / b.approvedMembersCount) * 100))
          : 0,
      totalLoginsCount: b.totalLoginsCount,
      kendraSetupCount: b.kendraSetupCount,
      latestActivityAt: b.latestActivityAt,
    }))
    .sort((a, b) => {
      if (b.pinUsersCount !== a.pinUsersCount) return b.pinUsersCount - a.pinUsersCount;
      if (b.approvedMembersCount !== a.approvedMembersCount) {
        return b.approvedMembersCount - a.approvedMembersCount;
      }
      const oa = districtOrder.has(a.district) ? (districtOrder.get(a.district) as number) : 9999;
      const ob = districtOrder.has(b.district) ? (districtOrder.get(b.district) as number) : 9999;
      if (oa !== ob) return oa - ob;
      return a.district.localeCompare(b.district, 'mr');
    });

  users.sort((a, b) => {
    if (b.lastLoginAt !== a.lastLoginAt) return b.lastLoginAt.localeCompare(a.lastLoginAt);
    return a.fullName.localeCompare(b.fullName, 'mr');
  });

  const activeDistrictsCount = districts.filter(
    (d) => d.district !== UNKNOWN_DISTRICT_LABEL && d.pinUsersCount > 0
  ).length;

  return {
    generatedAt: params.nowIso || new Date().toISOString(),
    totalApprovedMembers: memberByPhone.size,
    totalPinCreatedUsers: users.length,
    totalLoginsCount,
    totalKendraSyncedUsers,
    activeDistrictsCount,
    totalDistrictsCount: MAHARASHTRA_DISTRICTS.length,
    districts,
    users,
  };
}

function escapeCsvCell(value: string | number): string {
  const raw = String(value ?? '');
  const safeFormula = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safeFormula.replace(/"/g, '""')}"`;
}

export function buildDistrictPinStatsCsv(stats: DistrictPinLoginStatsSummary): string {
  const headers = [
    'Sr. No.',
    'District',
    'PIN Created & Logged-In Members',
    'Total Approved Members',
    'Adoption %',
    'Total Logins',
    'Kendra/School Synced',
    'Latest Login (ISO)',
  ];
  const rows = stats.districts.map((d, idx) =>
    [
      idx + 1,
      d.district,
      d.pinUsersCount,
      d.approvedMembersCount,
      `${d.adoptionPercent}%`,
      d.totalLoginsCount,
      d.kendraSetupCount,
      d.latestActivityAt || '',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}
