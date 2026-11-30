import crypto from 'crypto';
import { hashPassword, verifyPassword } from './serverAuth';

export const QUICK_PIN_SETTING_KEY = 'president_quick_pin_devices';
export const QUICK_PIN_MAX_ATTEMPTS = 5;
export const QUICK_PIN_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
export const QUICK_PIN_MAX_DEVICES = 5;

export interface PresidentTrustedDeviceRecord {
  deviceId: string;
  secretHash: string;
  pinHash: string;
  deviceLabel: string;
  enrolledAt: string;
  lastUsedAt: string;
  failedAttempts: number;
  lockedUntil: string | null;
  revokedAt: string | null;
  passwordVersion: number;
}

export interface PresidentQuickPinStore {
  passwordVersion: number;
  devices: PresidentTrustedDeviceRecord[];
}

export interface SanitizedPresidentDevice {
  deviceId: string;
  deviceLabel: string;
  enrolledAt: string;
  lastUsedAt: string;
  isLocked: boolean;
  lockRemainingMinutes: number;
}

const MARATHI_DIGIT_MAP: Record<string, string> = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

export function normalizeQuickPinDigits(raw: unknown): string {
  const str = String(raw ?? '').trim();
  let out = '';
  for (const ch of str) {
    if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (MARATHI_DIGIT_MAP[ch]) {
      out += MARATHI_DIGIT_MAP[ch];
    }
  }
  return out;
}

export function isValidFourDigitPin(raw: unknown): boolean {
  const digits = normalizeQuickPinDigits(raw);
  return /^\d{4}$/.test(digits);
}

export function sanitizeDeviceLabel(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return cleaned || 'राज्याध्यक्ष मोबाईल';
}

export function createEmptyQuickPinStore(): PresidentQuickPinStore {
  return {
    passwordVersion: 1,
    devices: [],
  };
}

export function normalizeQuickPinStore(raw: unknown): PresidentQuickPinStore {
  if (!raw || typeof raw !== 'object') {
    return createEmptyQuickPinStore();
  }
  const obj = raw as Partial<PresidentQuickPinStore>;
  const passwordVersion =
    typeof obj.passwordVersion === 'number' && Number.isFinite(obj.passwordVersion) && obj.passwordVersion >= 1
      ? Math.floor(obj.passwordVersion)
      : 1;
  const devices = Array.isArray(obj.devices)
    ? obj.devices.filter(
        (d): d is PresidentTrustedDeviceRecord =>
          Boolean(d && typeof d === 'object' && typeof d.deviceId === 'string' && d.deviceId.trim())
      )
    : [];
  return { passwordVersion, devices };
}

export function getLockRemainingMinutes(lockedUntil: string | null | undefined, nowMs = Date.now()): number {
  if (!lockedUntil) return 0;
  const untilMs = Date.parse(lockedUntil);
  if (!Number.isFinite(untilMs) || untilMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((untilMs - nowMs) / 60000));
}

export function getActiveTrustedDevices(store: PresidentQuickPinStore): PresidentTrustedDeviceRecord[] {
  return store.devices.filter(
    (d) => !d.revokedAt && d.passwordVersion === store.passwordVersion
  );
}

export function sanitizeDevicesForClient(
  store: PresidentQuickPinStore,
  nowMs = Date.now()
): SanitizedPresidentDevice[] {
  return getActiveTrustedDevices(store)
    .sort((a, b) => Date.parse(b.lastUsedAt || b.enrolledAt) - Date.parse(a.lastUsedAt || a.enrolledAt))
    .map((d) => {
      const rem = getLockRemainingMinutes(d.lockedUntil, nowMs);
      return {
        deviceId: d.deviceId,
        deviceLabel: d.deviceLabel,
        enrolledAt: d.enrolledAt,
        lastUsedAt: d.lastUsedAt,
        isLocked: rem > 0,
        lockRemainingMinutes: rem,
      };
    });
}

