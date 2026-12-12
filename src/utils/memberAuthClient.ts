import {
  MEMBER_AUTH_STORAGE_KEYS,
  MemberPortalProfile,
  normalizeMemberPhone10,
} from './memberAuth';

export interface MemberCheckResponse {
  status: 'success' | 'error';
  mode?: 'not_member' | 'needs_pin_setup' | 'needs_pin_login';
  isMember?: boolean;
  hasRegisteredEmail?: boolean;
  maskedEmail?: string;
  hasMemberNumber?: boolean;
  profile?: MemberPortalProfile;
  message?: string;
}

export interface MemberAuthSuccessResponse {
  status: 'success' | 'error';
  token?: string;
  profile?: MemberPortalProfile;
  pinCreated?: boolean;
  pinReset?: boolean;
  code?: string;
  message?: string;
}

export interface MemberSendOtpResponse {
  status: 'success' | 'error';
  sentViaEmail?: boolean;
  message?: string;
  code?: string;
  previewOtp?: string;
}

export function getStoredMemberSession(): {
  token: string | null;
  profile: MemberPortalProfile | null;
} {
  if (typeof window === 'undefined') return { token: null, profile: null };
  try {
    const token = window.localStorage.getItem(MEMBER_AUTH_STORAGE_KEYS.token);
    const rawProfile = window.localStorage.getItem(MEMBER_AUTH_STORAGE_KEYS.profile);
    const profile = rawProfile ? (JSON.parse(rawProfile) as MemberPortalProfile) : null;
    if (!token || !profile || !normalizeMemberPhone10(profile.phone)) {
      return { token: null, profile: null };
    }
    return { token, profile };
  } catch {
    return { token: null, profile: null };
  }
}

export function saveStoredMemberSession(token: string, profile: MemberPortalProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MEMBER_AUTH_STORAGE_KEYS.token, token);
    window.localStorage.setItem(MEMBER_AUTH_STORAGE_KEYS.profile, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStoredMemberSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(MEMBER_AUTH_STORAGE_KEYS.token);
    window.localStorage.removeItem(MEMBER_AUTH_STORAGE_KEYS.profile);
  } catch {
    // Ignore storage errors
  }
}

async function postMemberJson<T>(url: string, body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: T }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { ok: res.ok, status: res.status, data };
}

export async function checkMemberMobile(phone: string) {
  return postMemberJson<MemberCheckResponse>('/api/member-auth/check', { phone });
}

export async function setupMemberPin(phone: string, pin: string, confirmPin: string) {
  const res = await postMemberJson<MemberAuthSuccessResponse>('/api/member-auth/setup-pin', {
    phone,
    pin,
    confirmPin,
  });
  if (res.ok && res.data.token && res.data.profile) {
    saveStoredMemberSession(res.data.token, res.data.profile);
  }
  return res;
}

export async function loginMemberWithPin(phone: string, pin: string) {
  const res = await postMemberJson<MemberAuthSuccessResponse>('/api/member-auth/login', {
    phone,
    pin,
  });
  if (res.ok && res.data.token && res.data.profile) {
    saveStoredMemberSession(res.data.token, res.data.profile);
  }
  return res;
}

export async function sendMemberPinResetOtp(
  phone: string,
  email: string,
  memberNumber?: string
) {
  return postMemberJson<MemberSendOtpResponse>('/api/member-auth/forgot-pin/send-otp', {
    phone,
    email,
    memberNumber,
  });
}

export async function verifyMemberPinResetOtp(params: {
  phone: string;
  email: string;
  otp: string;
  newPin: string;
  confirmPin: string;
}) {
  const res = await postMemberJson<MemberAuthSuccessResponse>(
    '/api/member-auth/forgot-pin/verify-reset',
    params
  );
  if (res.ok && res.data.token && res.data.profile) {
    saveStoredMemberSession(res.data.token, res.data.profile);
  }
  return res;
}

export async function fetchMemberSessionMe(): Promise<{
  authenticated: boolean;
  profile: MemberPortalProfile | null;
}> {
  if (typeof window === 'undefined') return { authenticated: false, profile: null };
  const stored = getStoredMemberSession();
  const headers: Record<string, string> = {};
  if (stored.token) {
    headers.Authorization = `Bearer ${stored.token}`;
  }
  try {
    const res = await fetch('/api/member-auth/me', {
      method: 'GET',
      headers,
      credentials: 'include',
    });
    if (!res.ok) {
      return { authenticated: false, profile: null };
    }
    const data = (await res.json()) as {
      authenticated?: boolean;
      profile?: MemberPortalProfile | null;
    };
    if (data.authenticated && data.profile) {
      if (stored.token) {
        saveStoredMemberSession(stored.token, data.profile);
      }
      return { authenticated: true, profile: data.profile };
    }
    clearStoredMemberSession();
    return { authenticated: false, profile: null };
  } catch {
    return { authenticated: Boolean(stored.profile), profile: stored.profile };
  }
}

export async function logoutMemberSession(): Promise<void> {
  clearStoredMemberSession();
  try {
    await fetch('/api/member-auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Ignore offline logout failure
  }
}
