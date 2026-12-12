import { toEnglishDigits } from './formatters';

export interface MemberPortalProfile {
  id: string;
  memberNumber: string;
  salutation: string;
  fullName: string;
  phone: string;
  email?: string;
  district: string;
  taluka: string;
  centerName: string;
  officialPost?: string;
}

export function normalizeMemberPhone10(raw: unknown): string {
  const digits = toEnglishDigits(String(raw ?? '')).replace(/\D/g, '');
  if (digits.length < 10) return '';
  return digits.slice(-10);
}

export function normalizeFourDigitPin(raw: unknown): string {
  return toEnglishDigits(String(raw ?? '')).replace(/\D/g, '').slice(0, 4);
}

export function isValidFourDigitPinFormat(raw: unknown): boolean {
  const digitsOnly = toEnglishDigits(String(raw ?? '')).trim();
  return /^\d{4}$/.test(digitsOnly);
}

export function normalizeSixDigitOtp(raw: unknown): string {
  return toEnglishDigits(String(raw ?? '')).replace(/\D/g, '').slice(0, 6);
}

export function isRealMemberAuthEmail(raw: unknown): boolean {
  const email = String(raw ?? '').trim().toLowerCase();
  if (!email || email.length > 254) return false;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return false;
  if (email.endsWith('@mahasangh.in') && /^\d+@mahasangh\.in$/.test(email)) {
    return false;
  }
  return true;
}

export function maskEmailForDisplay(raw: unknown): string {
  const email = String(raw ?? '').trim();
  if (!isRealMemberAuthEmail(email)) return '';
  const atIdx = email.indexOf('@');
  if (atIdx <= 1) return email;
  const local = email.slice(0, atIdx);
  const domain = email.slice(atIdx + 1);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export const MEMBER_AUTH_STORAGE_KEYS = {
  token: 'mahasangh_member_portal_token_v1',
  profile: 'mahasangh_member_portal_profile_v1',
  mockPins: 'mahasangh_mock_member_pins_v1',
} as const;

export function getKendraSetupStorageKey(phone: string): string {
  const p = normalizeMemberPhone10(phone) || 'guest';
  return `mahasangh_kendra_setup_v1_${p}`;
}

export function getKendraDiaryStorageKey(phone: string, year: number, monthIndex: number): string {
  const p = normalizeMemberPhone10(phone) || 'guest';
  return `mahasangh_kendra_diary_v1_${p}_${year}_${monthIndex}`;
}
