import crypto from 'crypto';
import { RowDataPacket } from 'mysql2/promise';
import { ensureMysqlSchema, getMysqlPool, isMysqlActive } from '../db/mysqlPool';
import { mysqlGetApplicationById, mysqlUpdateApplication } from '../db/mysqlRepository';
import { toEnglishDigits } from './formatters';
import { normalizePhone10 } from './applicationCleanup';
import { deriveGenderFromSalutation } from './memberGender';
import {
  AUTO_FIRST_TIME_REVIEWER,
  computeEligibilityFromRecords,
  matchMemberCredentials,
  normalizeVerifyEmail,
  normalizeVerifyPhone,
  type MemberChangeEligibility,
  type MemberChangeFields,
  type MemberChangeRequestRecord,
} from './memberChangeRequestLogic';

export type { MemberChangeEligibility, MemberChangeFields, MemberChangeRequestRecord };

const MAX_PHOTO_DATA_URL_LENGTH = 550_000; // ~400KB image in base64
const ALLOWED_SALUTATIONS = new Set(['श्री', 'श्री.', 'सौ', 'सौ.', 'श्रीमती', 'श्रीमती.', 'कु', 'कु.', 'डॉ', 'डॉ.', 'ॲड', 'ॲड.']);
const VERIFY_TOKEN_TTL_MS = 15 * 60 * 1000; // 15 minutes
const EPHEMERAL_VERIFY_SECRET = crypto.randomBytes(32).toString('hex');

const memoryRequests: MemberChangeRequestRecord[] = [];

function getVerifyTokenSecret(): string {
  return process.env.SESSION_SECRET || process.env.ADMIN_JWT_SECRET || EPHEMERAL_VERIFY_SECRET;
}

export function createMemberVerifyToken(payload: {
  applicationId: string;
  phone: string;
  email: string;
}): string {
  const data = {
    applicationId: String(payload.applicationId || '').trim(),
    phone: normalizeVerifyPhone(payload.phone),
    email: normalizeVerifyEmail(payload.email),
    exp: Date.now() + VERIFY_TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(data), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getVerifyTokenSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyMemberVerifyToken(
  token: string,
  expected: { applicationId: string; phone: string; email: string }
): boolean {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) return false;
  const [body, sig] = parts;
  if (!body || !sig) return false;

  const expectedSig = crypto
    .createHmac('sha256', getVerifyTokenSecret())
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') return false;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return false;
    return (
      String(parsed.applicationId || '') === String(expected.applicationId || '').trim() &&
      normalizeVerifyPhone(parsed.phone) === normalizeVerifyPhone(expected.phone) &&
      normalizeVerifyEmail(parsed.email) === normalizeVerifyEmail(expected.email)
    );
  } catch {
    return false;
  }
}

function createServiceError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

function safeParseJson<T>(raw: unknown, fallback: T): T {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw as T;
  try {
    const parsed = JSON.parse(String(raw));
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function mapRequestRow(row: RowDataPacket): MemberChangeRequestRecord {
  return {
    id: String(row.id || ''),
    applicationId: String(row.application_id || ''),
    memberNumber: String(row.member_number || ''),
    applicantName: String(row.applicant_name || ''),
    applicantPhone: String(row.applicant_phone || ''),
    applicantDistrict: String(row.applicant_district || ''),
    currentSnapshot: safeParseJson<MemberChangeFields>(row.current_snapshot_json, {}),
    proposedChanges: safeParseJson<MemberChangeFields>(row.proposed_changes_json, {}),
    reason: String(row.reason || ''),
    status: (row.status === 'approved' || row.status === 'rejected' ? row.status : 'pending') as
      | 'pending'
      | 'approved'
      | 'rejected',
    reviewedBy: String(row.reviewed_by || ''),
    reviewNote: String(row.review_note || ''),
    createdAt: String(row.created_at || ''),
    reviewedAt: String(row.reviewed_at || ''),
  };
}

function isValidSafePhotoValue(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.length > MAX_PHOTO_DATA_URL_LENGTH) return false;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return true;
  }
  if (/^\/uploads\/[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return true;
  }
  if (/^\/api\/media\/file\/[a-zA-Z0-9_-]{8,96}$/.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' && parsed.hostname === 'res.cloudinary.com') {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function cleanStr(v: unknown, maxLen: number): string {
  return String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, maxLen);
}

function cleanAddress(v: unknown, maxLen: number): string {
  return String(v ?? '').trim().slice(0, maxLen);
}

function splitFullNameParts(fullName: string): { firstName: string; middleName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '', middleName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], middleName: '', lastName: '' };
  if (parts.length === 2) return { firstName: parts[0], middleName: '', lastName: parts[1] };
  return {
    firstName: parts[0],
    middleName: parts.slice(1, -1).join(' '),
    lastName: parts[parts.length - 1],
  };
}

async function listRequestsForApplication(applicationId: string): Promise<MemberChangeRequestRecord[]> {
  const cleanId = String(applicationId || '').trim();
  if (!cleanId) return [];

  if (isMysqlActive()) {
    await ensureMysqlSchema();
    const pool = getMysqlPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM `member_change_requests` WHERE `application_id` = ? ORDER BY `created_at` DESC LIMIT 25',
      [cleanId]
    );
    return rows.map(mapRequestRow);
  }

  return memoryRequests.filter((r) => r.applicationId === cleanId);
}

