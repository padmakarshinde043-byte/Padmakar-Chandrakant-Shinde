import { Leader } from '../data/mahasanghData';
import { OfficialMember, isTalukaLevelPost } from '../data/rkMaharashtraData';
import { toEnglishDigits } from './formatters';

export type VcfCategoryKey =
  | 'district_presidents'
  | 'district_secretaries'
  | 'state_karyadhyaksha'
  | 'district_karyadhyaksha'
  | 'state_executive'
  | 'women_wing'
  | 'treasurers'
  | 'divisional'
  | 'advisory_board'
  | 'other_district_officials'
  | 'taluka_officials';

export interface VcfCategoryDefinition {
  key: VcfCategoryKey;
  label: string;
  shortLabel: string;
  description: string;
}

export const VCF_CATEGORIES: VcfCategoryDefinition[] = [
  {
    key: 'district_presidents',
    label: 'सर्व जिल्हाध्यक्ष',
    shortLabel: 'जिल्हाध्यक्ष',
    description: 'सर्व ३४ जिल्ह्यांतील जिल्हाध्यक्ष',
  },
  {
    key: 'district_secretaries',
    label: 'सर्व जिल्हा सचिव / सरचिटणीस',
    shortLabel: 'जिल्हा सचिव',
    description: 'जिल्हा सरचिटणीस व सह सचिव',
  },
  {
    key: 'state_karyadhyaksha',
    label: 'राज्य कार्याध्यक्ष',
    shortLabel: 'राज्य कार्याध्यक्ष',
    description: 'राज्य व महिला आघाडी कार्याध्यक्ष / सहकार्याध्यक्ष',
  },
  {
    key: 'district_karyadhyaksha',
    label: 'जिल्हा कार्याध्यक्ष',
    shortLabel: 'जिल्हा कार्याध्यक्ष',
    description: 'जिल्हा स्तरावरील कार्याध्यक्ष',
  },
  {
    key: 'state_executive',
    label: 'राज्य कार्यकारिणी सदस्य',
    shortLabel: 'राज्य कार्यकारिणी',
    description: 'राज्य कार्यकारिणीतील सर्व पदाधिकारी व सदस्य',
  },
  {
    key: 'women_wing',
    label: 'महिला कार्यकारिणी सदस्य',
    shortLabel: 'महिला कार्यकारिणी',
    description: 'महिला आघाडी राज्य व जिल्हा पदाधिकारी',
  },
  {
    key: 'treasurers',
    label: 'सर्व कोषाध्यक्ष',
    shortLabel: 'कोषाध्यक्ष',
    description: 'राज्य व जिल्हा कोषाध्यक्ष / सहकोषाध्यक्ष',
  },
  {
    key: 'divisional',
    label: 'विभागीय कार्यकारिणी',
    shortLabel: 'विभागीय',
    description: 'विभागीय समन्वयक, प्रतिनिधी व पदाधिकारी',
  },
  {
    key: 'advisory_board',
    label: 'सल्लागार व मार्गदर्शक मंडळ',
    shortLabel: 'सल्लागार मंडळ',
    description: 'राज्य सल्लागार, कायदेविषयक व मार्गदर्शक',
  },
  {
    key: 'other_district_officials',
    label: 'इतर जिल्हा पदाधिकारी',
    shortLabel: 'इतर जिल्हा',
    description: 'उपाध्यक्ष, संघटक, प्रसिद्धी प्रमुख, प्रवक्ता इ.',
  },
  {
    key: 'taluka_officials',
    label: 'तालुका पदाधिकारी',
    shortLabel: 'तालुका पदे',
    description: 'तालुका अध्यक्ष, तालुका सरचिटणीस व तालुका कार्यकारिणी',
  },
];

