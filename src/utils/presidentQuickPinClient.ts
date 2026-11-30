import { getAuthHeaders, setAuthSessionToken } from '../api/sqlBridge';

const STORAGE_KEY = 'mahasangh_president_quick_pin_device_v1';

export interface LocalPresidentDeviceBinding {
  deviceId: string;
  deviceSecret: string;
  deviceLabel: string;
}

export interface PresidentQuickPinStatusResponse {
  status: string;
  eligible: boolean;
  locked: boolean;
  lockRemainingMinutes: number;
  deviceLabel?: string;
  shouldClearLocal?: boolean;
}

export interface EnrolledPresidentDeviceInfo {
  deviceId: string;
  deviceLabel: string;
  enrolledAt: string;
  lastUsedAt: string;
  isLocked: boolean;
  lockRemainingMinutes: number;
}

export function getLocalPresidentDeviceBinding(): LocalPresidentDeviceBinding | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalPresidentDeviceBinding>;
    if (
      parsed &&
      typeof parsed.deviceId === 'string' &&
      parsed.deviceId.trim() &&
      typeof parsed.deviceSecret === 'string' &&
      parsed.deviceSecret.trim()
    ) {
      return {
        deviceId: parsed.deviceId.trim(),
        deviceSecret: parsed.deviceSecret.trim(),
        deviceLabel: String(parsed.deviceLabel || 'राज्याध्यक्ष मोबाईल').trim(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveLocalPresidentDeviceBinding(binding: LocalPresidentDeviceBinding): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(binding));
    }
  } catch {
    // ignore storage errors
  }
}

export function clearLocalPresidentDeviceBinding(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function detectFriendlyDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'राज्याध्यक्ष मोबाईल';
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android मोबाईल';
  if (/iPhone/i.test(ua)) return 'iPhone मोबाईल';
  if (/iPad/i.test(ua)) return 'iPad टॅबलेट';
  if (/Mobile/i.test(ua)) return 'मोबाईल ब्राउझर';
  return 'संगणक / डेस्कटॉप ब्राउझर';
}