export async function getMemberChangeEligibility(params: {
  applicationId: string;
  memberNumber?: string;
  phone?: string;
}): Promise<MemberChangeEligibility> {
  const appId = String(params.applicationId || '').trim();
  if (!appId) {
    throw createServiceError('BAD_REQUEST', 'सदस्य ओळख (Application ID) आवश्यक आहे.');
  }

  if (isMysqlActive()) {
    const existing = await mysqlGetApplicationById(appId);
    if (!existing || existing.status !== 'approved') {
      throw createServiceError('NOT_FOUND', 'मंजूर सदस्य नोंद आढळली नाही.');
    }
    const providedPhone10 = normalizePhone10(params.phone);
    const storedPhone10 = normalizePhone10(existing.phone);
    const providedMem = toEnglishDigits(String(params.memberNumber || '').trim()).toUpperCase();
    const storedMem = toEnglishDigits(String(existing.memberNumber || '').trim()).toUpperCase();

    const matchesPhone = Boolean(providedPhone10 && storedPhone10 && providedPhone10 === storedPhone10);
    const matchesMem = Boolean(providedMem && storedMem && providedMem === storedMem);
    if (params.phone || params.memberNumber) {
      if (!matchesPhone && !matchesMem) {
        throw createServiceError('FORBIDDEN', 'सदस्य पडताळणी अयशस्वी झाली. कृपया मोबाईल नंबर किंवा सदस्य क्रमांक तपासा.');
      }
    }
  }

  const existingReqs = await listRequestsForApplication(appId);
  return computeEligibilityFromRecords(existingReqs);
}

export async function verifyMemberByPhoneAndEmail(params: {
  phone: string;
  email: string;
}): Promise<
  | {
      ok: true;
      backend: 'mysql';
      member: Record<string, any>;
      eligibility: MemberChangeEligibility;
      verifyToken: string;
    }
  | {
      ok: false;
      backend: 'mock';
    }
> {
  const cleanPhone = normalizeVerifyPhone(params.phone);
  const cleanEmail = normalizeVerifyEmail(params.email);

  if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
    throw createServiceError('INVALID_INPUT', 'कृपया वैध १० अंकी मोबाईल नंबर प्रविष्ट करा.');
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
    throw createServiceError('INVALID_INPUT', 'कृपया वैध व अचूक ई-मेल आयडी प्रविष्ट करा.');
  }

  if (!isMysqlActive()) {
    return { ok: false, backend: 'mock' };
  }

  await ensureMysqlSchema();
  const pool = getMysqlPool();
  const rawPhone = toEnglishDigits(String(params.phone || '').trim());

  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT \`id\`, \`status\`, \`phone\`, \`email\`, \`member_number\`, \`salutation\`,
            \`full_name\`, \`district\`, \`taluka\`, \`center_name\`, \`address\`, \`photo\`
     FROM \`applications\`
     WHERE \`status\` = 'approved'
       AND (\`phone\` = ? OR \`phone\` = ? OR LOWER(TRIM(\`email\`)) = ?)
     LIMIT 25`,
    [cleanPhone, rawPhone || cleanPhone, cleanEmail]
  );

  const candidates = rows.map((r) => ({
    id: String(r.id || ''),
    status: String(r.status || ''),
    phone: String(r.phone || ''),
    email: String(r.email || ''),
    memberNumber: String(r.member_number || ''),
    salutation: String(r.salutation || ''),
    fullName: String(r.full_name || ''),
    district: String(r.district || ''),
    taluka: String(r.taluka || ''),
    centerName: String(r.center_name || ''),
    address: String(r.address || ''),
    photo: String(r.photo || ''),
  }));

  const match = matchMemberCredentials(candidates, cleanPhone, cleanEmail);
  if (!match.ok) {
    throw createServiceError(match.code, match.message);
  }

  const fullMember = (await mysqlGetApplicationById(match.member.id)) || match.member;
  const existingReqs = await listRequestsForApplication(match.member.id);
  const eligibility = computeEligibilityFromRecords(existingReqs);
  const verifyToken = createMemberVerifyToken({
    applicationId: match.member.id,
    phone: fullMember.phone || cleanPhone,
    email: fullMember.email || cleanEmail,
  });

  return {
    ok: true,
    backend: 'mysql',
    member: fullMember,
    eligibility,
    verifyToken,
  };
}