export interface VcfContactEntry {
  id: string;
  source: 'leader' | 'official';
  matchedCategories: VcfCategoryKey[];
  primaryCategory: VcfCategoryKey;
  rawName: string;
  firstName: string;
  middleName: string;
  lastName: string;
  shortName: string;
  roleTitle: string;
  locationLabel: string;
  district: string;
  taluka: string;
  mobile10: string;
  e164Phone: string;
  formattedContactName: string;
}

export interface VcfMissingContactEntry {
  id: string;
  name: string;
  roleTitle: string;
  locationLabel: string;
  rawPhone: string;
  reason: 'missing' | 'placeholder' | 'invalid';
  categories: VcfCategoryKey[];
}

export interface BuildVcfPoolResult {
  contacts: VcfContactEntry[];
  missingContacts: VcfMissingContactEntry[];
  categoryCounts: Record<VcfCategoryKey, number>;
}

const SALUTATION_REGEX =
  /^(?:(?:मा|सन्माननीय|श्री|श्रीमती|सौ|डॉ|प्रा|ॲड|अॅड|कु|कुमारी)\.\s*|(?:मा|सन्माननीय|श्री|श्रीमती|सौ|डॉ|प्रा|ॲड|अॅड|कु|कुमारी)\s+)/i;

const PLACEHOLDER_TEXT_VALUES = new Set(['-', '--', '---', 'n/a', 'na', 'null', 'undefined']);

export function normalizeVcfPhone10(
  raw?: string | null,
  options: { excludePlaceholders?: boolean } = {}
): { mobile10: string; e164Phone: string; reason?: 'missing' | 'placeholder' | 'invalid' } | null {
  const { excludePlaceholders = true } = options;
  const trimmed = String(raw || '').trim();
  if (!trimmed || PLACEHOLDER_TEXT_VALUES.has(trimmed.toLowerCase())) {
    return null;
  }

  const ascii = toEnglishDigits(trimmed).replace(/\D/g, '');
  if (!ascii) return null;

  let ten = '';
  if (ascii.length === 10) {
    ten = ascii;
  } else if (ascii.length === 11 && ascii.startsWith('0')) {
    ten = ascii.slice(1);
  } else if (ascii.length === 12 && ascii.startsWith('91')) {
    ten = ascii.slice(2);
  } else if (ascii.length === 13 && ascii.startsWith('091')) {
    ten = ascii.slice(3);
  } else {
    return null;
  }

  if (!/^[6-9]\d{9}$/.test(ten)) {
    return null;
  }

  if (excludePlaceholders && (/^98000000\d{2}$/.test(ten) || /^(\d)\1{9}$/.test(ten))) {
    return null;
  }

  return {
    mobile10: ten,
    e164Phone: `+91${ten}`,
  };
}

export function classifyPhoneReason(raw?: string | null): 'missing' | 'placeholder' | 'invalid' {
  const trimmed = String(raw || '').trim();
  if (!trimmed || PLACEHOLDER_TEXT_VALUES.has(trimmed.toLowerCase())) {
    return 'missing';
  }
  const ascii = toEnglishDigits(trimmed).replace(/\D/g, '');
  if (/^98000000\d{2}$/.test(ascii) || /^(\d)\1{9}$/.test(ascii)) {
    return 'placeholder';
  }
  return 'invalid';
}

export function stripMarathiSalutations(rawName?: string | null): string {
  let clean = String(rawName || '').replace(/\s+/g, ' ').trim();
  if (!clean || PLACEHOLDER_TEXT_VALUES.has(clean.toLowerCase())) return '';

  // Repeatedly strip leading honorific prefixes (e.g. "मा. श्री. राजेंद्र खैरनार")
  let safety = 0;
  while (safety < 4) {
    const next = clean.replace(SALUTATION_REGEX, '').trim();
    if (next === clean) break;
    clean = next;
    safety += 1;
  }
  return clean;
}