export function enrollTrustedPresidentDevice(
  store: PresidentQuickPinStore,
  params: {
    pin: string;
    deviceLabel?: string;
    existingDeviceId?: string;
    nowIso?: string;
  }
): {
  nextStore: PresidentQuickPinStore;
  deviceId: string;
  deviceSecret: string;
  deviceLabel: string;
} {
  const normalizedPin = normalizeQuickPinDigits(params.pin);
  if (!/^\d{4}$/.test(normalizedPin)) {
    throw new Error('कृपया अचूक ४ अंकी पिन प्रविष्ट करा.');
  }

  const nowIso = params.nowIso || new Date().toISOString();
  const deviceLabel = sanitizeDeviceLabel(params.deviceLabel);
  const deviceId = crypto.randomBytes(16).toString('hex');
  const deviceSecret = crypto.randomBytes(32).toString('hex');

  const newRecord: PresidentTrustedDeviceRecord = {
    deviceId,
    secretHash: hashPassword(deviceSecret),
    pinHash: hashPassword(normalizedPin),
    deviceLabel,
    enrolledAt: nowIso,
    lastUsedAt: nowIso,
    failedAttempts: 0,
    lockedUntil: null,
    revokedAt: null,
    passwordVersion: store.passwordVersion,
  };

  // Replace existing device binding if updating on the same device; prune revoked entries; keep bounded count
  const retainedActive = getActiveTrustedDevices(store)
    .filter((d) => !params.existingDeviceId || d.deviceId !== params.existingDeviceId)
    .slice(0, QUICK_PIN_MAX_DEVICES - 1);

  const nextStore: PresidentQuickPinStore = {
    passwordVersion: store.passwordVersion,
    devices: [newRecord, ...retainedActive],
  };

  return {
    nextStore,
    deviceId,
    deviceSecret,
    deviceLabel,
  };
}

export function checkTrustedDeviceStatus(
  store: PresidentQuickPinStore,
  deviceId: string,
  deviceSecret: string,
  nowMs = Date.now()
): {
  eligible: boolean;
  locked: boolean;
  lockRemainingMinutes: number;
  deviceLabel?: string;
  shouldClearLocal: boolean;
} {
  const cleanId = String(deviceId || '').trim();
  const cleanSecret = String(deviceSecret || '').trim();
  if (!cleanId || !cleanSecret) {
    return { eligible: false, locked: false, lockRemainingMinutes: 0, shouldClearLocal: false };
  }

  const device = store.devices.find((d) => d.deviceId === cleanId);
  if (!device || device.revokedAt || device.passwordVersion !== store.passwordVersion) {
    return { eligible: false, locked: false, lockRemainingMinutes: 0, shouldClearLocal: true };
  }

  if (!verifyPassword(cleanSecret, device.secretHash)) {
    return { eligible: false, locked: false, lockRemainingMinutes: 0, shouldClearLocal: true };
  }

  const rem = getLockRemainingMinutes(device.lockedUntil, nowMs);
  return {
    eligible: true,
    locked: rem > 0,
    lockRemainingMinutes: rem,
    deviceLabel: device.deviceLabel,
    shouldClearLocal: false,
  };
}

export type QuickPinVerifyResult =
  | {
      outcome: 'success';
      nextStore: PresidentQuickPinStore;
      deviceLabel: string;
    }
  | {
      outcome: 'invalid_device';
      nextStore: PresidentQuickPinStore;
      shouldClearLocal: boolean;
      message: string;
    }
  | {
      outcome: 'locked';
      nextStore: PresidentQuickPinStore;
      lockRemainingMinutes: number;
      message: string;
    }
  | {
      outcome: 'wrong_pin';
      nextStore: PresidentQuickPinStore;
      remainingAttempts: number;
      message: string;
    };