export async function verifyMemberCredentials(params: {
  applicationId: string;
  phone: string;
  email: string;
}): Promise<{ ok: boolean }> {
  const appId = String(params.applicationId || '').trim();
  const phone10 = normalizePhone10(params.phone);
  const emailInput = String(params.email || '').trim().toLowerCase();

  if (!appId || phone10.length !== 10 || !emailInput) {
    throw createServiceError('CREDENTIAL_MISMATCH', 'मोबाईल नंबर जुळत नाही किंवा ईमेल आयडी जुळत नाही.');
  }

  if (isMysqlActive()) {
    const existing = await mysqlGetApplicationById(appId);
    if (!existing || existing.status !== 'approved') {
      throw createServiceError('NOT_FOUND', 'मंजूर सदस्य नोंद आढळली नाही.');
    }
    const storedPhone10 = normalizePhone10(existing.phone);
    const storedEmail = String(existing.email || '').trim().toLowerCase();

    if (storedPhone10 !== phone10) {
      throw createServiceError('PHONE_MISMATCH', 'मोबाईल नंबर जुळत नाही.');
    }
    if (storedEmail !== emailInput) {
      throw createServiceError('EMAIL_MISMATCH', 'ईमेल आयडी जुळत नाही.');
    }
    return { ok: true };
  }
  return { ok: true };
}

