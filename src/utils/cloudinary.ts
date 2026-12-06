import { compressImageFile } from './imageCompressor';
import { normalizeImageSrcForPdf } from './pdfImageSafety';
import { getAuthHeaders } from '../api/sqlBridge';

/**
 * 100% Hostkarle MySQL Media Storage Utility (Zero Cloudinary Uploads)
 *
 * - Member, Official, Leader & Contact passport photos (~15-30KB WebP/JPEG) are compressed
 *   client-side and saved directly in MySQL (`applications`, `officials`, `leaders`, `contacts`).
 * - Banners, News photos, Short Videos (<= 3MB), GR PDFs (<= 6MB), and WhatsApp broadcast media
 *   are uploaded to `/api/media/upload` and stored in Hostkarle MySQL (`media_assets` LONGBLOB)
 *   with SHA-256 deduplication and served via `/api/media/file/:id` with 1-year immutable
 *   browser + PWA caching and HTTP Range video streaming.
 * - All automatic Cloudinary upload fallbacks are permanently disabled so zero external quota is consumed.
 */

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
  enabled: boolean;
}

const CLOUDINARY_CONFIG_STORAGE_KEY = 'mahasangh_cloudinary_config_v1';

export function getCloudinaryConfig(): CloudinaryConfig {
  // Permanently disabled by default to guarantee zero Cloudinary uploads/bandwidth usage
  return {
    cloudName: '',
    uploadPreset: '',
    enabled: false,
  };
}

export function saveCloudinaryConfig(config: CloudinaryConfig): void {
  try {
    localStorage.setItem(
      CLOUDINARY_CONFIG_STORAGE_KEY,
      JSON.stringify({ ...config, enabled: false })
    );
  } catch (e) {
    console.warn('Could not save media config:', e);
  }
}

/**
 * Deprecated legacy Cloudinary uploader — blocked to prevent accidental external uploads.
 */
export async function uploadToCloudinary(
  _file: File,
  _overrideConfig?: CloudinaryConfig
): Promise<{ url: string; publicId: string; format: string }> {
  throw new Error(
    'Cloudinary अपलोड कायमचे बंद करण्यात आले आहे. सर्व मीडिया फाइल्स आता थेट Hostkarle MySQL मध्ये सेव्ह होतात.'
  );
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('फाईल वाचताना अडचण आली.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.startsWith('data:')) {
        resolve(result);
      } else {
        reject(new Error('अवैध फाईल फॉरमॅट.'));
      }
    };
    reader.readAsDataURL(file);
  });
}

export type ServerMediaFolder = 'banners' | 'news' | 'gr' | 'whatsapp';

/**
 * Uploads a Data URL (compressed image, short video, or GR PDF) to `/api/media/upload`,
 * which stores binary data directly inside Hostkarle MySQL (`media_assets` table)
 * and returns a 1-year immutable cached `/api/media/file/<id>` URL.
 */
export async function uploadDataUrlToServerDisk(
  dataUrl: string,
  folder: ServerMediaFolder
): Promise<{ url: string; sizeKb: number }> {
  const res = await fetch('/api/media/upload', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ dataUrl, folder }),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`सर्व्हर अपलोड उपलब्ध नाही (HTTP ${res.status})`);
  }

  const data = await res.json();
  if (!res.ok || data.status !== 'success' || !data.url) {
    throw new Error(data.message || `MySQL मीडिया अपलोड अयशस्वी झाले (HTTP ${res.status})`);
  }

  return {
    url: String(data.url),
    sizeKb: Number(data.sizeKb || 0),
  };
}

/**
 * Uploads a banner Data URL directly to Hostkarle MySQL (`media_assets`).
 */
export async function uploadDataUrlToCloudinary(
  dataUrl: string,
  _fileName = `banner_${Date.now()}`,
  _overrideConfig?: CloudinaryConfig
): Promise<string> {
  const uploaded = await uploadDataUrlToServerDisk(dataUrl, 'banners');
  return uploaded.url;
}

/**
 * Compresses banner images to crisp HD WebP/JPEG (~80-180 KB) and saves directly to
 * Hostkarle MySQL (`media_assets`) — zero Cloudinary quota used.
 */
export async function uploadBannerPhotoToCloudinary(
  file: File,
  _overrideConfig?: CloudinaryConfig
): Promise<{ url: string; sizeKb: number }> {
  const compressed = await compressImageFile(file, 1400, 1400, 0.82);
  return await uploadDataUrlToServerDisk(compressed.base64, 'banners');
}

/**
 * Uploads a short video (strictly <= 3MB) directly to Hostkarle MySQL (`media_assets`) with
 * HTTP Range streaming & 1-year immutable caching — zero Cloudinary bandwidth used.
 */
export async function uploadBannerVideoToCloudinary(
  file: File,
  _overrideConfig?: CloudinaryConfig
): Promise<{ url: string; sizeKb: number }> {
  const MAX_VIDEO_BYTES = 3 * 1024 * 1024; // strictly 3 MB
  if (file.size > MAX_VIDEO_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    throw new Error(
      `व्हिडिओचा आकार 3 MB पेक्षा जास्त आहे (${sizeMb} MB). कृपया 3 MB किंवा त्यापेक्षा लहान आकाराचा शॉर्ट व्हिडिओ निवडा.`
    );
  }

  const dataUrl = await fileToDataUrl(file);
  return await uploadDataUrlToServerDisk(dataUrl, 'banners');
}

/**
 * Compresses news photo to crisp WebP/JPEG (~60-150 KB) and saves directly to Hostkarle MySQL (`media_assets`).
 */
