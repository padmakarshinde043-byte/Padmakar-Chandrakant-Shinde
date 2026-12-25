/**
 * Shared types, 36 Maharashtra districts list, 6 IT skill options,
 * phone/text sanitizers, validation, and Excel export data builder
 * for the Maharashtra Rajya Kendrapramukh Va Adhikari Mahasangh IT Wing.
 */

export const IT_WING_SYSTEM_SETTING_KEY = 'mahasangh_it_wing_v1';

export const IT_WING_36_DISTRICTS: readonly string[] = [
  'अहिल्यानगर',
  'अकोला',
  'अमरावती',
  'छत्रपती संभाजीनगर',
  'भंडारा',
  'बीड',
  'बुलढाणा',
  'चंद्रपूर',
  'धुळे',
  'गडचिरोली',
  'गोंदिया',
  'हिंगोली',
  'जळगाव',
  'जालना',
  'कोल्हापूर',
  'लातूर',
  'मुंबई शहर',
  'मुंबई उपनगर',
  'नागपूर',
  'नांदेड',
  'नंदुरबार',
  'नाशिक',
  'धाराशिव',
  'पालघर',
  'परभणी',
  'पुणे',
  'रायगड',
  'रत्नागिरी',
  'सांगली',
  'सातारा',
  'सिंधुदुर्ग',
  'सोलापूर',
  'ठाणे',
  'वर्धा',
  'वाशीम',
  'यवतमाळ',
] as const;

export const IT_WING_SKILLS: readonly string[] = [
  'सोशल मीडिया कामकाज (Facebook, Instagram, X, YouTube)',
  'पोस्टर व ग्राफिक्स डिझायनिंग / व्हिडिओ एडिटिंग',
  'गुगल फॉर्म, गुगल शीट व एक्सेल कामकाज',
  'वेब डेव्हलपमेंट',
  'AI टूल्सचा वापर व इतर तांत्रिक कामे',
  'लेखन व मराठी टायपिंग',
] as const;

export const IT_WING_CONSENT_STATEMENT =
  'मी निःस्वार्थपणे आणि कोणत्याही मोबदल्याशिवाय महासंघाच्या आयटी विभागासाठी काम करण्यास तयार आहे.';

export type LaptopAvailability = 'होय' | 'नाही';

export interface ItWingSubmissionInput {
  fullName?: unknown;
  whatsappMobile?: unknown;
  district?: unknown;
  talukaAndCenter?: unknown;
  skills?: unknown;
  facebookFollowers?: unknown;
  instagramFollowers?: unknown;
  whatsappChannelInfo?: unknown;
  youtubeChannelInfo?: unknown;
  specialWorkOrLink?: unknown;
  hasLaptopOrComputer?: unknown;
  consentAgreed?: unknown;
}

export interface CleanItWingPayload {
  fullName: string;
  whatsappMobile: string;
  district: string;
  talukaAndCenter: string;
  skills: string[];
  facebookFollowers: string;
  instagramFollowers: string;
  whatsappChannelInfo: string;
  youtubeChannelInfo: string;
  specialWorkOrLink: string;
  hasLaptopOrComputer: LaptopAvailability;
  consentAgreed: true;
}

