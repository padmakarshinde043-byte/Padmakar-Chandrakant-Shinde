import crypto from 'crypto';
import { RowDataPacket } from 'mysql2/promise';
import { getMysqlPool, withMysqlSchemaRetry } from './mysqlPool';

export interface StoredMediaAsset {
  id: string;
  folder: string;
  mimeType: string;
  ext: string;
  sizeBytes: number;
  sha256: string;
  dataBlob: Buffer;
  createdAt: string;
}

export interface SavedMediaAssetResult {
  id: string;
  url: string;
  mimeType: string;
  ext: string;
  sizeBytes: number;
  sha256: string;
  deduplicated: boolean;
}

export interface MediaStorageStats {
  totalFiles: number;
  totalBytes: number;
  byFolder: Array<{ folder: string; count: number; totalBytes: number }>;
}

export interface CloudinaryTableAuditItem {
  table: string;
  label: string;
  remainingRows: number;
  sampleUrls: string[];
}

export interface CloudinaryAuditReport {
  totalRemainingRows: number;
  tables: CloudinaryTableAuditItem[];
  mediaStats: MediaStorageStats;
  checkedAt: string;
}

export interface CloudinaryMigrationFailure {
  table: string;
  rowId: string;
  column: string;
  url: string;
  error: string;
}

export interface CloudinaryMigrationBatchResult {
  processedRows: number;
  migratedRows: number;
  migratedUrls: number;
  deduplicatedUrls: number;
  failedUrls: number;
  bytesStored: number;
  failures: CloudinaryMigrationFailure[];
  remainingTotal: number;
}

const SAFE_MEDIA_ID_REGEX = /^[a-zA-Z0-9_-]{8,96}$/;
const ALLOWED_MEDIA_FOLDERS = new Set([
  'banners',
  'news',
  'gr',
  'whatsapp',
  'applications',
  'officials',
  'leaders',
  'contacts',
  'requests',
  'settings',
  'general',
]);

// Lightweight in-memory hot cache (max 60 small files <= 512KB each => <= 30MB RAM max)
// Makes repeated homepage banner/leader/logo loads instant (0 MySQL queries!)
const HOT_MEDIA_CACHE_MAX_ITEMS = 60;
const HOT_MEDIA_CACHE_MAX_BYTES = 512 * 1024;
const hotMediaCache = new Map<string, StoredMediaAsset>();

function putHotMediaCache(asset: StoredMediaAsset): void {
  if (asset.sizeBytes > HOT_MEDIA_CACHE_MAX_BYTES) return;
  if (hotMediaCache.has(asset.id)) {
    hotMediaCache.delete(asset.id);
  }
  hotMediaCache.set(asset.id, asset);
  if (hotMediaCache.size > HOT_MEDIA_CACHE_MAX_ITEMS) {
    const oldestKey = hotMediaCache.keys().next().value;
    if (oldestKey) hotMediaCache.delete(oldestKey);
  }
}

export function isValidMediaAssetId(rawId: unknown): rawId is string {
  return typeof rawId === 'string' && SAFE_MEDIA_ID_REGEX.test(rawId.trim());
}

export function sanitizeMediaFolder(rawFolder: unknown): string {
  const clean = String(rawFolder || 'general').trim().toLowerCase();
  return ALLOWED_MEDIA_FOLDERS.has(clean) ? clean : 'general';
}

export function buildMediaAssetPublicUrl(id: string): string {
  return `/api/media/file/${encodeURIComponent(id)}`;
}

/**
 * Strictly validates that a remote URL points ONLY to Cloudinary CDN (`res.cloudinary.com`)
 * over HTTPS (upgrading HTTP to HTTPS) with no credentials or private-network targets.
 */
export function normalizeStrictCloudinaryUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  const candidate = trimmed.startsWith('//')
    ? `https:${trimmed}`
    : trimmed.startsWith('http://')
      ? `https://${trimmed.slice(7)}`
      : trimmed;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.hostname.toLowerCase() !== 'res.cloudinary.com') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '443') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Detects file signature (magic bytes) for safe media formats only.
 * Explicitly rejects HTML, SVG, scripts, and unknown executables.
 */
