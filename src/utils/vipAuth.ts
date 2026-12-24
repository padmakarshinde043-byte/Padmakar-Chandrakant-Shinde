export interface VipStoredRecord {
  id: string;
  name: string;
  designation: string;
  district: string;
  phone: string;
  sourceType?: 'leader' | 'official' | 'member' | 'custom';
  sourceId?: string;
  isActive: boolean;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export interface VipPublicProfile {
  id: string;
  name: string;
  designation: string;
  district: string;
  phone: string;
  sourceType?: 'leader' | 'official' | 'member' | 'custom';
  sourceId?: string;
  isActive: boolean;
  hasPassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

export const VIP_SYSTEM_SETTING_KEY = 'mahasangh_vip_users_v1';

export function cleanVipText(value: unknown, maxLen = 160): string {
  return String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeVipPhone10(phone: unknown): string {
  const digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]\d{9}$/.test(digits)) return digits;
  if (digits.length === 11 && digits.startsWith('0') && /^[6-9]\d{9}$/.test(digits.slice(1))) {
    return digits.slice(1);
  }
  if (digits.length === 12 && digits.startsWith('91') && /^[6-9]\d{9}$/.test(digits.slice(2))) {
    return digits.slice(2);
  }
  return digits.slice(-10);
}

export function toVipPublicProfile(record: VipStoredRecord): VipPublicProfile {
  return {
    id: cleanVipText(record.id, 80),
    name: cleanVipText(record.name, 140),
    designation: cleanVipText(record.designation, 140),
    district: cleanVipText(record.district, 80),
    phone: cleanVipText(record.phone, 20),
    sourceType: record.sourceType || 'custom',
    sourceId: record.sourceId ? cleanVipText(record.sourceId, 120) : undefined,
    isActive: record.isActive !== false,
    hasPassword: Boolean(record.passwordHash && String(record.passwordHash).trim().length > 0),
    createdAt: String(record.createdAt || ''),
    updatedAt: String(record.updatedAt || ''),
    lastLoginAt: record.lastLoginAt ? String(record.lastLoginAt) : undefined,
  };
}

export function validateVipPasswordStrength(password: unknown): {
  ok: boolean;
  message?: string;
} {
  const raw = typeof password === 'string' ? password.trim() : '';
  if (raw.length < 4) {
    return {
      ok: false,
      message: 'Password must be at least 4 characters long.',
    };
  }
  if (raw.length > 128) {
    return {
      ok: false,
      message: 'Password cannot exceed 128 characters.',
    };
  }
  return { ok: true };
}

export function buildVipDisplayOptionLabel(vip: Pick<VipPublicProfile, 'name' | 'designation' | 'district'>): string {
  const parts: string[] = [cleanVipText(vip.name, 140)];
  const metaParts: string[] = [];
  const desig = cleanVipText(vip.designation, 100);
  const dist = cleanVipText(vip.district, 60);
  if (desig) metaParts.push(desig);
  if (dist && !desig.includes(dist)) metaParts.push(dist);
  if (metaParts.length > 0) {
    parts.push(`(${metaParts.join(' · ')})`);
  }
  return parts.join(' ');
}

export function normalizeVipRecordList(rawList: unknown): VipStoredRecord[] {
  if (!Array.isArray(rawList)) return [];
  const seenIds = new Set<string>();
  const normalized: VipStoredRecord[] = [];

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = cleanVipText(obj.id, 80);
    const name = cleanVipText(obj.name, 140);
    if (!id || !name || seenIds.has(id)) continue;
    seenIds.add(id);

    const srcType = obj.sourceType;
    const validSrcType: VipStoredRecord['sourceType'] =
      srcType === 'leader' || srcType === 'official' || srcType === 'member' || srcType === 'custom'
        ? srcType
        : 'custom';

    normalized.push({
      id,
      name,
      designation: cleanVipText(obj.designation, 140),
      district: cleanVipText(obj.district, 80),
      phone: normalizeVipPhone10(obj.phone),
      sourceType: validSrcType,
      sourceId: obj.sourceId ? cleanVipText(obj.sourceId, 120) : undefined,
      isActive: obj.isActive !== false,
      passwordHash: typeof obj.passwordHash === 'string' ? obj.passwordHash.trim() : '',
      createdAt: String(obj.createdAt || ''),
      updatedAt: String(obj.updatedAt || ''),
      lastLoginAt: obj.lastLoginAt ? String(obj.lastLoginAt) : undefined,
    });
  }

  return normalized;
}

export function sortVipRecordsForDisplay<T extends { name: string }>(records: T[]): T[] {
  return [...records].sort((a, b) => a.name.localeCompare(b.name, 'mr'));
}
