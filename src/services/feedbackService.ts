import { sqlApiRequest } from '../api/sqlBridge';
import {
  FEEDBACK_STORAGE_KEY,
  WebsiteFeedbackRecord,
  FeedbackAggregateSummary,
  PollPopupConfig,
  createDefaultPollPopupConfig,
  sanitizePollPopupConfig,
  computeFeedbackSummary,
  validateAndNormalizeFeedbackInput,
} from '../utils/feedbackAnalytics';

const LOCAL_FEEDBACK_CACHE_KEY = 'mahasangh_website_feedback_records_v1';
const LOCAL_POLL_CONFIG_CACHE_KEY = 'mahasangh_website_poll_config_v1';

/**
 * Optional external webhook / Google Apps Script endpoint.
 * Set this URL if you also want to mirror submissions to Google Sheets / Google Forms.
 */
export const EXTERNAL_FEEDBACK_WEBHOOK_URL = '';

export function hasUserCompletedOrDismissedFeedback(pollVersion = 1): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return false;
    const storedVer = Number(parsed.pollVersion || 1);
    return storedVer >= pollVersion;
  } catch {
    return false;
  }
}

export function markFeedbackPopupHandled(
  reason: 'submitted' | 'dismissed',
  pollVersion = 1
): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        FEEDBACK_STORAGE_KEY,
        JSON.stringify({ status: reason, pollVersion, at: new Date().toISOString() })
      );
    }
  } catch {
    // Ignore storage restrictions in private browsing
  }
}

function readLocalPollConfig(): PollPopupConfig {
  try {
    if (typeof localStorage === 'undefined') return createDefaultPollPopupConfig();
    const raw = localStorage.getItem(LOCAL_POLL_CONFIG_CACHE_KEY);
    if (!raw) return createDefaultPollPopupConfig();
    return sanitizePollPopupConfig(JSON.parse(raw));
  } catch {
    return createDefaultPollPopupConfig();
  }
}

function writeLocalPollConfig(config: PollPopupConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_POLL_CONFIG_CACHE_KEY, JSON.stringify(config));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchPublicPollConfig(): Promise<PollPopupConfig> {
  try {
    const res = await fetch('/api/db/poll-config', {
      method: 'GET',
      cache: 'no-store',
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.config && typeof json.config === 'object') {
        const clean = sanitizePollPopupConfig(json.config);
        writeLocalPollConfig(clean);
        return clean;
      }
    }
  } catch {
    // Fall back cleanly to local cached / default config
  }
  return readLocalPollConfig();
}

export async function savePollConfigAsSuperAdmin(params: {
  config: PollPopupConfig;
  launchAsNewPoll?: boolean;
}): Promise<PollPopupConfig> {
  const cleanLocal = sanitizePollPopupConfig({
    ...params.config,
    pollVersion: params.launchAsNewPoll
      ? Math.max(1, params.config.pollVersion + 1)
      : params.config.pollVersion,
    updatedAt: new Date().toISOString(),
  });

  const res = await sqlApiRequest<{ status?: string; config?: PollPopupConfig }>(
    '/api/admin/poll-config',
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        config: params.config,
        launchAsNewPoll: Boolean(params.launchAsNewPoll),
      }),
    }
  );

  const saved = res?.config ? sanitizePollPopupConfig(res.config) : cleanLocal;
  writeLocalPollConfig(saved);
  return saved;
}

function readLocalFeedbackRecords(): WebsiteFeedbackRecord[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(LOCAL_FEEDBACK_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalFeedbackRecords(records: WebsiteFeedbackRecord[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_FEEDBACK_CACHE_KEY, JSON.stringify(records.slice(0, 300)));
    }
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Clean submission handler that persists feedback/poll responses to the website API
 * (/api/db/feedback -> MySQL), mirrors locally for offline/preview resilience, and
 * optionally forwards to an external webhook if configured.
 */
export async function submitWebsiteFeedbackToEndpoint(payload: {
  designRating: number;
  navigationRating: number;
  speedRating: number;
  mobileRating: number;
  overallRating: number;
  suggestion: string;
  pagePath?: string;
  deviceType?: 'mobile' | 'desktop' | 'unknown';
  pollVersion?: number;
  pollTitle?: string;
}): Promise<WebsiteFeedbackRecord> {
  const validated = validateAndNormalizeFeedbackInput(payload);
  if (!validated.valid || !validated.record) {
    throw new Error(validated.error || 'कृपया किमान एका मुद्द्यासाठी रेटिंग द्या.');
  }

  const record = validated.record;

  let savedOnServer = false;
  const res = await fetch('/api/db/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(record),
  }).catch(() => null);

  if (res) {
    if (res.ok) {
      savedOnServer = true;
    } else if (res.status === 403 || res.status === 400) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson?.message || 'सध्या हा पोल बंद आहे.');
    }
  }

  if (!savedOnServer) {
    const existing = readLocalFeedbackRecords();
    writeLocalFeedbackRecords([record, ...existing.filter((x) => x.id !== record.id)]);
  }

  if (EXTERNAL_FEEDBACK_WEBHOOK_URL) {
    fetch(EXTERNAL_FEEDBACK_WEBHOOK_URL, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(record),
    }).catch(() => {});
  }

  return record;
}

export async function fetchWebsiteFeedbackForAdmin(): Promise<{
  items: WebsiteFeedbackRecord[];
  pollConfig: PollPopupConfig;
  summary: FeedbackAggregateSummary;
}> {
  try {
    const res = await sqlApiRequest<{
      items: WebsiteFeedbackRecord[];
      pollConfig?: PollPopupConfig;
      summary?: FeedbackAggregateSummary;
    }>('/api/db/feedback');

    if (Array.isArray(res?.items)) {
      const pollConfig = res.pollConfig
        ? sanitizePollPopupConfig(res.pollConfig)
        : readLocalPollConfig();
      writeLocalPollConfig(pollConfig);

      const localItems = readLocalFeedbackRecords();
      const seenIds = new Set(res.items.map((item) => item.id));
      const merged = [
        ...res.items,
        ...localItems.filter((item) => !seenIds.has(item.id)),
      ].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

      return {
        items: merged,
        pollConfig,
        summary: computeFeedbackSummary(merged, pollConfig.criteria),
      };
    }
  } catch {
    // Fallback to local records if server is unreachable
  }

  const pollConfig = readLocalPollConfig();
  const localItems = readLocalFeedbackRecords();
  return {
    items: localItems,
    pollConfig,
    summary: computeFeedbackSummary(localItems, pollConfig.criteria),
  };
}

export async function deleteWebsiteFeedbackForAdmin(id: string): Promise<void> {
  try {
    await sqlApiRequest(`/api/db/feedback/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  } catch {
    // Also purge local cache
  }

  const localItems = readLocalFeedbackRecords();
  writeLocalFeedbackRecords(localItems.filter((item) => item.id !== id));
}