export function detectSafeBinaryMedia(
  buf: Buffer
): { ext: string; mime: string; maxBytes: number } | null {
  if (!buf || buf.length < 12) return null;

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp', maxBytes: 8 * 1024 * 1024 };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg', maxBytes: 8 * 1024 * 1024 };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png', maxBytes: 8 * 1024 * 1024 };
  }

  // GIF: GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { ext: 'gif', mime: 'image/gif', maxBytes: 8 * 1024 * 1024 };
  }

  // MP4: ....ftyp
  if (
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70
  ) {
    return { ext: 'mp4', mime: 'video/mp4', maxBytes: 12 * 1024 * 1024 };
  }

  // WebM: 1A 45 DF A3
  if (
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    return { ext: 'webm', mime: 'video/webm', maxBytes: 12 * 1024 * 1024 };
  }

  // PDF: %PDF-
  if (
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return { ext: 'pdf', mime: 'application/pdf', maxBytes: 10 * 1024 * 1024 };
  }

  return null;
}

export async function mysqlSaveMediaAsset(params: {
  folder: string;
  mimeType: string;
  ext: string;
  buffer: Buffer;
  sourceUrl?: string;
}): Promise<SavedMediaAssetResult> {
  const folder = sanitizeMediaFolder(params.folder);
  const mimeType = String(params.mimeType || 'application/octet-stream').slice(0, 96);
  const ext = String(params.ext || 'bin').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 16) || 'bin';
  const buffer = params.buffer;
  const sizeBytes = buffer.length;
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const sourceUrl = params.sourceUrl ? String(params.sourceUrl).slice(0, 2000) : null;

  return withMysqlSchemaRetry(async () => {
    const pool = getMysqlPool();

    // Automatic deduplication via SHA-256 + MIME type
    const [existingRows] = await pool.query<RowDataPacket[]>(
      'SELECT id, size_bytes FROM `media_assets` WHERE sha256 = ? AND mime_type = ? LIMIT 1',
      [sha256, mimeType]
    );

    if (existingRows.length > 0) {
      const existingId = String(existingRows[0].id);
      return {
        id: existingId,
        url: buildMediaAssetPublicUrl(existingId),
        mimeType,
        ext,
        sizeBytes: Number(existingRows[0].size_bytes || sizeBytes),
        sha256,
        deduplicated: true,
      };
    }

    const id = `med_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
    const createdAt = new Date().toISOString();

    await pool.query(
      `INSERT INTO \`media_assets\`
        (id, folder, mime_type, ext, size_bytes, sha256, source_url, data_blob, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, folder, mimeType, ext, sizeBytes, sha256, sourceUrl, buffer, createdAt]
    );

    putHotMediaCache({
      id,
      folder,
      mimeType,
      ext,
      sizeBytes,
      sha256,
      dataBlob: buffer,
      createdAt,
    });

    return {
      id,
      url: buildMediaAssetPublicUrl(id),
      mimeType,
      ext,
      sizeBytes,
      sha256,
      deduplicated: false,
    };
  });
}

export async function mysqlGetMediaAssetById(id: string): Promise<StoredMediaAsset | null> {
  const cleanId = String(id || '').trim();
  if (!isValidMediaAssetId(cleanId)) return null;

  const cached = hotMediaCache.get(cleanId);
  if (cached) {
    // Refresh LRU order
    hotMediaCache.delete(cleanId);
    hotMediaCache.set(cleanId, cached);
    return cached;
  }

  return withMysqlSchemaRetry(async () => {
    const pool = getMysqlPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT id, folder, mime_type, ext, size_bytes, sha256, data_blob, created_at
       FROM \`media_assets\`
       WHERE id = ?
       LIMIT 1`,
      [cleanId]
    );
    if (!rows.length) return null;
    const row = rows[0];
    const dataBlob = Buffer.isBuffer(row.data_blob)
      ? row.data_blob
      : Buffer.from(row.data_blob || '');
    const asset: StoredMediaAsset = {
      id: String(row.id),
      folder: String(row.folder || 'general'),
      mimeType: String(row.mime_type || 'application/octet-stream'),
      ext: String(row.ext || 'bin'),
      sizeBytes: Number(row.size_bytes || dataBlob.length),
      sha256: String(row.sha256 || ''),
      dataBlob,
      createdAt: String(row.created_at || ''),
    };
    putHotMediaCache(asset);
    return asset;
  });
}

