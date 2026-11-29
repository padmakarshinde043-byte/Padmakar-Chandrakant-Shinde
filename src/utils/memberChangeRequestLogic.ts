import { toEnglishDigits } from './formatters';
import { normalizePhone10 } from './applicationCleanup';

export interface MemberChangeFields {
  salutation?: string;
  fullName?: string;
  phone?: string;
  email?: string;
  district?: string;
  taluka?: string;
  centerName?: string;
  address?: string;
  photo?: string;
}

export interface MemberChangeRequestRecord {
  id: string;
  applicationId: string;
  memberNumber: string;
  applicantName: string;
  applicantPhone: string;
  applicantDistrict: string;
  currentSnapshot: MemberChangeFields;
  proposedChanges: MemberChangeFields;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy: string;
  reviewNote: string;
  createdAt: string;
  reviewedAt: string;
}

export interface MemberChangeEligibility {
  eligible: boolean;
  isFirstTime: boolean;
  approvedCount: number;
  hasPending: boolean;
  pendingRequestId?: string;
  pendingCreatedAt?: string;
  cooldownDaysRemaining: number;
  lastApprovedAt?: string;
  lastRejectedAt?: string;
  lastRejectedNote?: string;
}

export interface CredentialCandidate {
  id: string;
  status?: string;
  phone?: string;
  email?: string;
  memberNumber?: string;
  salutation?: string;
  fullName?: string;
  district?: string;
  taluka?: string;
  centerName?: string;
  address?: string;
  photo?: string;
}

export type CredentialMatchResult<T extends CredentialCandidate = CredentialCandidate> =
  | { ok: true; member: T }
  | {
      ok: false;
      code: 'INVALID_INPUT' | 'PHONE_MISMATCH' | 'EMAIL_MISMATCH' | 'CREDENTIAL_MISMATCH';
      message: string;
    };

export const AUTO_FIRST_TIME_REVIEWER = 'system_auto_first_time';
export const ADMIN_COOLDOWN_DAYS = 30;
export const ADMIN_COOLDOWN_MS = ADMIN_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export function normalizeVerifyEmail(raw: unknown): string {
  return String(raw ?? '').trim().toLowerCase();
}

export function normalizeVerifyPhone(raw: unknown): string {
  return normalizePhone10(toEnglishDigits(String(raw ?? '')));
}

/**
 * Verifies a member's 10-digit mobile number AND exact email ID against approved member records.
 * Returns specific Marathi mismatch errors without leaking any stored PII.
 */
export function matchMemberCredentials<T extends CredentialCandidate>(
  candidates: T[],
  phoneInput: string,
  emailInput: string
): CredentialMatchResult<T> {
  const cleanPhone = normalizeVerifyPhone(phoneInput);
  const cleanEmail = normalizeVerifyEmail(emailInput);

  if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'कृपया वैध १० अंकी मोबाईल नंबर प्रविष्ट करा.',
    };
  }

  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'कृपया वैध व अचूक ई-मेल आयडी प्रविष्ट करा.',
    };
  }

  const approved = candidates.filter((c) => c && c.status === 'approved');

  const phoneMatches = approved.filter((c) => normalizeVerifyPhone(c.phone) === cleanPhone);
  if (phoneMatches.length > 0) {
    const exactMatch = phoneMatches.find((c) => normalizeVerifyEmail(c.email) === cleanEmail);
    if (exactMatch) {
      return { ok: true, member: exactMatch };
    }
    return {
      ok: false,
      code: 'EMAIL_MISMATCH',
      message:
        'ईमेल आयडी जुळत नाही. कृपया सदस्यत्व अर्जात नोंदवलेला अचूक ईमेल आयडी तपासून पुन्हा प्रविष्ट करा.',
    };
  }

  const emailMatches = approved.filter((c) => normalizeVerifyEmail(c.email) === cleanEmail);
  if (emailMatches.length > 0) {
    return {
      ok: false,
      code: 'PHONE_MISMATCH',
      message:
        'मोबाईल नंबर जुळत नाही. कृपया सदस्यत्व अर्जात नोंदवलेला अचूक १० अंकी मोबाईल नंबर प्रविष्ट करा.',
    };
  }

  return {
    ok: false,
    code: 'CREDENTIAL_MISMATCH',
    message:
      'मोबाईल नंबर किंवा ईमेल आयडी जुळत नाही. कृपया मंजूर सदस्यत्व अर्जातील अचूक मोबाईल नंबर आणि ईमेल आयडी प्रविष्ट करा.',
  };
}

/**
 * Computes eligibility and whether the next submission is first-time (instant auto-approve)
 * or second-time+ (requires Admin Panel review).
 *
 * Rules:
 * - 0 prior approved changes -> eligible, isFirstTime = true (instant auto-approval).
 * - 1st change auto-approved (reviewedBy === 'system_auto_first_time') -> member IS eligible
 *   to submit a 2nd change immediately, which goes to the Admin Panel (isFirstTime = false).
 * - Active pending request in Admin Panel -> blocked until admin reviews it.
 * - Admin-approved request (2nd+ change) -> 30-day cooldown applies before next request.
 */
export function computeEligibilityFromRecords(
  records: MemberChangeRequestRecord[],
  nowMs = Date.now()
): MemberChangeEligibility {
  const sorted = [...records].sort((a, b) =>
    String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );

  const approvedRecords = sorted.filter((r) => r.status === 'approved');
  const approvedCount = approvedRecords.length;
  const isFirstTime = approvedCount === 0;

  const pending = sorted.find((r) => r.status === 'pending');
  if (pending) {
    return {
      eligible: false,
      isFirstTime: false,
      approvedCount,
      hasPending: true,
      pendingRequestId: pending.id,
      pendingCreatedAt: pending.createdAt,
      cooldownDaysRemaining: 0,
    };
  }

  // Cooldown applies only after an Admin-approved (2nd+) modification,
  // NOT after the 1st instant self-correction (so a 2nd change can be sent to Admin Panel).
  const latestAdminApproved = approvedRecords
    .filter((r) => r.reviewedBy !== AUTO_FIRST_TIME_REVIEWER)
    .sort((a, b) =>
      String(b.reviewedAt || b.createdAt || '').localeCompare(
        String(a.reviewedAt || a.createdAt || '')
      )
    )[0];

  if (latestAdminApproved) {
    const refTime = new Date(
      latestAdminApproved.reviewedAt || latestAdminApproved.createdAt
    ).getTime();
    if (Number.isFinite(refTime)) {
      const elapsed = nowMs - refTime;
      if (elapsed >= 0 && elapsed < ADMIN_COOLDOWN_MS) {
        const remainingDays = Math.max(
          1,
          Math.ceil((ADMIN_COOLDOWN_MS - elapsed) / (24 * 60 * 60 * 1000))
        );
        return {
          eligible: false,
          isFirstTime: false,
          approvedCount,
          hasPending: false,
          cooldownDaysRemaining: remainingDays,
          lastApprovedAt: latestAdminApproved.reviewedAt || latestAdminApproved.createdAt,
        };
      }
    }
  }

  const latestAnyApproved = approvedRecords[0];
  const latestRejected = sorted.find((r) => r.status === 'rejected');
  return {
    eligible: true,
    isFirstTime,
    approvedCount,
    hasPending: false,
    cooldownDaysRemaining: 0,
    lastApprovedAt: latestAnyApproved?.reviewedAt || latestAnyApproved?.createdAt,
    lastRejectedAt: latestRejected?.reviewedAt || latestRejected?.createdAt,
    lastRejectedNote: latestRejected?.reviewNote || '',
  };
}