export function extractFirstAndLastName(
  rawFullName?: string | null,
  explicitFirst?: string | null,
  explicitMiddle?: string | null,
  explicitLast?: string | null,
  includeMiddleName = false
): { firstName: string; middleName: string; lastName: string; shortName: string } {
  const eFirst = stripMarathiSalutations(explicitFirst);
  const eMiddle = String(explicitMiddle || '').replace(/\s+/g, ' ').trim();
  const eLast = String(explicitLast || '').replace(/\s+/g, ' ').trim();

  if (eFirst || eLast) {
    const parts = includeMiddleName
      ? [eFirst, eMiddle, eLast].filter(Boolean)
      : [eFirst, eLast].filter(Boolean);
    return {
      firstName: eFirst,
      middleName: eMiddle,
      lastName: eLast,
      shortName: parts.join(' ').replace(/\s+/g, ' ').trim(),
    };
  }

  const clean = stripMarathiSalutations(rawFullName);
  if (!clean) {
    return { firstName: '', middleName: '', lastName: '', shortName: '' };
  }

  const tokens = clean.split(' ').filter(Boolean);
  if (tokens.length === 1) {
    return { firstName: tokens[0], middleName: '', lastName: '', shortName: tokens[0] };
  }
  if (tokens.length === 2) {
    return {
      firstName: tokens[0],
      middleName: '',
      lastName: tokens[1],
      shortName: `${tokens[0]} ${tokens[1]}`,
    };
  }

  const firstName = tokens[0];
  const lastName = tokens[tokens.length - 1];
  const middleName = tokens.slice(1, -1).join(' ');
  const shortName = includeMiddleName
    ? `${firstName} ${middleName} ${lastName}`.replace(/\s+/g, ' ').trim()
    : `${firstName} ${lastName}`;

  return { firstName, middleName, lastName, shortName };
}