export async function mysqlGetMediaStorageStats(): Promise<MediaStorageStats> {
  return withMysqlSchemaRetry(async () => {
    const pool = getMysqlPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT folder, COUNT(*) AS cnt, COALESCE(SUM(size_bytes), 0) AS total_bytes
       FROM \`media_assets\`
       GROUP BY folder
       ORDER BY total_bytes DESC`
    );
    let totalFiles = 0;
    let totalBytes = 0;
    const byFolder = rows.map((r) => {
      const count = Number(r.cnt || 0);
      const bytes = Number(r.total_bytes || 0);
      totalFiles += count;
      totalBytes += bytes;
      return {
        folder: String(r.folder || 'general'),
        count,
        totalBytes: bytes,
      };
    });
    return { totalFiles, totalBytes, byFolder };
  });
}

// =========================================================================
// Cloudinary → Hostkarle MySQL Audit & Safe Batch Migration Engine
// =========================================================================

interface TableMigrationSpec {
  table: string;
  label: string;
  pkColumn: string;
  columns: string[];
  folder: string;
  jsonColumns?: string[];
  optimizeImageMaxWidth?: number;
}

const CLOUDINARY_TABLE_SPECS: TableMigrationSpec[] = [
  {
    table: 'latest_banners',
    label: 'ताज्या घडामोडी बॅनर्स व व्हिडिओ (latest_banners)',
    pkColumn: 'id',
    columns: ['image_url', 'video_url'],
    folder: 'banners',
    optimizeImageMaxWidth: 1400,
  },
  {
    table: 'leaders',
    label: 'राज्य पदाधिकारी फोटो (leaders)',
    pkColumn: 'id',
    columns: ['photo'],
    folder: 'leaders',
    optimizeImageMaxWidth: 480,
  },
  {
    table: 'news',
    label: 'बातम्या व परिपत्रके फोटो (news)',
    pkColumn: 'id',
    columns: ['image_url'],
    folder: 'news',
    optimizeImageMaxWidth: 1200,
  },
  {
    table: 'gov_orders',
    label: 'शासन निर्णय / GR फाईल्स (gov_orders)',
    pkColumn: 'id',
    columns: ['file_url'],
    folder: 'gr',
    optimizeImageMaxWidth: 1400,
  },
  {
    table: 'officials',
    label: 'जिल्हा व तालुका पदाधिकारी फोटो (officials)',
    pkColumn: 'id',
    columns: ['photo'],
    folder: 'officials',
    optimizeImageMaxWidth: 480,
  },
  {
    table: 'applications',
    label: 'सदस्यत्व अर्ज व सभासद फोटो (applications)',
    pkColumn: 'id',
    columns: ['photo', 'extra_json'],
    jsonColumns: ['extra_json'],
    folder: 'applications',
    optimizeImageMaxWidth: 420,
  },
  {
    table: 'contacts',
    label: 'संपर्क व तक्रार फोटो (contacts)',
    pkColumn: 'id',
    columns: ['photo'],
    folder: 'contacts',
    optimizeImageMaxWidth: 900,
  },
  {
    table: 'member_change_requests',
    label: 'सदस्य माहिती बदल विनंत्या (member_change_requests)',
    pkColumn: 'id',
    columns: ['current_snapshot_json', 'proposed_changes_json'],
    jsonColumns: ['current_snapshot_json', 'proposed_changes_json'],
    folder: 'requests',
    optimizeImageMaxWidth: 420,
  },
  {
    table: 'system_settings',
    label: 'सिस्टम सेटिंग्ज व टेम्पलेट्स (system_settings)',
    pkColumn: 'setting_key',
    columns: ['setting_json'],
    jsonColumns: ['setting_json'],
    folder: 'settings',
    optimizeImageMaxWidth: 1400,
  },
];

