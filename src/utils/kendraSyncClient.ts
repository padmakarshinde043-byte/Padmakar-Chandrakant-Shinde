import {
  KendraSetupProfile,
  sanitizeSchoolsList,
  StoredMonthDiary,
} from './kendraDiary';
import { getKendraDiaryStorageKey } from './memberAuth';
import { getStoredMemberSession } from './memberAuthClient';

function buildSyncHeaders(isMutation = false): Record<string, string> {
  const headers: Record<string, string> = {};
  const { token } = getStoredMemberSession();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (isMutation) {
    headers['Content-Type'] = 'application/json';
    headers['X-Requested-With'] = 'XMLHttpRequest';
  }
  return headers;
}

function parseTimestampMs(iso?: string): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function normalizeSetupProfile(raw: any): KendraSetupProfile | null {
  if (!raw || typeof raw !== 'object' || !String(raw.kendraName || '').trim()) {
    return null;
  }
  return {
    kendraPramukhName: String(raw.kendraPramukhName || '').trim(),
    mobile: String(raw.mobile || '').trim(),
    kendraName: String(raw.kendraName || '').trim(),
    taluka: String(raw.taluka || '').trim(),
    district: String(raw.district || '').trim(),
    panchayatSamiti: String(raw.panchayatSamiti || '').trim(),
    zillaParishad: String(raw.zillaParishad || '').trim(),
    schools: sanitizeSchoolsList(raw.schools || []),
    updatedAt: String(raw.updatedAt || ''),
  };
}

export function normalizeStoredMonthDiary(raw: any): StoredMonthDiary | null {
  if (
    !raw ||
    typeof raw !== 'object' ||
    typeof raw.year !== 'number' ||
    typeof raw.monthIndex !== 'number' ||
    !Array.isArray(raw.records)
  ) {
    return null;
  }
  return {
    year: raw.year,
    monthIndex: raw.monthIndex,
    monthName: String(raw.monthName || ''),
    updatedAt: String(raw.updatedAt || ''),
    records: raw.records,
  };
}

export function mergeSetupByUpdatedAt(
  serverSetup: KendraSetupProfile | null,
  localSetup: KendraSetupProfile | null
): {
  winner: KendraSetupProfile | null;
  shouldPushLocal: boolean;
  shouldCacheServer: boolean;
} {
  if (serverSetup && !localSetup) {
    return { winner: serverSetup, shouldPushLocal: false, shouldCacheServer: true };
  }
  if (!serverSetup && localSetup) {
    return { winner: localSetup, shouldPushLocal: true, shouldCacheServer: false };
  }
  if (!serverSetup && !localSetup) {
    return { winner: null, shouldPushLocal: false, shouldCacheServer: false };
  }
  const serverTs = parseTimestampMs(serverSetup?.updatedAt);
  const localTs = parseTimestampMs(localSetup?.updatedAt);
  if (localTs > serverTs) {
    return { winner: localSetup, shouldPushLocal: true, shouldCacheServer: false };
  }
  return { winner: serverSetup, shouldPushLocal: false, shouldCacheServer: true };
}

export function mergeDiaryByUpdatedAt(
  serverDiary: StoredMonthDiary | null,
  localDiary: StoredMonthDiary | null
): {
  winner: StoredMonthDiary | null;
  shouldPushLocal: boolean;
  shouldCacheServer: boolean;
} {
  if (serverDiary && !localDiary) {
    return { winner: serverDiary, shouldPushLocal: false, shouldCacheServer: true };
  }
  if (!serverDiary && localDiary) {
    return { winner: localDiary, shouldPushLocal: true, shouldCacheServer: false };
  }
  if (!serverDiary && !localDiary) {
    return { winner: null, shouldPushLocal: false, shouldCacheServer: false };
  }
  const serverTs = parseTimestampMs(serverDiary?.updatedAt);
  const localTs = parseTimestampMs(localDiary?.updatedAt);
  if (localTs > serverTs) {
    return { winner: localDiary, shouldPushLocal: true, shouldCacheServer: false };
  }
  return { winner: serverDiary, shouldPushLocal: false, shouldCacheServer: true };
}