export async function submitMemberChangeRequest(input: {
  applicationId: string;
  verifyToken?: string;
  verifyPhone?: string;
  verifyEmail?: string;
  verifyMemberNumber?: string;
  currentSnapshotFallback?: MemberChangeFields & { memberNumber?: string };
  proposed: MemberChangeFields;
  reason: string;
}): Promise<{
  request: MemberChangeRequestRecord;
  autoApproved: boolean;
  updatedMember: Record<string, any> | null;
  syncedOfficialsCount: number;
}> {
  const applicationId = String(input.applicationId || '').trim();
  if (!applicationId) {
    throw createServiceError('BAD_REQUEST', 'सदस्य ओळख (Application ID) आवश्यक आहे.');
  }

  const reason = cleanAddress(input.reason, 500);
  if (reason.length < 10) {
    throw createServiceError('BAD_REQUEST', 'कृपया माहिती बदलण्याचे स्पष्ट कारण (किमान १० अक्षरे) लिहा.');
  }

  let currentSnapshot: MemberChangeFields;
  let memberNumber = '';
  let applicantName = '';
  let applicantPhone = '';
  let applicantDistrict = '';

  if (isMysqlActive()) {
    const existing = await mysqlGetApplicationById(applicationId);
    if (!existing) {
      throw createServiceError('NOT_FOUND', 'सदस्य नोंद आढळली नाही.');
    }
    if (existing.status !== 'approved') {
      throw createServiceError('INVALID_STATUS', 'ही सुविधा फक्त मंजूर आजीवन सदस्यांसाठीच उपलब्ध आहे.');
    }

    const providedPhone10 = normalizeVerifyPhone(input.verifyPhone);
    const storedPhone10 = normalizeVerifyPhone(existing.phone);
    const providedEmail = normalizeVerifyEmail(input.verifyEmail);
    const storedEmail = normalizeVerifyEmail(existing.email);

    const tokenValid = input.verifyToken
      ? verifyMemberVerifyToken(input.verifyToken, {
          applicationId,
          phone: storedPhone10,
          email: storedEmail,
        })
      : false;

    const matchesPhone = Boolean(providedPhone10 && storedPhone10 && providedPhone10 === storedPhone10);
    const matchesEmail = Boolean(providedEmail && storedEmail && providedEmail === storedEmail);
    if (!tokenValid && (!matchesPhone || !matchesEmail)) {
      if (!matchesPhone && matchesEmail) {
        throw createServiceError('FORBIDDEN', 'मोबाईल नंबर जुळत नाही. कृपया पुन्हा पडताळणी करा.');
      }
      if (matchesPhone && !matchesEmail) {
        throw createServiceError('FORBIDDEN', 'ईमेल आयडी जुळत नाही. कृपया पुन्हा पडताळणी करा.');
      }
      throw createServiceError('FORBIDDEN', 'मोबाईल नंबर किंवा ईमेल आयडी पडताळणी अयशस्वी झाली. कृपया पुन्हा पडताळणी करा.');
    }

    memberNumber = String(existing.memberNumber || '');
    applicantName = `${existing.salutation ? `${existing.salutation} ` : ''}${existing.fullName || ''}`.trim();
    applicantPhone = String(existing.phone || '');
    applicantDistrict = String(existing.district || '');

    currentSnapshot = {
      salutation: String(existing.salutation || ''),
      fullName: String(existing.fullName || ''),
      phone: String(existing.phone || ''),
      email: String(existing.email || ''),
      district: String(existing.district || ''),
      taluka: String(existing.taluka || ''),
      centerName: String(existing.centerName || ''),
      address: String(existing.address || ''),
      photo: String(existing.photo || ''),
    };
  } else {
    const fb = input.currentSnapshotFallback || {};
    memberNumber = cleanStr(input.verifyMemberNumber || fb.memberNumber, 64);
    applicantName = `${fb.salutation ? `${fb.salutation} ` : ''}${fb.fullName || ''}`.trim() || 'सदस्य';
    applicantPhone = cleanStr(input.verifyPhone || fb.phone, 32);
    applicantDistrict = cleanStr(fb.district, 128);
    currentSnapshot = {
      salutation: cleanStr(fb.salutation, 32),
      fullName: cleanStr(fb.fullName, 200),
      phone: cleanStr(fb.phone, 32),
      email: cleanStr(fb.email, 200),
      district: cleanStr(fb.district, 128),
      taluka: cleanStr(fb.taluka, 128),
      centerName: cleanStr(fb.centerName, 200),
      address: cleanAddress(fb.address, 500),
      photo: typeof fb.photo === 'string' && isValidSafePhotoValue(fb.photo) ? fb.photo.trim() : '',
    };
  }

  // Enforce one pending request & 30-day cooldown after last approval
  const existingReqs = await listRequestsForApplication(applicationId);
  const eligibility = computeEligibilityFromRecords(existingReqs);
  if (eligibility.hasPending) {
    throw createServiceError(
      'ALREADY_PENDING',
      'आपली एक माहिती बदल विनंती आधीच अ‍ॅडमिन मंजुरीसाठी प्रलंबित आहे. कृपया ती निकाली निघेपर्यंत प्रतीक्षा करा.'
    );
  }
  if (!eligibility.eligible && eligibility.cooldownDaysRemaining > 0) {
    throw createServiceError(
      'COOLDOWN_ACTIVE',
      `आपली मागील दुरुस्ती नुकतीच मंजूर झाली आहे. पुढील बदल विनंती ${eligibility.cooldownDaysRemaining} दिवसांनंतर करता येईल.`
    );
  }

  const raw = input.proposed || {};
  const proposedChanges: MemberChangeFields = {};

  if (raw.salutation !== undefined) {
    const cleanSal = cleanStr(raw.salutation, 24);
    if (cleanSal && cleanSal !== (currentSnapshot.salutation || '')) {
      if (!ALLOWED_SALUTATIONS.has(cleanSal)) {
        throw createServiceError('BAD_REQUEST', 'कृपया योग्य अभिवादन (श्री/सौ/श्रीमती/डॉ) निवडा.');
      }
      proposedChanges.salutation = cleanSal;
    }
  }

  if (raw.fullName !== undefined) {
    const cleanName = cleanStr(raw.fullName, 180);
    if (cleanName && cleanName !== (currentSnapshot.fullName || '')) {
      if (cleanName.length < 3) {
        throw createServiceError('BAD_REQUEST', 'पूर्ण नाव किमान ३ अक्षरांचे असणे आवश्यक आहे.');
      }
      proposedChanges.fullName = cleanName;
    }
  }

  if (raw.phone !== undefined) {
    const cleanPhone10 = normalizePhone10(raw.phone);
    const oldPhone10 = normalizePhone10(currentSnapshot.phone);
    if (String(raw.phone || '').trim() && cleanPhone10 !== oldPhone10) {
      if (cleanPhone10.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone10)) {
        throw createServiceError('BAD_REQUEST', 'कृपया वैध १० अंकी मोबाईल क्रमांक प्रविष्ट करा.');
      }
      proposedChanges.phone = cleanPhone10;
    }
  }

  if (raw.email !== undefined) {
    const cleanEmail = cleanStr(raw.email, 180).toLowerCase();
    const oldEmail = String(currentSnapshot.email || '').trim().toLowerCase();
    if (cleanEmail !== oldEmail) {
      if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
        throw createServiceError('BAD_REQUEST', 'कृपया वैध ई-मेल पत्ता प्रविष्ट करा.');
      }
      proposedChanges.email = cleanEmail;
    }
  }

  if (raw.district !== undefined) {
    const cleanDist = cleanStr(raw.district, 120);
    if (cleanDist && cleanDist !== (currentSnapshot.district || '')) {
      proposedChanges.district = cleanDist;
    }
  }

  if (raw.taluka !== undefined) {
    const cleanTal = cleanStr(raw.taluka, 120);
    if (cleanTal !== (currentSnapshot.taluka || '')) {
      proposedChanges.taluka = cleanTal;
    }
  }

  if (raw.centerName !== undefined) {
    const cleanCenter = cleanStr(raw.centerName, 180);
    if (cleanCenter !== (currentSnapshot.centerName || '')) {
      proposedChanges.centerName = cleanCenter;
    }
  }

  if (raw.address !== undefined) {
    const cleanAddr = cleanAddress(raw.address, 500);
    if (cleanAddr !== String(currentSnapshot.address || '').trim()) {
      proposedChanges.address = cleanAddr;
    }
  }

  if (raw.photo !== undefined) {
    const cleanPhoto = String(raw.photo || '').trim();
    if (cleanPhoto && cleanPhoto !== String(currentSnapshot.photo || '').trim()) {
      if (!isValidSafePhotoValue(cleanPhoto)) {
        throw createServiceError(
          'BAD_REQUEST',
          'फोटो फॉरमॅट अवैध किंवा आकार मर्यादेपेक्षा जास्त आहे. कृपया क्रॉप केलेला JPG/PNG पासपोर्ट फोटो अपलोड करा.'
        );
      }
      proposedChanges.photo = cleanPhoto;
    }
  }

  if (Object.keys(proposedChanges).length === 0) {
    throw createServiceError(
      'NO_CHANGES',
      'कृपया किमान एक माहिती किंवा नवीन फोटो बदला; कोणताही बदल आढळला नाही.'
    );
  }

  // First time change = auto-approved immediately; Second time or later = pending in Admin panel
  const isFirstTime = eligibility.isFirstTime;

  const nowIso = new Date().toISOString();
  const record: MemberChangeRequestRecord = {
    id: `mcr-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    applicationId,
    memberNumber,
    applicantName,
    applicantPhone,
    applicantDistrict,
    currentSnapshot,
    proposedChanges,
    reason,
    status: isFirstTime ? 'approved' : 'pending',
    reviewedBy: isFirstTime ? AUTO_FIRST_TIME_REVIEWER : '',
    reviewNote: '',
    createdAt: nowIso,
    reviewedAt: isFirstTime ? nowIso : '',
  };

  let updatedMember: Record<string, any> | null = null;
  let syncedOfficialsCount = 0;

  if (isMysqlActive()) {
    await ensureMysqlSchema();
    const pool = getMysqlPool();

    // Prevent accidental duplicate phone conflict before auto-applying 1st-time change
    if (isFirstTime && proposedChanges.phone) {
      const targetPhone10 = normalizePhone10(proposedChanges.phone);
      const oldPhone10 = normalizePhone10(currentSnapshot.phone);
      if (targetPhone10 && targetPhone10 !== oldPhone10) {
        const [dupRows] = await pool.query<RowDataPacket[]>(
          `SELECT \`id\`, \`full_name\` FROM \`applications\`
           WHERE \`status\` = 'approved' AND \`id\` <> ? AND \`phone\` = ? LIMIT 1`,
          [applicationId, targetPhone10]
        );
        if (dupRows.length > 0) {
          throw createServiceError(
            'PHONE_CONFLICT',
            `मोबाईल क्रमांक ${targetPhone10} हा आधीच दुसऱ्या मंजूर सदस्याच्या (${String(dupRows[0].full_name || '')}) नावावर नोंदवलेला आहे.`
          );
        }
      }
    }

    if (isFirstTime) {
      const appPatch: Record<string, any> = {};
      if (proposedChanges.salutation !== undefined) {
        appPatch.salutation = proposedChanges.salutation;
        appPatch.gender = deriveGenderFromSalutation(proposedChanges.salutation);
      }
      if (proposedChanges.fullName !== undefined) appPatch.fullName = proposedChanges.fullName;
      if (proposedChanges.phone !== undefined) appPatch.phone = proposedChanges.phone;
      if (proposedChanges.email !== undefined) appPatch.email = proposedChanges.email;
      if (proposedChanges.district !== undefined) appPatch.district = proposedChanges.district;
      if (proposedChanges.taluka !== undefined) appPatch.taluka = proposedChanges.taluka;
      if (proposedChanges.centerName !== undefined) appPatch.centerName = proposedChanges.centerName;
      if (proposedChanges.address !== undefined) appPatch.address = proposedChanges.address;
      if (proposedChanges.photo !== undefined) appPatch.photo = proposedChanges.photo;

      updatedMember = await mysqlUpdateApplication(applicationId, appPatch);

      // Propagate 1st-time instant update to matching `officials` rows too
      try {
        const oldPhone10 = normalizePhone10(currentSnapshot.phone);
        const oldFullNameNorm = String(currentSnapshot.fullName || '').trim().replace(/\s+/g, ' ').toLowerCase();
        const oldDistrictNorm = String(currentSnapshot.district || '').trim().toLowerCase();

        const [officialRows] = await pool.query<RowDataPacket[]>(
          'SELECT * FROM `officials` WHERE `mobile` <> "" OR `district` = ?',
          [currentSnapshot.district || '']
        );

        for (const off of officialRows) {
          const offPhone10 = normalizePhone10(String(off.mobile || ''));
          const offCombinedName = [off.first_name, off.middle_name, off.last_name]
            .map((s) => String(s || '').trim())
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          const offDist = String(off.district || '').trim().toLowerCase();

          const phoneMatch = Boolean(oldPhone10 && offPhone10 && oldPhone10 === offPhone10);
          const nameDistMatch = Boolean(
            oldFullNameNorm &&
              offCombinedName &&
              oldDistrictNorm &&
              offDist === oldDistrictNorm &&
              offCombinedName === oldFullNameNorm
          );
          if (!phoneMatch && !nameDistMatch) continue;

          const nextSal = proposedChanges.salutation !== undefined ? proposedChanges.salutation : String(off.salutation || 'श्री.');
          const nameParts =
            proposedChanges.fullName !== undefined
              ? splitFullNameParts(proposedChanges.fullName)
              : {
                  firstName: String(off.first_name || ''),
                  middleName: String(off.middle_name || ''),
                  lastName: String(off.last_name || ''),
                };
          const nextDist = proposedChanges.district !== undefined ? proposedChanges.district : String(off.district || '');
          const nextTal = proposedChanges.taluka !== undefined ? proposedChanges.taluka : String(off.taluka || '');
          const nextWork = proposedChanges.centerName !== undefined ? proposedChanges.centerName : String(off.working_place || '');
          const nextMobile = proposedChanges.phone !== undefined ? proposedChanges.phone : String(off.mobile || '');
          const nextPhoto = proposedChanges.photo !== undefined ? proposedChanges.photo : String(off.photo || '');

          await pool.query(
            `UPDATE \`officials\`
             SET \`salutation\` = ?, \`first_name\` = ?, \`middle_name\` = ?, \`last_name\` = ?,
                 \`district\` = ?, \`taluka\` = ?, \`working_place\` = ?, \`mobile\` = ?,
                 \`photo\` = ?, \`updated_at\` = ?
             WHERE \`id\` = ?`,
            [
              nextSal,
              nameParts.firstName,
              nameParts.middleName,
              nameParts.lastName,
              nextDist,
              nextTal,
              nextWork,
              nextMobile,
              nextPhoto,
              nowIso,
              String(off.id),
            ]
          );
          syncedOfficialsCount++;
        }
      } catch (err) {
        console.warn('[MemberChangeRequest] Auto-apply officials sync notice:', err);
      }
    }

    await pool.query(
      `INSERT INTO \`member_change_requests\` (
        \`id\`, \`application_id\`, \`member_number\`, \`applicant_name\`, \`applicant_phone\`,
        \`applicant_district\`, \`current_snapshot_json\`, \`proposed_changes_json\`, \`reason\`,
        \`status\`, \`reviewed_by\`, \`review_note\`, \`created_at\`, \`reviewed_at\`
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?)`,
      [
        record.id,
        record.applicationId,
        record.memberNumber,
        record.applicantName,
        record.applicantPhone,
        record.applicantDistrict,
        JSON.stringify(record.currentSnapshot),
        JSON.stringify(record.proposedChanges),
        record.reason,
        record.status,
        record.reviewedBy,
        record.createdAt,
        record.reviewedAt,
      ]
    );
  } else {
    memoryRequests.unshift(record);
    if (isFirstTime) {
      updatedMember = {
        id: applicationId,
        memberNumber,
        ...currentSnapshot,
        ...proposedChanges,
        ...(proposedChanges.salutation ? { gender: deriveGenderFromSalutation(proposedChanges.salutation) } : {}),
        status: 'approved',
        updatedAt: nowIso,
      };
    }
  }

  return {
    request: record,
    autoApproved: isFirstTime,
    updatedMember,
    syncedOfficialsCount,
  };
}