const CLOUDINARY_URL_EXTRACT_REGEX = /https?:\/\/res\.cloudinary\.com\/[^\s"'<>\\]+/gi;

function extractCloudinaryUrlsFromText(text: string): string[] {
  if (!text || !text.includes('res.cloudinary.com')) return [];
  const matches = text.match(CLOUDINARY_URL_EXTRACT_REGEX) || [];
  return Array.from(new Set(matches));
}

/**
 * Optionally builds a lightweight Cloudinary delivery URL when downloading oversized
 * legacy images so our Hostkarle MySQL stays fast & compact (e.g. ~20–80KB per image).
 * Falls back automatically to the exact original URL if transformed fetch fails.
 */
function buildOptimizedDownloadCandidateUrl(rawUrl: string, maxWidth?: number): string | null {
  if (!maxWidth) return null;
  if (!rawUrl.includes('/image/upload/')) return null;
  // Don't double-inject transformations if already transformed
  const parts = rawUrl.split('/image/upload/');
  if (parts.length !== 2) return null;
  const suffix = parts[1];
  if (suffix.startsWith('f_') || suffix.startsWith('q_') || suffix.startsWith('w_') || suffix.startsWith('c_')) {
    return null;
  }
  return `${parts[0]}/image/upload/f_auto,q_auto:good,w_${maxWidth},c_limit/${suffix}`;
}

async function fetchCloudinaryAssetBuffer(
  strictUrl: string,
  optimizeMaxWidth?: number
): Promise<{ buffer: Buffer; mime: string; ext: string }> {
  const candidates: string[] = [];
  const optimizedUrl = buildOptimizedDownloadCandidateUrl(strictUrl, optimizeMaxWidth);
  if (optimizedUrl) candidates.push(optimizedUrl);
  candidates.push(strictUrl);

  let lastError = 'Cloudinary वरून फाईल डाऊनलोड होऊ शकली नाही.';

  for (const candidate of candidates) {
    try {
      const res = await fetch(candidate, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(18000),
      });

      if (!res.ok) {
        lastError = `HTTP ${res.status} (${res.statusText || 'Error'})`;
        continue;
      }

      // Verify final URL after any redirects still points strictly to res.cloudinary.com
      if (res.url) {
        const finalParsed = new URL(res.url);
        if (finalParsed.hostname.toLowerCase() !== 'res.cloudinary.com') {
          lastError = 'अवैध रिडायरेक्ट होस्ट आढळला.';
          continue;
        }
      }

      const arrayBuf = await res.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      if (!buffer.length) {
        lastError = 'रिकामी फाईल प्राप्त झाली.';
        continue;
      }

      const detected = detectSafeBinaryMedia(buffer);
      if (!detected) {
        lastError = 'असमर्थित किंवा अवैध मीडिया फॉरमॅट.';
        continue;
      }

      if (buffer.length > detected.maxBytes) {
        lastError = `फाईलचा आकार ${(buffer.length / (1024 * 1024)).toFixed(2)} MB मर्यादेपेक्षा जास्त आहे.`;
        continue;
      }

      return { buffer, mime: detected.mime, ext: detected.ext };
    } catch (err: any) {
      lastError = err?.message || 'नेटवर्क त्रुटी';
    }
  }

  throw new Error(lastError);
}