export function verifyTrustedDeviceQuickPin(
  store: PresidentQuickPinStore,
  params: {
    deviceId: string;
    deviceSecret: string;
    pin: string;
    nowMs?: number;
  }
): QuickPinVerifyResult {
  const nowMs = params.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const cleanId = String(params.deviceId || '').trim();
  const cleanSecret = String(params.deviceSecret || '').trim();
  const normalizedPin = normalizeQuickPinDigits(params.pin);

  const idx = store.devices.findIndex((d) => d.deviceId === cleanId);
  if (idx === -1) {
    return {
      outcome: 'invalid_device',
      nextStore: store,
      shouldClearLocal: true,
      message: 'या मोबाईलची जलद पिन नोंद सक्रिय नाही. कृपया संपूर्ण पासवर्डने लॉगिन करा.',
    };
  }

  const device = store.devices[idx];
  if (device.revokedAt || device.passwordVersion !== store.passwordVersion) {
    return {
      outcome: 'invalid_device',
      nextStore: store,
      shouldClearLocal: true,
      message: 'पासवर्ड बदलल्यामुळे किंवा डिव्हाइस रद्द झाल्यामुळे जलद पिन निष्क्रिय झाला आहे. कृपया संपूर्ण पासवर्डने लॉगिन करा.',
    };
  }

  if (!verifyPassword(cleanSecret, device.secretHash)) {
    return {
      outcome: 'invalid_device',
      nextStore: store,
      shouldClearLocal: true,
      message: 'डिव्हाइस पडताळणी अयशस्वी झाली. कृपया संपूर्ण पासवर्डने लॉगिन करा.',
    };
  }

  const existingLockMins = getLockRemainingMinutes(device.lockedUntil, nowMs);
  if (existingLockMins > 0) {
    return {
      outcome: 'locked',
      nextStore: store,
      lockRemainingMinutes: existingLockMins,
      message: `सलग चुकीच्या प्रयत्नांमुळे जलद पिन ${existingLockMins} मिनिटांसाठी लॉक आहे. कृपया संपूर्ण पासवर्डने लॉगिन करा.`,
    };
  }

  if (!/^\d{4}$/.test(normalizedPin)) {
    return {
      outcome: 'wrong_pin',
      nextStore: store,
      remainingAttempts: Math.max(1, QUICK_PIN_MAX_ATTEMPTS - (device.failedAttempts || 0)),
      message: 'कृपया अचूक ४ अंकी पिन प्रविष्ट करा.',
    };
  }

  const updatedDevices = [...store.devices];

  if (!verifyPassword(normalizedPin, device.pinHash)) {
    const nextFailed = (device.failedAttempts || 0) + 1;
    if (nextFailed >= QUICK_PIN_MAX_ATTEMPTS) {
      const lockUntilIso = new Date(nowMs + QUICK_PIN_LOCKOUT_MS).toISOString();
      updatedDevices[idx] = {
        ...device,
        failedAttempts: 0,
        lockedUntil: lockUntilIso,
      };
      return {
        outcome: 'locked',
        nextStore: { ...store, devices: updatedDevices },
        lockRemainingMinutes: Math.ceil(QUICK_PIN_LOCKOUT_MS / 60000),
        message: 'सलग ५ वेळा चुकीचा पिन टाकल्यामुळे जलद पिन १५ मिनिटांसाठी लॉक झाला आहे. कृपया संपूर्ण पासवर्डने लॉगिन करा.',
      };
    }

    const remainingAttempts = QUICK_PIN_MAX_ATTEMPTS - nextFailed;
    updatedDevices[idx] = {
      ...device,
      failedAttempts: nextFailed,
      lockedUntil: null,
    };
    return {
      outcome: 'wrong_pin',
      nextStore: { ...store, devices: updatedDevices },
      remainingAttempts,
      message: `चुकीचा ४ अंकी पिन! (उर्वरित प्रयत्न: ${remainingAttempts})`,
    };
  }

  // Success: reset failure counters and update lastUsedAt
  updatedDevices[idx] = {
    ...device,
    failedAttempts: 0,
    lockedUntil: null,
    lastUsedAt: nowIso,
  };

  return {
    outcome: 'success',
    nextStore: { ...store, devices: updatedDevices },
    deviceLabel: device.deviceLabel,
  };
}

export function revokeTrustedDevices(
  store: PresidentQuickPinStore,
  options: { deviceId?: string; revokeAll?: boolean; nowIso?: string }
): { nextStore: PresidentQuickPinStore; revokedCount: number } {
  const nowIso = options.nowIso || new Date().toISOString();
  let revokedCount = 0;

  const updatedDevices = store.devices.map((d) => {
    if (d.revokedAt || d.passwordVersion !== store.passwordVersion) {
      return d;
    }
    if (options.revokeAll || (options.deviceId && d.deviceId === options.deviceId)) {
      revokedCount += 1;
      return { ...d, revokedAt: nowIso };
    }
    return d;
  });

  return {
    nextStore: { ...store, devices: updatedDevices },
    revokedCount,
  };
}

export function invalidateAllDevicesOnPasswordChange(
  store: PresidentQuickPinStore,
  nowIso = new Date().toISOString()
): PresidentQuickPinStore {
  return {
    passwordVersion: store.passwordVersion + 1,
    devices: store.devices.map((d) => (d.revokedAt ? d : { ...d, revokedAt: nowIso })),
  };
}