export async function uploadNewsPhotoToServerDisk(
  file: File,
  _overrideConfig?: CloudinaryConfig
): Promise<{ url: string; sizeKb: number; storageType: 'server' | 'cloudinary' | 'fallback' }> {
  const compressed = await compressImageFile(file, 1200, 900, 0.8);
  const uploaded = await uploadDataUrlToServerDisk(compressed.base64, 'news');
  return { url: uploaded.url, sizeKb: uploaded.sizeKb || compressed.sizeKb, storageType: 'server' };
}

/**
 * Uploads Government Order / GR PDF (<= 6MB) or compressed image directly to Hostkarle MySQL (`media_assets`).
 */
export async function uploadGrFileToServerDisk(
  file: File,
  _overrideConfig?: CloudinaryConfig
): Promise<{ url: string; sizeKb: number; storageType: 'server' | 'cloudinary' }> {
  const isImage = file.type.startsWith('image/');
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

  if (!isImage && !isPdf) {
    throw new Error('फक्त PDF किंवा इमेज (JPG/PNG/WebP) फाईल अपलोड करता येईल.');
  }

  if (isPdf && file.size > 6 * 1024 * 1024) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
    throw new Error(
      `PDF फाईलचा आकार 6 MB पेक्षा जास्त आहे (${sizeMb} MB). कृपया लहान PDF निवडा किंवा Google Drive लिंक वापरा.`
    );
  }

  const dataUrl = isImage
    ? (await compressImageFile(file, 1400, 1800, 0.82)).base64
    : await fileToDataUrl(file);

  const uploaded = await uploadDataUrlToServerDisk(dataUrl, 'gr');
  return { url: uploaded.url, sizeKb: uploaded.sizeKb, storageType: 'server' };
}

/**
 * Compresses WhatsApp sender/broadcast image and saves directly to Hostkarle MySQL (`media_assets`),
 * returning a full public HTTPS URL suitable for Meta WhatsApp Cloud API.
 */
export async function uploadWhatsappMediaToServerDisk(
  file: File,
  _overrideConfig?: CloudinaryConfig
): Promise<{ url: string; sizeKb: number }> {
  const compressed = await compressImageFile(file, 1000, 1000, 0.82);
  const uploaded = await uploadDataUrlToServerDisk(compressed.base64, 'whatsapp');
  const origin =
    typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '';
  const fullUrl = uploaded.url.startsWith('http') ? uploaded.url : `${origin}${uploaded.url}`;
  return { url: fullUrl, sizeKb: uploaded.sizeKb || compressed.sizeKb };
}

/**
 * Compresses member / official passport photo to crisp ~15-30KB WebP/JPEG and stores
 * directly in Hostkarle MySQL (`applications.photo`, `officials.photo`, `contacts.photo`) —
 * completely avoiding Cloudinary quota usage while keeping lazy-loaded lists lightning fast.
 */
export async function uploadCompressedPhotoToCloudinaryOrFallback(
  file: File,
  maxWidth = 360,
  maxHeight = 440,
  quality = 0.78
): Promise<{ urlOrBase64: string; sizeKb: number; storageType: 'sql' | 'cloudinary' | 'fallback' }> {
  const { base64, sizeKb } = await compressImageFile(file, maxWidth, maxHeight, quality);
  return {
    urlOrBase64: base64,
    sizeKb,
    storageType: 'sql',
  };
}

const pdfImageDataCache = new Map<string, string>();

async function responseToImageDataUrl(res: Response): Promise<string> {
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  if (!blob.type || !blob.type.toLowerCase().startsWith('image/')) {
    throw new Error(`Invalid image MIME: ${blob.type || 'unknown'}`);
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result.startsWith('data:image/')) {
        resolve(result);
      } else {
        reject(new Error('Invalid Data URL'));
      }
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Converts local paths (`/api/media/file/...`, `/uploads/...`, `/logo.png`) and any legacy
 * remote HTTP photo URLs into in-memory Base64 Data URLs before rendering html2canvas PDFs,
 * preventing CORS/tainted-canvas errors across all browsers.
 */
export async function resolveImageUrlForPdf(src?: string): Promise<string> {
  const normalized = normalizeImageSrcForPdf(src);
  if (!normalized) return '';

  if (normalized.startsWith('data:image/')) {
    return normalized;
  }

  if (pdfImageDataCache.has(normalized)) {
    return pdfImageDataCache.get(normalized)!;
  }

  // Same-origin local asset path (e.g. /api/media/file/..., /uploads/..., /logo.png)
  if (normalized.startsWith('/')) {
    try {
      const res = await fetch(normalized);
      const dataUrl = await responseToImageDataUrl(res);
      pdfImageDataCache.set(normalized, dataUrl);
      return dataUrl;
    } catch (err) {
      console.warn('Could not inline local image for PDF:', normalized, err);
      return '';
    }
  }

  // Remote HTTP/HTTPS URL: try direct CORS fetch first, then fallback to same-origin proxy
  if (normalized.startsWith('http://') || normalized.startsWith('https://')) {
    try {
      const res = await fetch(normalized, { mode: 'cors' });
      const dataUrl = await responseToImageDataUrl(res);
      pdfImageDataCache.set(normalized, dataUrl);
      return dataUrl;
    } catch {
      try {
        const proxyRes = await fetch(`/api/proxy-image?url=${encodeURIComponent(normalized)}`);
        const dataUrl = await responseToImageDataUrl(proxyRes);
        pdfImageDataCache.set(normalized, dataUrl);
        return dataUrl;
      } catch (proxyErr) {
        console.warn('Could not inline remote photo for PDF, skipping image to avoid tainted canvas:', proxyErr);
        return '';
      }
    }
  }

  return '';
}