export async function mysqlAuditCloudinaryReferences(): Promise<CloudinaryAuditReport> {
  return withMysqlSchemaRetry(async () => {
    const pool = getMysqlPool();
    const tables: CloudinaryTableAuditItem[] = [];
    let totalRemainingRows = 0;

    for (const spec of CLOUDINARY_TABLE_SPECS) {
      const whereClause = spec.columns.map((c) => `\`${c}\` LIKE ?`).join(' OR ');
      const params = spec.columns.map(() => '%res.cloudinary.com%');

      try {
        const [countRows] = await pool.query<RowDataPacket[]>(
          `SELECT COUNT(*) AS cnt FROM \`${spec.table}\` WHERE ${whereClause}`,
          params
        );
        const remainingRows = Number(countRows[0]?.cnt || 0);
        totalRemainingRows += remainingRows;

        const sampleUrls: string[] = [];
        if (remainingRows > 0) {
          const selectCols = spec.columns.map((c) => `\`${c}\``).join(', ');
          const [sampleRows] = await pool.query<RowDataPacket[]>(
            `SELECT ${selectCols} FROM \`${spec.table}\` WHERE ${whereClause} LIMIT 3`,
            params
          );
          for (const sr of sampleRows) {
            for (const c of spec.columns) {
              const found = extractCloudinaryUrlsFromText(String(sr[c] || ''));
              for (const u of found) {
                if (sampleUrls.length < 3 && !sampleUrls.includes(u)) {
                  sampleUrls.push(u);
                }
              }
            }
          }
        }

        tables.push({
          table: spec.table,
          label: spec.label,
          remainingRows,
          sampleUrls,
        });
      } catch {
        tables.push({
          table: spec.table,
          label: spec.label,
          remainingRows: 0,
          sampleUrls: [],
        });
      }
    }

    const mediaStats = await mysqlGetMediaStorageStats();

    return {
      totalRemainingRows,
      tables,
      mediaStats,
      checkedAt: new Date().toISOString(),
    };
  });
}