export async function listAllMemberChangeRequests(): Promise<{
  requests: MemberChangeRequestRecord[];
  counts: { total: number; pending: number; approved: number; rejected: number };
}> {
  let requests: MemberChangeRequestRecord[];

  // Strictly exclude 1st-time auto-approved self-corrections so only 2nd+ requests
  // routed for Admin review appear in the Admin Panel.
  if (isMysqlActive()) {
    await ensureMysqlSchema();
    const pool = getMysqlPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM `member_change_requests` WHERE COALESCE(`reviewed_by`, \'\') <> ? ORDER BY `created_at` DESC LIMIT 500',
      [AUTO_FIRST_TIME_REVIEWER]
    );
    requests = rows.map(mapRequestRow);
  } else {
    requests = memoryRequests
      .filter((r) => r.reviewedBy !== AUTO_FIRST_TIME_REVIEWER)
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  let pending = 0;
  let approved = 0;
  let rejected = 0;
  for (const r of requests) {
    if (r.status === 'pending') pending++;
    else if (r.status === 'approved') approved++;
    else if (r.status === 'rejected') rejected++;
  }

  return {
    requests,
    counts: {
      total: requests.length,
      pending,
      approved,
      rejected,
    },
  };
}

async function getMemberChangeRequestById(id: string): Promise<MemberChangeRequestRecord | null> {
  const cleanId = String(id || '').trim();
  if (!cleanId) return null;

  if (isMysqlActive()) {
    await ensureMysqlSchema();
    const pool = getMysqlPool();
    const [rows] = await pool.query<RowDataPacket[]>(
      'SELECT * FROM `member_change_requests` WHERE `id` = ? LIMIT 1',
      [cleanId]
    );
    return rows.length ? mapRequestRow(rows[0]) : null;
  }

  return memoryRequests.find((r) => r.id === cleanId) || null;
}

export async function approveMemberChangeRequest(params: {
  id: string;
  reviewedBy: string;
  reviewNote?: string;
  isSuperAdmin: boolean;
}): Promise<{
  request: MemberChangeRequestRecord;
  updatedMember: Record<string, any> | null;
  syncedOfficialsCount: number;
  syncedLeadersCount: number;
}> {
  const reqRecord = await getMemberChangeRequestById(params.id);
  if (!reqRecord) {
    throw createServiceError('NOT_FOUND', 'ही माहिती बदल विनंती आढळली नाही.');
  }
  if (reqRecord.status !== 'pending') {
    throw createServiceError('ALREADY_PROCESSED', 'ही विनंती यापूर्वीच निकाली काढण्यात आली आहे.');
  }

  const nowIso = new Date().toISOString();
  const cleanReviewer = cleanStr(params.reviewedBy || 'admin', 190);
  const cleanNote = cleanAddress(params.reviewNote || '', 300);
  const proposed = reqRecord.proposedChanges || {};

  let updatedMember: Record<string, any> | null = null;
  let syncedOfficialsCount = 0;
  let syncedLeadersCount = 0;

  if (isMysqlActive()) {
    await ensureMysqlSchema();
    const pool = getMysqlPool();
    const existingApp = await mysqlGetApplicationById(reqRecord.applicationId);
    if (!existingApp) {
      throw createServiceError('NOT_FOUND', 'या विनंतीशी संबंधित सदस्य नोंद डेटाबेसमध्ये आढळली नाही.');
    }

    // Prevent accidental duplicate phone conflict with another approved member
    if (proposed.phone) {
      const targetPhone10 = normalizePhone10(proposed.phone);
      const oldPhone10 = normalizePhone10(existingApp.phone);
      if (targetPhone10 && targetPhone10 !== oldPhone10) {
        const [dupRows] = await pool.query<RowDataPacket[]>(
          `SELECT \`id\`, \`full_name\`, \`member_number\` FROM \`applications\`
           WHERE \`status\` = 'approved' AND \`id\` <> ? AND \`phone\` = ? LIMIT 1`,
          [existingApp.id, targetPhone10]
        );
        if (dupRows.length > 0) {
          throw createServiceError(
            'PHONE_CONFLICT',
            `मोबाईल क्रमांक ${targetPhone10} हा आधीच दुसऱ्या मंजूर सदस्याच्या (${String(dupRows[0].full_name || '')}) नावावर नोंदवलेला आहे.`
          );
        }
      }
    }

    const appPatch: Record<string, any> = {};
    if (proposed.salutation !== undefined) {
      appPatch.salutation = proposed.salutation;
      appPatch.gender = deriveGenderFromSalutation(proposed.salutation);
    }
    if (proposed.fullName !== undefined) appPatch.fullName = proposed.fullName;
    if (proposed.phone !== undefined) appPatch.phone = proposed.phone;
    if (proposed.email !== undefined) appPatch.email = proposed.email;
    if (proposed.district !== undefined) appPatch.district = proposed.district;
    if (proposed.taluka !== undefined) appPatch.taluka = proposed.taluka;
    if (proposed.centerName !== undefined) appPatch.centerName = proposed.centerName;
    if (proposed.address !== undefined) appPatch.address = proposed.address;
    if (proposed.photo !== undefined) appPatch.photo = proposed.photo;

    updatedMember = await mysqlUpdateApplication(existingApp.id, appPatch);

    // Propagate updated member profile to matching `officials` rows (District/Taluka office bearers)
    try {
      const oldPhone10 = normalizePhone10(existingApp.phone);
      const oldFullNameNorm = String(existingApp.fullName || '').trim().replace(/\s+/g, ' ').toLowerCase();
      const oldDistrictNorm = String(existingApp.district || '').trim().toLowerCase();

      const [officialRows] = await pool.query<RowDataPacket[]>(
        'SELECT * FROM `officials` WHERE `mobile` <> "" OR `district` = ?',
        [existingApp.district || '']
      );

      for (const off of officialRows) {
        const offPhone10 = normalizePhone10(String(off.mobile || ''));
        const offCombinedName = [off.first_name, off.middle_name, off.last_name]
          .map((s) => String(s || '').trim())
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        const offDist = String(off.district || '').trim().toLowerCase();

        const phoneMatch = Boolean(oldPhone10 && offPhone10 && oldPhone10 === offPhone10);
        const nameDistMatch = Boolean(
          oldFullNameNorm &&
            offCombinedName &&
            oldDistrictNorm &&
            offDist === oldDistrictNorm &&
            offCombinedName === oldFullNameNorm
        );

        if (!phoneMatch && !nameDistMatch) continue;

        const nextSal = proposed.salutation !== undefined ? proposed.salutation : String(off.salutation || 'श्री.');
        const nameParts =
          proposed.fullName !== undefined
            ? splitFullNameParts(proposed.fullName)
            : {
                firstName: String(off.first_name || ''),
                middleName: String(off.middle_name || ''),
                lastName: String(off.last_name || ''),
              };
        const nextDist = proposed.district !== undefined ? proposed.district : String(off.district || '');
        const nextTal = proposed.taluka !== undefined ? proposed.taluka : String(off.taluka || '');
        const nextWork = proposed.centerName !== undefined ? proposed.centerName : String(off.working_place || '');
        const nextMobile = proposed.phone !== undefined ? proposed.phone : String(off.mobile || '');
        const nextPhoto = proposed.photo !== undefined ? proposed.photo : String(off.photo || '');

        await pool.query(
          `UPDATE \`officials\`
           SET \`salutation\` = ?, \`first_name\` = ?, \`middle_name\` = ?, \`last_name\` = ?,
               \`district\` = ?, \`taluka\` = ?, \`working_place\` = ?, \`mobile\` = ?,
               \`photo\` = ?, \`updated_at\` = ?
           WHERE \`id\` = ?`,
          [
            nextSal,
            nameParts.firstName,
            nameParts.middleName,
            nameParts.lastName,
            nextDist,
            nextTal,
            nextWork,
            nextMobile,
            nextPhoto,
            nowIso,
            String(off.id),
          ]
        );
        syncedOfficialsCount++;
      }
    } catch (err) {
      console.warn('[MemberChangeRequest] Officials sync notice:', err);
    }

    // Strictly ONLY Super Admin approvals propagate into the live `leaders` table
    // (preserving the Sub-Admin leadership sandbox restriction).
    if (params.isSuperAdmin) {
      try {
        const oldPhone10 = normalizePhone10(existingApp.phone);
        if (oldPhone10.length === 10) {
          const [leaderRows] = await pool.query<RowDataPacket[]>(
            'SELECT * FROM `leaders` WHERE `phone` <> ""'
          );
          for (const ldr of leaderRows) {
            const ldrPhone10 = normalizePhone10(String(ldr.phone || ''));
            if (ldrPhone10 !== oldPhone10) continue;

            const nextLeaderName =
              proposed.fullName !== undefined || proposed.salutation !== undefined
                ? `${proposed.salutation ?? existingApp.salutation ?? ''} ${proposed.fullName ?? existingApp.fullName ?? ''}`.trim()
                : String(ldr.name || '');
            const nextLeaderPhone = proposed.phone !== undefined ? proposed.phone : String(ldr.phone || '');
            const nextLeaderEmail = proposed.email !== undefined ? proposed.email : String(ldr.email || '');
            const nextLeaderPhoto = proposed.photo !== undefined ? proposed.photo : String(ldr.photo || '');

            await pool.query(
              `UPDATE \`leaders\`
               SET \`name\` = ?, \`phone\` = ?, \`email\` = ?, \`photo\` = ?, \`updated_at\` = ?
               WHERE \`id\` = ?`,
              [
                nextLeaderName,
                nextLeaderPhone,
                nextLeaderEmail,
                nextLeaderPhoto,
                nowIso,
                String(ldr.id),
              ]
            );
            syncedLeadersCount++;
          }
        }
      } catch (err) {
        console.warn('[MemberChangeRequest] Leaders sync notice:', err);
      }
    }

    await pool.query(
      `UPDATE \`member_change_requests\`
       SET \`status\` = 'approved', \`reviewed_by\` = ?, \`review_note\` = ?, \`reviewed_at\` = ?
       WHERE \`id\` = ?`,
      [cleanReviewer, cleanNote, nowIso, reqRecord.id]
    );
  } else {
    const idx = memoryRequests.findIndex((r) => r.id === reqRecord.id);
    if (idx >= 0) {
      memoryRequests[idx] = {
        ...memoryRequests[idx],
        status: 'approved',
        reviewedBy: cleanReviewer,
        reviewNote: cleanNote,
        reviewedAt: nowIso,
      };
    }
    updatedMember = {
      id: reqRecord.applicationId,
      ...reqRecord.currentSnapshot,
      ...proposed,
      ...(proposed.salutation ? { gender: deriveGenderFromSalutation(proposed.salutation) } : {}),
      updatedAt: nowIso,
    };
  }

  const updatedReq: MemberChangeRequestRecord = {
    ...reqRecord,
    status: 'approved',
    reviewedBy: cleanReviewer,
    reviewNote: cleanNote,
    reviewedAt: nowIso,
  };

  return {
    request: updatedReq,
    updatedMember,
    syncedOfficialsCount,
    syncedLeadersCount,
  };
}

export async function rejectMemberChangeRequest(params: {
  id: string;
  reviewedBy: string;
  reviewNote?: string;
}): Promise<MemberChangeRequestRecord> {
  const reqRecord = await getMemberChangeRequestById(params.id);
  if (!reqRecord) {
    throw createServiceError('NOT_FOUND', 'ही माहिती बदल विनंती आढळली नाही.');
  }
  if (reqRecord.status !== 'pending') {
    throw createServiceError('ALREADY_PROCESSED', 'ही विनंती यापूर्वीच निकाली काढण्यात आली आहे.');
  }

  const nowIso = new Date().toISOString();
  const cleanReviewer = cleanStr(params.reviewedBy || 'admin', 190);
  const cleanNote = cleanAddress(params.reviewNote || '', 300);

  if (isMysqlActive()) {
    await ensureMysqlSchema();
    const pool = getMysqlPool();
    await pool.query(
      `UPDATE \`member_change_requests\`
       SET \`status\` = 'rejected', \`reviewed_by\` = ?, \`review_note\` = ?, \`reviewed_at\` = ?
       WHERE \`id\` = ?`,
      [cleanReviewer, cleanNote, nowIso, reqRecord.id]
    );
  } else {
    const idx = memoryRequests.findIndex((r) => r.id === reqRecord.id);
    if (idx >= 0) {
      memoryRequests[idx] = {
        ...memoryRequests[idx],
        status: 'rejected',
        reviewedBy: cleanReviewer,
        reviewNote: cleanNote,
        reviewedAt: nowIso,
      };
    }
  }

  return {
    ...reqRecord,
    status: 'rejected',
    reviewedBy: cleanReviewer,
    reviewNote: cleanNote,
    reviewedAt: nowIso,
  };
}