export interface ItWingRegistration extends CleanItWingPayload {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export type ItWingFieldName =
  | 'fullName'
  | 'whatsappMobile'
  | 'district'
  | 'talukaAndCenter'
  | 'skills'
  | 'facebookFollowers'
  | 'instagramFollowers'
  | 'whatsappChannelInfo'
  | 'youtubeChannelInfo'
  | 'specialWorkOrLink'
  | 'hasLaptopOrComputer'
  | 'consentAgreed';

const DEVANAGARI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toAsciiDigitsItWing(val: unknown): string {
  let str = String(val ?? '');
  for (let i = 0; i < 10; i++) {
    str = str.split(DEVANAGARI_DIGITS[i]).join(String(i));
    str = str.split(ARABIC_INDIC_DIGITS[i]).join(String(i));
  }
  return str;
}

export function normalizeItWingMobile10(val: unknown): string {
  const digits = toAsciiDigitsItWing(val).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  if (digits.length > 10 && digits.startsWith('0')) {
    return digits.slice(-10);
  }
  return digits.slice(-10);
}

export function cleanItWingText(val: unknown, maxLen = 200): string {
  return String(val ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function cleanItWingMultilineText(val: unknown, maxLen = 600): string {
  return String(val ?? '')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function validateItWingSubmission(
  input: ItWingSubmissionInput
):
  | { ok: true; data: CleanItWingPayload }
  | {
      ok: false;
      fieldErrors: Partial<Record<ItWingFieldName, string>>;
      message: string;
    } {
  const fieldErrors: Partial<Record<ItWingFieldName, string>> = {};

  const fullName = cleanItWingText(input.fullName, 140);
  if (fullName.length < 2) {
    fieldErrors.fullName = 'कृपया तुमचे पूर्ण नाव नोंदवा.';
  }

  const rawDigits = toAsciiDigitsItWing(input.whatsappMobile).replace(/\D/g, '');
  const whatsappMobile = normalizeItWingMobile10(input.whatsappMobile);
  if (
    whatsappMobile.length !== 10 ||
    !/^[6-9]\d{9}$/.test(whatsappMobile) ||
    (rawDigits.length > 10 && !(rawDigits.length === 12 && rawDigits.startsWith('91')) && !(rawDigits.length === 11 && rawDigits.startsWith('0')))
  ) {
    fieldErrors.whatsappMobile = 'कृपया वैध १० अंकी WhatsApp मोबाईल नंबर भरा.';
  }

  const district = cleanItWingText(input.district, 80);
  if (!district || !IT_WING_36_DISTRICTS.includes(district)) {
    fieldErrors.district = 'कृपया यादीतून तुमचा जिल्हा निवडा.';
  }

  const talukaAndCenter = cleanItWingText(input.talukaAndCenter, 180);
  if (talukaAndCenter.length < 2) {
    fieldErrors.talukaAndCenter = 'कृपया तालुका व केंद्राचे नाव नोंदवा.';
  }

  const allowedSkillSet = new Set<string>(IT_WING_SKILLS);
  const rawSkills = Array.isArray(input.skills) ? input.skills : [];
  const skills = Array.from(
    new Set(
      rawSkills
        .map((s) => cleanItWingText(s, 140))
        .filter((s) => allowedSkillSet.has(s))
    )
  );
  if (skills.length === 0) {
    fieldErrors.skills = 'कृपया किमान एक तांत्रिक कौशल्य निवडा.';
  }

  const facebookFollowers = toAsciiDigitsItWing(cleanItWingText(input.facebookFollowers, 60));
  const instagramFollowers = toAsciiDigitsItWing(cleanItWingText(input.instagramFollowers, 60));
  const whatsappChannelInfo = toAsciiDigitsItWing(cleanItWingText(input.whatsappChannelInfo, 200));
  const youtubeChannelInfo = toAsciiDigitsItWing(cleanItWingText(input.youtubeChannelInfo, 200));
  const specialWorkOrLink = cleanItWingMultilineText(input.specialWorkOrLink, 600);

  const laptopRaw = cleanItWingText(input.hasLaptopOrComputer, 20);
  let hasLaptopOrComputer: LaptopAvailability | '' = '';
  if (laptopRaw === 'होय' || laptopRaw.toLowerCase() === 'yes') {
    hasLaptopOrComputer = 'होय';
  } else if (laptopRaw === 'नाही' || laptopRaw.toLowerCase() === 'no') {
    hasLaptopOrComputer = 'नाही';
  } else {
    fieldErrors.hasLaptopOrComputer = 'कृपया लॅपटॉप / संगणक उपलब्धतेचा पर्याय निवडा.';
  }

  const consentRaw = input.consentAgreed;
  const consentAgreed =
    consentRaw === true ||
    consentRaw === 'true' ||
    consentRaw === 'सहमत आहे';
  if (!consentAgreed) {
    fieldErrors.consentAgreed = 'नोंदणीसाठी सहमती आवश्यक आहे.';
  }

  const errorMessages = Object.values(fieldErrors);
  if (errorMessages.length > 0 || !hasLaptopOrComputer) {
    return {
      ok: false,
      fieldErrors,
      message: errorMessages[0] || 'कृपया सर्व आवश्यक माहिती अचूक भरा.',
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      whatsappMobile,
      district,
      talukaAndCenter,
      skills,
      facebookFollowers,
      instagramFollowers,
      whatsappChannelInfo,
      youtubeChannelInfo,
      specialWorkOrLink,
      hasLaptopOrComputer,
      consentAgreed: true,
    },
  };
}

export function normalizeItWingRecord(raw: unknown): ItWingRegistration | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = cleanItWingText(obj.id, 80);
  const fullName = cleanItWingText(obj.fullName, 140);
  const whatsappMobile = normalizeItWingMobile10(obj.whatsappMobile);
  const district = cleanItWingText(obj.district, 80);
  const talukaAndCenter = cleanItWingText(obj.talukaAndCenter, 180);
  if (!id || !fullName || !whatsappMobile) return null;

  const skills = Array.isArray(obj.skills)
    ? Array.from(new Set(obj.skills.map((s) => cleanItWingText(s, 140)).filter(Boolean)))
    : [];
  const facebookFollowers = toAsciiDigitsItWing(cleanItWingText(obj.facebookFollowers, 60));
  const instagramFollowers = toAsciiDigitsItWing(cleanItWingText(obj.instagramFollowers, 60));
  const whatsappChannelInfo = toAsciiDigitsItWing(cleanItWingText(obj.whatsappChannelInfo, 200));
  const youtubeChannelInfo = toAsciiDigitsItWing(cleanItWingText(obj.youtubeChannelInfo, 200));
  const specialWorkOrLink = cleanItWingMultilineText(obj.specialWorkOrLink, 600);
  const hasLaptopOrComputer: LaptopAvailability =
    cleanItWingText(obj.hasLaptopOrComputer, 20) === 'होय' ? 'होय' : 'नाही';
  const createdAt = cleanItWingText(obj.createdAt, 64) || new Date().toISOString();
  const updatedAt = cleanItWingText(obj.updatedAt, 64) || createdAt;

  return {
    id,
    fullName,
    whatsappMobile,
    district,
    talukaAndCenter,
    skills,
    facebookFollowers,
    instagramFollowers,
    whatsappChannelInfo,
    youtubeChannelInfo,
    specialWorkOrLink,
    hasLaptopOrComputer,
    consentAgreed: true,
    createdAt,
    updatedAt,
  };
}

export function normalizeItWingList(rawList: unknown): ItWingRegistration[] {
  if (!Array.isArray(rawList)) return [];
  const seenIds = new Set<string>();
  const normalized: ItWingRegistration[] = [];

  for (const item of rawList) {
    const clean = normalizeItWingRecord(item);
    if (!clean || seenIds.has(clean.id)) continue;
    seenIds.add(clean.id);
    normalized.push(clean);
  }

  return normalized.sort((a, b) => {
    const tA = new Date(a.createdAt).getTime() || 0;
    const tB = new Date(b.createdAt).getTime() || 0;
    return tB - tA;
  });
}

export const IT_WING_EXCEL_HEADERS = [
  'अ.क्र.',
  'पूर्ण नाव',
  'मोबाईल नंबर (WhatsApp)',
  'जिल्हा',
  'तालुका व केंद्राचे नाव',
  'तांत्रिक कौशल्ये',
  'विशेष तांत्रिक काम / लिंक',
  'फेसबुक फॉलोअर्स',
  'इंस्टाग्राम फॉलोअर्स',
  'व्हाट्सअप चॅनेल (नाव व फॉलोअर्स)',
  'युट्यूब चॅनेल (नाव व सबस्क्रायबर्स)',
  'लॅपटॉप / संगणक',
  'निःस्वार्थ सहमती',
  'नोंदणी दिनांक',
] as const;

export interface ItWingExcelData {
  titleRow: string[];
  subRow: string[];
  headerRow: string[];
  rows: (string | number)[][];
  stats: {
    total: number;
    laptopYesCount: number;
    districtsCount: number;
  };
}

function formatItWingDateIn(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '-';
  const d = String(dt.getDate()).padStart(2, '0');
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const y = dt.getFullYear();
  return `${d}/${m}/${y}`;
}

export function buildItWingExcelData(
  list: ItWingRegistration[],
  filterLabel?: string
): ItWingExcelData {
  const sorted = normalizeItWingList(list);
  let laptopYesCount = 0;
  const districtSet = new Set<string>();

  const rows: (string | number)[][] = sorted.map((item, idx) => {
    if (item.hasLaptopOrComputer === 'होय') laptopYesCount += 1;
    if (item.district) districtSet.add(item.district);

    return [
      idx + 1,
      item.fullName,
      toAsciiDigitsItWing(item.whatsappMobile),
      item.district || '-',
      item.talukaAndCenter || '-',
      item.skills.length > 0 ? item.skills.join(' | ') : '-',
      item.specialWorkOrLink || '-',
      item.facebookFollowers || '-',
      item.instagramFollowers || '-',
      item.whatsappChannelInfo || '-',
      item.youtubeChannelInfo || '-',
      item.hasLaptopOrComputer,
      item.consentAgreed ? 'सहमत आहे' : 'नाही',
      formatItWingDateIn(item.createdAt),
    ];
  });

  const filterSuffix = filterLabel ? ` (${filterLabel})` : '';
  const summaryParts = [
    `एकूण नोंदणी${filterSuffix}: ${sorted.length}`,
    `जिल्हे: ${districtSet.size}`,
    `लॅपटॉप / संगणक उपलब्ध: ${laptopYesCount}`,
    `दिनांक: ${formatItWingDateIn(new Date().toISOString())}`,
  ];

  return {
    titleRow: ['महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ — राज्य आयटी विभाग नोंदणी यादी'],
    subRow: [summaryParts.join(' | ')],
    headerRow: [...IT_WING_EXCEL_HEADERS],
    rows,
    stats: {
      total: sorted.length,
      laptopYesCount,
      districtsCount: districtSet.size,
    },
  };
}