export function readAllLocalDiariesForPhone(phone: string): StoredMonthDiary[] {
  if (typeof window === 'undefined' || !phone) return [];
  const out: StoredMonthDiary[] = [];
  const prefix = `mahasangh_kendra_diary_v1_${phone}_`;
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = normalizeStoredMonthDiary(JSON.parse(raw));
      if (parsed) out.push(parsed);
    }
  } catch {
    // Ignore malformed localStorage items
  }
  return out;
}

export function cacheLocalDiaryForPhone(phone: string, diary: StoredMonthDiary): void {
  if (typeof window === 'undefined' || !phone) return;
  try {
    const key = getKendraDiaryStorageKey(phone, diary.year, diary.monthIndex);
    window.localStorage.setItem(key, JSON.stringify(diary));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchCloudKendraState(): Promise<{
  ok: boolean;
  setup: KendraSetupProfile | null;
  diaries: StoredMonthDiary[];
}> {
  try {
    const res = await fetch('/api/kendra/state', {
      method: 'GET',
      headers: buildSyncHeaders(false),
      credentials: 'include',
    });
    if (!res.ok) {
      return { ok: false, setup: null, diaries: [] };
    }
    const data = await res.json();
    const setup = normalizeSetupProfile(data?.setup);
    const diaries = Array.isArray(data?.diaries)
      ? data.diaries.map(normalizeStoredMonthDiary).filter(Boolean) as StoredMonthDiary[]
      : [];
    return { ok: true, setup, diaries };
  } catch {
    return { ok: false, setup: null, diaries: [] };
  }
}

export async function saveCloudKendraSetup(setup: KendraSetupProfile): Promise<{
  ok: boolean;
  setup?: KendraSetupProfile;
  message?: string;
}> {
  try {
    const res = await fetch('/api/kendra/setup', {
      method: 'PUT',
      headers: buildSyncHeaders(true),
      credentials: 'include',
      body: JSON.stringify({ setup }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        message: data?.message || 'सर्व्हरवर माहिती जतन करताना त्रुटी आली.',
      };
    }
    return {
      ok: true,
      setup: normalizeSetupProfile(data?.setup) || setup,
    };
  } catch {
    return {
      ok: false,
      message: 'इंटरनेट कनेक्शन नसल्यामुळे माहिती फक्त या डिव्हाइसवर सेव्ह केली आहे.',
    };
  }
}

export async function fetchCloudKendraDiary(
  year: number,
  monthIndex: number
): Promise<{ ok: boolean; diary: StoredMonthDiary | null }> {
  try {
    const res = await fetch(`/api/kendra/diary/${year}/${monthIndex}`, {
      method: 'GET',
      headers: buildSyncHeaders(false),
      credentials: 'include',
    });
    if (!res.ok) return { ok: false, diary: null };
    const data = await res.json();
    return {
      ok: true,
      diary: normalizeStoredMonthDiary(data?.diary),
    };
  } catch {
    return { ok: false, diary: null };
  }
}

export async function saveCloudKendraDiary(diary: StoredMonthDiary): Promise<{
  ok: boolean;
  diary?: StoredMonthDiary;
  message?: string;
}> {
  try {
    const res = await fetch(`/api/kendra/diary/${diary.year}/${diary.monthIndex}`, {
      method: 'PUT',
      headers: buildSyncHeaders(true),
      credentials: 'include',
      body: JSON.stringify({ diary }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        message: data?.message || 'दैनंदिनी सर्व्हरवर जतन करताना त्रुटी आली.',
      };
    }
    return {
      ok: true,
      diary: normalizeStoredMonthDiary(data?.diary) || diary,
    };
  } catch {
    return {
      ok: false,
      message: 'इंटरनेट कनेक्शन नसल्यामुळे बदल फक्त या डिव्हाइसवर सेव्ह झाले आहेत.',
    };
  }
}