export function normalizeRoleTitleForVcf(rawRole?: string | null): string {
  const clean = String(rawRole || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'पदाधिकारी';
  if (clean === 'जिल्हा अध्यक्ष') return 'जिल्हाध्यक्ष';
  return clean;
}

export function normalizeLocationForVcf(rawLocation?: string | null, taluka?: string | null): string {
  let clean = String(rawLocation || '').replace(/\s+/g, ' ').trim();
  if (!clean || PLACEHOLDER_TEXT_VALUES.has(clean.toLowerCase())) {
    return taluka ? String(taluka).trim() : 'महाराष्ट्र';
  }
  // Remove redundant division suffix like "औरंगाबाद — औरंगाबाद विभाग" -> "औरंगाबाद"
  if (clean.includes('—')) {
    const firstPart = clean.split('—')[0].trim();
    if (firstPart) clean = firstPart;
  }
  return clean;
}

export function formatVcfContactDisplayName(params: {
  roleTitle: string;
  locationLabel: string;
  shortName: string;
}): string {
  const role = normalizeRoleTitleForVcf(params.roleTitle);
  const loc = String(params.locationLabel || '').replace(/\s+/g, ' ').trim();
  const person = String(params.shortName || '').replace(/\s+/g, ' ').trim();

  const prefix = loc ? `${role}, ${loc}` : role;
  return person ? `${prefix} ${person}`.replace(/\s+/g, ' ').trim() : prefix;
}

export function classifyLeaderCategories(leader: Leader): VcfCategoryKey[] {
  const cat = String(leader.category || '').trim();
  const role = String(leader.role || '').trim();
  const matched = new Set<VcfCategoryKey>();

  if (cat === 'जिल्हा अध्यक्ष' || cat === 'district' || role.includes('जिल्हाध्यक्ष') || role.includes('जिल्हा अध्यक्ष')) {
    matched.add('district_presidents');
  }
  if (cat === 'जिल्हा सरचिटणीस' || role.includes('सरचिटणीस') || role.includes('जिल्हा सचिव') || role === 'सचिव') {
    matched.add('district_secretaries');
  }
  if (role.includes('कार्याध्यक्ष')) {
    if (cat === 'जिल्हा कार्यकारिणी' || role.includes('जिल्हा कार्याध्यक्ष')) {
      matched.add('district_karyadhyaksha');
    } else {
      matched.add('state_karyadhyaksha');
    }
  }
  if (role.includes('कोषाध्यक्ष')) {
    matched.add('treasurers');
  }
  if (cat === 'राज्य कार्यकारिणी' || cat === 'state') {
    matched.add('state_executive');
  }
  if (cat === 'महिला आघाडी राज्य कार्यकारिणी' || role.includes('महिला')) {
    matched.add('women_wing');
  }
  if (cat === 'विभागीय समन्वयक' || cat === 'विभागीय कार्यकारिणी' || cat === 'division' || role.includes('विभाग')) {
    matched.add('divisional');
  }
  if (
    cat === 'कायदेविषयक सल्लागार' ||
    cat === 'मार्गदर्शक' ||
    cat === 'सल्लागार' ||
    cat === 'राज्य सल्लागार मंडळ'
  ) {
    matched.add('advisory_board');
  }

  return Array.from(matched);
}

export function classifyOfficialCategories(official: OfficialMember): VcfCategoryKey[] {
  const post = String(official.appointedPost || '').trim();
  const matched = new Set<VcfCategoryKey>();

  const isTaluka = isTalukaLevelPost(post);
  if (isTaluka) {
    matched.add('taluka_officials');
    if (post.includes('महिला')) {
      matched.add('women_wing');
    }
    return Array.from(matched);
  }

  if (post.includes('जिल्हाध्यक्ष') || post.includes('जिल्हा अध्यक्ष')) {
    matched.add('district_presidents');
  }
  if (post.includes('सरचिटणीस') || post.includes('जिल्हा सचिव') || post.includes('सह सचिव')) {
    matched.add('district_secretaries');
  }
  if (post.includes('कार्याध्यक्ष')) {
    if (post.includes('राज्य') || post.includes('महिला आघाडी राज्य')) {
      matched.add('state_karyadhyaksha');
    } else {
      matched.add('district_karyadhyaksha');
    }
  }
  if (post.includes('कोषाध्यक्ष')) {
    matched.add('treasurers');
  }
  if (post.includes('महिला')) {
    matched.add('women_wing');
  }
  if (post.includes('राज्य')) {
    matched.add('state_executive');
  }
  if (post.includes('विभाग')) {
    matched.add('divisional');
  }
  if (post.includes('कायदेविषयक') || post.includes('मार्गदर्शक') || post.includes('सल्लागार')) {
    matched.add('advisory_board');
  }

  if (matched.size === 0 && post) {
    matched.add('other_district_officials');
  }

  return Array.from(matched);
}

function emptyCategoryCounts(): Record<VcfCategoryKey, number> {
  return {
    district_presidents: 0,
    district_secretaries: 0,
    state_karyadhyaksha: 0,
    district_karyadhyaksha: 0,
    state_executive: 0,
    women_wing: 0,
    treasurers: 0,
    divisional: 0,
    advisory_board: 0,
    other_district_officials: 0,
    taluka_officials: 0,
  };
}

export interface BuildVcfPoolInput {
  dynamicLeaders: Leader[];
  officials: OfficialMember[];
  selectedCategories: VcfCategoryKey[];
  districtFilter?: string;
  includeMiddleName?: boolean;
  excludePlaceholders?: boolean;
}

export function buildVcfContactsPool(input: BuildVcfPoolInput): BuildVcfPoolResult {
  const {
    dynamicLeaders,
    officials,
    selectedCategories,
    districtFilter = 'ALL',
    includeMiddleName = false,
    excludePlaceholders = true,
  } = input;

  const selectedSet = new Set<VcfCategoryKey>(selectedCategories);
  const categoryPhoneSets: Record<VcfCategoryKey, Set<string>> = {
    district_presidents: new Set(),
    district_secretaries: new Set(),
    state_karyadhyaksha: new Set(),
    district_karyadhyaksha: new Set(),
    state_executive: new Set(),
    women_wing: new Set(),
    treasurers: new Set(),
    divisional: new Set(),
    advisory_board: new Set(),
    other_district_officials: new Set(),
    taluka_officials: new Set(),
  };

  const normalizedDistrictFilter = String(districtFilter || 'ALL').trim();
  const matchesDistrictFilter = (districtStr: string): boolean => {
    if (!normalizedDistrictFilter || normalizedDistrictFilter === 'ALL') return true;
    return districtStr.includes(normalizedDistrictFilter);
  };

  const byMobile10 = new Map<string, VcfContactEntry>();
  const missingContacts: VcfMissingContactEntry[] = [];
  const seenMissingKey = new Set<string>();

  const registerRecord = (params: {
    id: string;
    source: 'leader' | 'official';
    categories: VcfCategoryKey[];
    rawName: string;
    firstName?: string;
    middleName?: string;
    lastName?: string;
    rawRole: string;
    rawLocation: string;
    district: string;
    taluka?: string;
    rawPhone?: string;
  }) => {
    if (params.categories.length === 0) return;

    const locationLabel = normalizeLocationForVcf(params.rawLocation, params.taluka);
    const districtStr = String(params.district || locationLabel).trim();
    if (!matchesDistrictFilter(districtStr)) return;

    const nameParts = extractFirstAndLastName(
      params.rawName,
      params.firstName,
      params.middleName,
      params.lastName,
      includeMiddleName
    );
    if (!nameParts.shortName) return;

    const roleTitle = normalizeRoleTitleForVcf(params.rawRole);
    const phoneResult = normalizeVcfPhone10(params.rawPhone, { excludePlaceholders });

    if (!phoneResult) {
      const overlapsSelected = params.categories.some((c) => selectedSet.has(c));
      if (overlapsSelected) {
        const missingKey = `${roleTitle}::${locationLabel}::${nameParts.shortName}`;
        if (!seenMissingKey.has(missingKey)) {
          seenMissingKey.add(missingKey);
          missingContacts.push({
            id: params.id,
            name: nameParts.shortName,
            roleTitle,
            locationLabel,
            rawPhone: String(params.rawPhone || '').trim() || 'नोंद नाही',
            reason: classifyPhoneReason(params.rawPhone),
            categories: params.categories,
          });
        }
      }
      return;
    }

    for (const c of params.categories) {
      categoryPhoneSets[c].add(phoneResult.mobile10);
    }

    const matchingSelected = params.categories.filter((c) => selectedSet.has(c));
    if (matchingSelected.length === 0) return;

    const formattedContactName = formatVcfContactDisplayName({
      roleTitle,
      locationLabel,
      shortName: nameParts.shortName,
    });

    const existing = byMobile10.get(phoneResult.mobile10);
    if (existing) {
      const mergedCats = Array.from(new Set([...existing.matchedCategories, ...matchingSelected]));
      existing.matchedCategories = mergedCats;
      // Prefer explicit OfficialMember record over static Leader if OfficialMember has taluka/district
      if (existing.source === 'leader' && params.source === 'official' && params.district) {
        existing.district = districtStr;
        existing.taluka = String(params.taluka || existing.taluka).trim();
      }
      return;
    }

    byMobile10.set(phoneResult.mobile10, {
      id: params.id,
      source: params.source,
      matchedCategories: matchingSelected,
      primaryCategory: matchingSelected[0],
      rawName: params.rawName,
      firstName: nameParts.firstName,
      middleName: nameParts.middleName,
      lastName: nameParts.lastName,
      shortName: nameParts.shortName,
      roleTitle,
      locationLabel,
      district: districtStr,
      taluka: String(params.taluka || '').trim(),
      mobile10: phoneResult.mobile10,
      e164Phone: phoneResult.e164Phone,
      formattedContactName,
    });
  };

  for (let i = 0; i < (dynamicLeaders || []).length; i++) {
    const l = dynamicLeaders[i];
    if (!l) continue;
    const cats = classifyLeaderCategories(l);
    registerRecord({
      id: `leader-${l.id || i}`,
      source: 'leader',
      categories: cats,
      rawName: l.name || '',
      rawRole: l.role || '',
      rawLocation: l.region || 'महाराष्ट्र',
      district: l.region || '',
      rawPhone: l.phone || '',
    });
  }

  for (let i = 0; i < (officials || []).length; i++) {
    const o = officialListSafeItem(officials[i]);
    if (!o) continue;
    const cats = classifyOfficialCategories(o);
    const fullName = [o.salutation, o.firstName, o.middleName, o.lastName].filter(Boolean).join(' ');
    registerRecord({
      id: `official-${o.id || i}`,
      source: 'official',
      categories: cats,
      rawName: fullName,
      firstName: o.firstName,
      middleName: o.middleName,
      lastName: o.lastName,
      rawRole: o.appointedPost || '',
      rawLocation: o.district || '',
      district: o.district || '',
      taluka: o.taluka || '',
      rawPhone: o.mobile || '',
    });
  }

  const categoryCounts = emptyCategoryCounts();
  (Object.keys(categoryPhoneSets) as VcfCategoryKey[]).forEach((k) => {
    categoryCounts[k] = categoryPhoneSets[k].size;
  });

  const contacts = Array.from(byMobile10.values()).sort((a, b) => {
    const locCmp = a.locationLabel.localeCompare(b.locationLabel, 'mr');
    if (locCmp !== 0) return locCmp;
    return a.formattedContactName.localeCompare(b.formattedContactName, 'mr');
  });

  return {
    contacts,
    missingContacts,
    categoryCounts,
  };
}

function officialListSafeItem(o?: OfficialMember | null): OfficialMember | null {
  if (!o || typeof o !== 'object') return null;
  return o;
}

function sanitizeVcardStructuredField(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, ' ')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function sanitizeVcardTextField(value: string): string {
  return String(value || '')
    .replace(/\r?\n/g, ' ')
    .replace(/;/g, ' |')
    .trim();
}

export function generateVcfContent(contacts: VcfContactEntry[]): string {
  const blocks: string[] = [];

  for (const c of contacts) {
    const fnValue = sanitizeVcardTextField(c.formattedContactName);
    const nValue = sanitizeVcardStructuredField(c.formattedContactName);
    const titleValue = sanitizeVcardTextField(
      c.locationLabel ? `${c.roleTitle} — ${c.locationLabel}` : c.roleTitle
    );
    const noteParts = [
      `पद: ${c.roleTitle}`,
      c.district ? `जिल्हा / कार्यक्षेत्र: ${c.district}` : '',
      c.taluka ? `तालुका: ${c.taluka}` : '',
      'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ',
    ].filter(Boolean);

    const lines = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${fnValue}`,
      `N:;${nValue};;;`,
      'ORG:महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ',
      `TITLE:${titleValue}`,
      `TEL;TYPE=CELL:${c.e164Phone}`,
      `NOTE:${sanitizeVcardTextField(noteParts.join(' | '))}`,
      'END:VCARD',
    ];
    blocks.push(lines.join('\r\n'));
  }

  return blocks.join('\r\n') + (blocks.length > 0 ? '\r\n' : '');
}

export function buildVcfFilename(selectedCategories: VcfCategoryKey[], districtFilter = 'ALL'): string {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const distPrefix =
    districtFilter && districtFilter !== 'ALL' ? `${districtFilter.replace(/\s+/g, '_')}_` : '';

  if (selectedCategories.length === 1) {
    const def = VCF_CATEGORIES.find((c) => c.key === selectedCategories[0]);
    const labelPart = (def?.label || 'पदाधिकारी').replace(/[\/\s]+/g, '_');
    return `${distPrefix}${labelPart}_${dateStamp}.vcf`;
  }

  return `${distPrefix}महासंघ_निवडक_पदाधिकारी_${selectedCategories.length}_गट_${dateStamp}.vcf`;
}