export async function mysqlMigrateCloudinaryBatch(options?: {
  batchSize?: number;
  targetTable?: string;
  skipRowKeys?: string[];
}): Promise<CloudinaryMigrationBatchResult> {
  const batchSize = Math.min(25, Math.max(1, Number(options?.batchSize || 10)));
  const targetTable = String(options?.targetTable || '').trim().toLowerCase();
  const skipSet = new Set(
    Array.isArray(options?.skipRowKeys)
      ? options!.skipRowKeys.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 500)
      : []
  );

  const activeSpecs = targetTable
    ? CLOUDINARY_TABLE_SPECS.filter((s) => s.table.toLowerCase() === targetTable)
    : CLOUDINARY_TABLE_SPECS;

  return withMysqlSchemaRetry(async () => {
    const pool = getMysqlPool();

    let processedRows = 0;
    let migratedRows = 0;
    let migratedUrls = 0;
    let deduplicatedUrls = 0;
    let failedUrls = 0;
    let bytesStored = 0;
    const failures: CloudinaryMigrationFailure[] = [];

    // Per-batch URL cache so repeated URLs across rows in the same batch download only once
    const urlReplacementCache = new Map<string, string>();

    const migrateSingleUrl = async (
      rawUrl: string,
      spec: TableMigrationSpec
    ): Promise<{ localUrl: string; deduplicated: boolean; bytes: number }> => {
      const cached = urlReplacementCache.get(rawUrl);
      if (cached) {
        return { localUrl: cached, deduplicated: true, bytes: 0 };
      }

      const strictUrl = normalizeStrictCloudinaryUrl(rawUrl);
      if (!strictUrl) {
        throw new Error('अवैध Cloudinary URL.');
      }

      const fetched = await fetchCloudinaryAssetBuffer(strictUrl, spec.optimizeImageMaxWidth);
      const saved = await mysqlSaveMediaAsset({
        folder: spec.folder,
        mimeType: fetched.mime,
        ext: fetched.ext,
        buffer: fetched.buffer,
        sourceUrl: strictUrl,
      });

      urlReplacementCache.set(rawUrl, saved.url);
      return {
        localUrl: saved.url,
        deduplicated: saved.deduplicated,
        bytes: saved.deduplicated ? 0 : saved.sizeBytes,
      };
    };

    for (const spec of activeSpecs) {
      if (processedRows >= batchSize) break;
      const needed = batchSize - processedRows;
      const fetchLimit = Math.min(200, needed + skipSet.size);

      const whereClause = spec.columns.map((c) => `\`${c}\` LIKE ?`).join(' OR ');
      const whereParams = spec.columns.map(() => '%res.cloudinary.com%');
      const selectCols = [spec.pkColumn, ...spec.columns].map((c) => `\`${c}\``).join(', ');

      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT ${selectCols} FROM \`${spec.table}\` WHERE ${whereClause} LIMIT ?`,
        [...whereParams, fetchLimit]
      );

      for (const row of rows) {
        if (processedRows >= batchSize) break;
        const rowId = String(row[spec.pkColumn] || '');
        if (skipSet.has(`${spec.table}::${rowId}`)) {
          continue;
        }
        processedRows += 1;
        const updates: Record<string, string> = {};
        let rowChanged = false;

        for (const col of spec.columns) {
          const originalVal = row[col] !== null && row[col] !== undefined ? String(row[col]) : '';
          if (!originalVal.includes('res.cloudinary.com')) continue;

          const isJsonCol = Boolean(spec.jsonColumns?.includes(col));

          if (!isJsonCol) {
            // Direct URL column (e.g. photo, image_url, video_url, file_url)
            const urls = extractCloudinaryUrlsFromText(originalVal);
            let nextVal = originalVal;
            for (const u of urls) {
              try {
                const res = await migrateSingleUrl(u, spec);
                nextVal = nextVal.split(u).join(res.localUrl);
                migratedUrls += 1;
                if (res.deduplicated) deduplicatedUrls += 1;
                bytesStored += res.bytes;
              } catch (err: any) {
                failedUrls += 1;
                failures.push({
                  table: spec.table,
                  rowId,
                  column: col,
                  url: u,
                  error: err?.message || 'स्थलांतर अयशस्वी',
                });
              }
            }
            if (nextVal !== originalVal) {
              updates[col] = nextVal;
              rowChanged = true;
            }
          } else {
            // JSON column: extract every Cloudinary URL, migrate it, and replace exact URLs inside string
            const urls = extractCloudinaryUrlsFromText(originalVal);
            let nextVal = originalVal;
            for (const u of urls) {
              try {
                const res = await migrateSingleUrl(u, spec);
                nextVal = nextVal.split(u).join(res.localUrl);
                migratedUrls += 1;
                if (res.deduplicated) deduplicatedUrls += 1;
                bytesStored += res.bytes;
              } catch (err: any) {
                failedUrls += 1;
                failures.push({
                  table: spec.table,
                  rowId,
                  column: col,
                  url: u,
                  error: err?.message || 'स्थलांतर अयशस्वी',
                });
              }
            }
            if (nextVal !== originalVal) {
              updates[col] = nextVal;
              rowChanged = true;
            }
          }
        }

        if (rowChanged) {
          const setCols = Object.keys(updates);
          const setClause = setCols.map((c) => `\`${c}\` = ?`).join(', ');
          const setValues = setCols.map((c) => updates[c]);
          await pool.query(
            `UPDATE \`${spec.table}\` SET ${setClause} WHERE \`${spec.pkColumn}\` = ?`,
            [...setValues, rowId]
          );
          migratedRows += 1;
        }
      }
    }

    const afterAudit = await mysqlAuditCloudinaryReferences();

    return {
      processedRows,
      migratedRows,
      migratedUrls,
      deduplicatedUrls,
      failedUrls,
      bytesStored,
      failures,
      remainingTotal: afterAudit.totalRemainingRows,
    };
  });
}