export async function checkPresidentQuickPinStatus(): Promise<PresidentQuickPinStatusResponse> {
  const local = getLocalPresidentDeviceBinding();
  if (!local) {
    return { status: 'success', eligible: false, locked: false, lockRemainingMinutes: 0 };
  }

  try {
    const res = await fetch('/api/auth/president-quick-pin/status', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: local.deviceId,
        deviceSecret: local.deviceSecret,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as PresidentQuickPinStatusResponse;
    if (data?.shouldClearLocal) {
      clearLocalPresidentDeviceBinding();
    }
    return {
      status: data?.status || 'success',
      eligible: Boolean(data?.eligible),
      locked: Boolean(data?.locked),
      lockRemainingMinutes: Number(data?.lockRemainingMinutes || 0),
      deviceLabel: data?.deviceLabel || local.deviceLabel,
      shouldClearLocal: Boolean(data?.shouldClearLocal),
    };
  } catch {
    return { status: 'error', eligible: false, locked: false, lockRemainingMinutes: 0 };
  }
}

export async function loginWithPresidentQuickPin(pin: string): Promise<{
  ok: boolean;
  status: 'success' | 'wrong_pin' | 'locked' | 'invalid_device' | 'error';
  token?: string;
  message?: string;
  remainingAttempts?: number;
  lockRemainingMinutes?: number;
  shouldClearLocal?: boolean;
}> {
  const local = getLocalPresidentDeviceBinding();
  if (!local) {
    return {
      ok: false,
      status: 'invalid_device',
      message: 'या मोबाईलवर जलद पिन नोंद आढळली नाही. कृपया संपूर्ण पासवर्डने लॉगिन करा.',
      shouldClearLocal: true,
    };
  }

  const res = await fetch('/api/auth/president-quick-pin/login', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      deviceId: local.deviceId,
      deviceSecret: local.deviceSecret,
      pin,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (data?.shouldClearLocal) {
    clearLocalPresidentDeviceBinding();
  }

  if (res.ok && data?.status === 'success') {
    if (data.token) {
      setAuthSessionToken(data.token);
    }
    return { ok: true, status: 'success', token: data.token };
  }

  if (data?.status === 'locked') {
    return {
      ok: false,
      status: 'locked',
      lockRemainingMinutes: Number(data.lockRemainingMinutes || 15),
      message: data.message || 'जलद पिन तात्पुरता लॉक आहे. कृपया संपूर्ण पासवर्डने लॉगिन करा.',
    };
  }

  if (data?.shouldClearLocal) {
    return {
      ok: false,
      status: 'invalid_device',
      shouldClearLocal: true,
      message: data.message || 'जलद पिन नोंद निष्क्रिय झाली आहे. कृपया संपूर्ण पासवर्डने लॉगिन करा.',
    };
  }

  return {
    ok: false,
    status: 'wrong_pin',
    remainingAttempts: typeof data?.remainingAttempts === 'number' ? data.remainingAttempts : undefined,
    message: data?.message || 'चुकीचा ४ अंकी पिन!',
  };
}

export async function enrollPresidentQuickPin(
  pin: string,
  deviceLabel?: string
): Promise<{
  ok: boolean;
  message?: string;
  deviceId?: string;
  deviceLabel?: string;
  activeDeviceCount?: number;
}> {
  const existing = getLocalPresidentDeviceBinding();
  const label = (deviceLabel || '').trim() || detectFriendlyDeviceLabel();

  const res = await fetch('/api/auth/president-quick-pin/enroll', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      pin,
      deviceLabel: label,
      existingDeviceId: existing?.deviceId || '',
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.status !== 'success' || !data?.deviceId || !data?.deviceSecret) {
    return {
      ok: false,
      message: data?.message || 'जलद पिन सेट करताना अडचण आली.',
    };
  }

  saveLocalPresidentDeviceBinding({
    deviceId: data.deviceId,
    deviceSecret: data.deviceSecret,
    deviceLabel: data.deviceLabel || label,
  });

  return {
    ok: true,
    deviceId: data.deviceId,
    deviceLabel: data.deviceLabel || label,
    activeDeviceCount: Number(data.activeDeviceCount || 1),
  };
}

export async function fetchEnrolledPresidentDevices(): Promise<{
  ok: boolean;
  devices: EnrolledPresidentDeviceInfo[];
  message?: string;
}> {
  try {
    const res = await fetch('/api/auth/president-quick-pin/devices', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { ...getAuthHeaders() },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.status !== 'success') {
      return { ok: false, devices: [], message: data?.message || 'माहिती मिळू शकली नाही.' };
    }
    return {
      ok: true,
      devices: Array.isArray(data.devices) ? data.devices : [],
    };
  } catch (err: any) {
    return { ok: false, devices: [], message: err?.message || 'नेटवर्क त्रुटी' };
  }
}

export async function revokePresidentQuickPinDevice(options: {
  deviceId?: string;
  revokeAll?: boolean;
}): Promise<{
  ok: boolean;
  revokedCount?: number;
  activeDeviceCount?: number;
  message?: string;
}> {
  const local = getLocalPresidentDeviceBinding();
  const res = await fetch('/api/auth/president-quick-pin/revoke', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({
      deviceId: options.deviceId || '',
      revokeAll: Boolean(options.revokeAll),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.status !== 'success') {
    return { ok: false, message: data?.message || 'डिव्हाइस रद्द करता आले नाही.' };
  }

  if (options.revokeAll || (local && options.deviceId && local.deviceId === options.deviceId)) {
    clearLocalPresidentDeviceBinding();
  }

  return {
    ok: true,
    revokedCount: Number(data.revokedCount || 0),
    activeDeviceCount: Number(data.activeDeviceCount || 0),
  };
}
