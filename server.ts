import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import nodemailer from 'nodemailer';
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import fs from 'fs';
import path from 'path';
import dns from 'dns/promises';
import { isPrivateOrReservedIpAddress, isSafeExternalImageProxyUrl } from './src/utils/pdfImageSafety';
type Firestore = any;
import { formatSequentialMemberNumber, normalizeOfficialCadre } from './src/data/mahasanghData';
import {
  DEFAULT_COUNTER_BASELINE,
  computeNextSafeSeq,
  buildSequentialMemberNumber,
} from './src/utils/memberNumberAllocator';
import { computeNextVisitorStats } from './src/utils/visitorCounter';
import { applyRouteSeoToHtml, FOUNDER_PROFILE_ALIASES } from './src/utils/seoProfileHtml';
import { ensureMysqlSchema, isMysqlActive, isMysqlConfigured, runMysqlSchemaAuditAndHeal } from './src/db/mysqlPool';
import {
  mysqlListApplications,
  mysqlListApplicationsAdminLite,
  mysqlGetApplicationPhotosByIds,
  mysqlListApprovedApplicationsWithPhotosByDistricts,
  mysqlListApprovedDirectory,
  mysqlListMissingCenterApplications,
  mysqlSubmitOneTimeCenterUpdate,
  mysqlCountApprovedMembers,
  mysqlGetApplicationById,
  mysqlUpsertApplication,
  mysqlUpdateApplication,
  mysqlTrackApplication,
  mysqlFindExistingApplication,
  mysqlFindApplicationForPayment,
  mysqlApproveApplicationAtomic,
  mysqlGetMemberCounter,
  mysqlAllocateNextMemberNumber,
  mysqlSyncMemberCounter,
  mysqlRejectApplication,
  mysqlDeleteApplication,
  mysqlResequenceApproved,
  mysqlResetMemberCounter,
  mysqlPurgeGhostApplications,
  mysqlMarkEmailSent,
  mysqlListNews,
  mysqlSaveNews,
  mysqlDeleteNews,
  mysqlListLatestBanners,
  mysqlSaveLatestBanner,
  mysqlDeleteLatestBanner,
  mysqlListGovOrders,
  mysqlSaveGovOrder,
  mysqlDeleteGovOrder,
  mysqlGetGovOrderSections,
  mysqlSaveGovOrderSections,
  mysqlListContacts,
  mysqlSaveContact,
  mysqlUpdateContactReadStatus,
  mysqlMarkAllContactsRead,
  mysqlDeleteContact,
  mysqlListWebsiteFeedback,
  mysqlSaveWebsiteFeedback,
  mysqlDeleteWebsiteFeedback,
  mysqlListSubAdmins,
  mysqlSaveSubAdmin,
  mysqlUpdateSubAdminPassword,
  mysqlTouchSubAdminLastLogin,
  mysqlDeleteSubAdmin,
  mysqlGetAdminAuth,
  mysqlUpdateAdminAuth,
  mysqlRecordOrReadVisit,
  mysqlListLeaders,
  mysqlSaveLeaders,
  mysqlGetLeadershipVersion,
  mysqlListOfficials,
  mysqlSaveOfficial,
  mysqlDeleteOfficial,
  mysqlListDistrictPasswords,
  mysqlListDistrictPasswordStatuses,
  mysqlSetDistrictPassword,
  mysqlListAppointedPosts,
  mysqlSetAppointedPosts,
  mysqlGetPresidentPassword,
  mysqlIsPresidentPasswordDefault,
  mysqlSetPresidentPassword,
  mysqlGetSystemSetting,
  mysqlSaveSystemSetting,
  mysqlListLetterpadEntries,
  mysqlCreateLetterpadEntry,
  mysqlUpdateLetterpadEntry,
  mysqlFindApprovedMemberSummaryByPhone,
  mysqlGetMemberPinRecord,
  mysqlSaveMemberPin,
  mysqlRecordMemberLoginSuccess,
  mysqlRecordMemberPinAttempt,
  mysqlSaveMemberResetOtp,
  mysqlGetDistrictPinLoginStats,
  mysqlGetKendraSetup,
  mysqlSaveKendraSetup,
  mysqlGetKendraDiary,
  mysqlListKendraDiaries,
  mysqlSaveKendraDiary,
  ApprovedMemberAuthSummary,
  MemberPinRecord,
} from './src/db/mysqlRepository';
import { computeDistrictPinLoginStats } from './src/utils/memberPinStats';
import {
  normalizeMemberPhone10,
  normalizeFourDigitPin,
  isValidFourDigitPinFormat,
  normalizeSixDigitOtp,
  isRealMemberAuthEmail,
  maskEmailForDisplay,
  MemberPortalProfile,
} from './src/utils/memberAuth';
import {
  isValidMediaAssetId,
  mysqlSaveMediaAsset,
  mysqlGetMediaAssetById,
  mysqlAuditCloudinaryReferences,
  mysqlMigrateCloudinaryBatch,
} from './src/db/mysqlMediaRepository';
import {
  QUICK_PIN_SETTING_KEY,
  PresidentQuickPinStore,
  createEmptyQuickPinStore,
  normalizeQuickPinStore,
  isValidFourDigitPin,
  enrollTrustedPresidentDevice,
  checkTrustedDeviceStatus,
  verifyTrustedDeviceQuickPin,
  sanitizeDevicesForClient,
  revokeTrustedDevices,
  invalidateAllDevicesOnPasswordChange,
} from './src/utils/presidentQuickPin';
import {
  WebsiteFeedbackRecord,
  PollPopupConfig,
  POLL_CONFIG_SETTING_KEY,
  createDefaultPollPopupConfig,
  sanitizePollPopupConfig,
  validateAndNormalizeFeedbackInput,
  computeFeedbackSummary,
} from './src/utils/feedbackAnalytics';
import {
  AppointedPostItem,
  SUPER_ADMIN_PASSWORD,
  MASTER_DEV_ADMIN_PASSWORD,
  DEFAULT_DISTRICT_PASSWORD,
  formatAppointedPostWithTaluka,
} from './src/data/rkMaharashtraData';
import {
  APPOINTMENT_LETTER_TEMPLATE_SETTING_KEY,
  APPOINTMENT_LETTER_EMAIL_OVERRIDES_KEY,
  APPOINTMENT_LETTER_EMAIL_LOGS_KEY,
  AppointmentLetterTemplateConfig,
  DEFAULT_APPOINTMENT_LETTER_TEMPLATE,
  sanitizeAppointmentLetterTemplate,
  formatOfficialFullName,
} from './src/utils/appointmentLetterTemplate';
import {
  IT_WING_SYSTEM_SETTING_KEY,
  ItWingRegistration,
  cleanItWingText,
  normalizeItWingList,
  validateItWingSubmission,
} from './src/utils/itWing';
import {
  hashPassword,
  verifyPassword,
  getSessionSecret,
  signSessionToken,
  extractRequestSession,
  setSessionCookie,
  clearSessionCookie,
  signPaymentProof,
  verifyPaymentProof,
  ADMIN_PERSISTENT_TTL_MS,
  ADMIN_PERSISTENT_MAX_AGE_SECONDS,
  SessionPayload,
  SessionRole,
} from './src/utils/serverAuth';
import {
  collectActiveWebsiteAndDatabaseBackup,
  createAndSaveBackupSnapshot,
  listBackupSnapshots,
  readBackupSnapshotBuffer,
  deleteBackupSnapshot,
  parseAndValidateBackupPayload,
  restoreWebsiteAndDatabaseBackup,
} from './src/db/backupRestoreService';
import {
  loadWhatsAppConfig,
  saveWhatsAppConfig,
  sanitizeWhatsAppConfig,
  loadWhatsAppBroadcastLogs,
  normalizeIndianWhatsAppNumber,
  formatPresidentWhatsAppMessage,
  sendSingleWhatsAppMessage,
  runWhatsAppBroadcastCampaign,
} from './src/utils/whatsappService';
import {
  matchRazorpayPaymentsWithPendingApps,
  RazorpayApiPaymentLike,
} from './src/utils/razorpaySyncMatcher';
import {
  getVapidPublicKey,
  upsertPushSubscription,
  removePushSubscription,
  getPublicPushNotifications,
  getPushStats,
  sendPushBroadcast,
} from './src/utils/webPushService';
import {
  getMemberChangeEligibility,
  verifyMemberByPhoneAndEmail,
  submitMemberChangeRequest,
  listAllMemberChangeRequests,
  approveMemberChangeRequest,
  rejectMemberChangeRequest,
} from './src/utils/memberChangeRequestService';
import {
  VipStoredRecord,
  VIP_SYSTEM_SETTING_KEY,
  cleanVipText,
  normalizeVipPhone10,
  toVipPublicProfile,
  validateVipPasswordStrength,
  normalizeVipRecordList,
  sortVipRecordsForDisplay,
} from './src/utils/vipAuth';

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;

// Config store for Razorpay credentials (ignored from git)
const CONFIG_FILE = path.resolve(process.cwd(), 'razorpay-config.json');

interface RazorpayConfig {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
  enabled: boolean;
}

// =========================================================================
// Persistent storage uses HostKarle MySQL (or Mock store in AI Studio Preview)
// =========================================================================
function getServerFirestore(_allowWhenMysqlActive = false): null {
  return null;
}

function loadRazorpayConfig(): RazorpayConfig {
  let fileCfg: Partial<RazorpayConfig> = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      fileCfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
    }
  } catch (e) {
    console.warn('Could not load razorpay-config.json:', e);
  }

  const keyId = (fileCfg.keyId || process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (fileCfg.keySecret || process.env.RAZORPAY_KEY_SECRET || '').trim();
  const webhookSecret = (fileCfg.webhookSecret || process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  const enabled =
    typeof fileCfg.enabled === 'boolean'
      ? fileCfg.enabled
      : Boolean(keyId && keySecret);

  return { keyId, keySecret, webhookSecret, enabled };
}

function saveRazorpayConfig(config: RazorpayConfig): void {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');
  } catch (e) {
    console.error('Error saving razorpay-config.json:', e);
  }
}

function getRazorpayInstance(): { instance: Razorpay | null; config: RazorpayConfig } {
  const config = loadRazorpayConfig();
  if (!config.keyId || !config.keySecret) {
    return { instance: null, config };
  }
  const instance = new Razorpay({
    key_id: config.keyId,
    key_secret: config.keySecret
  });
  return { instance, config };
}

// =========================================================================
// SMTP Email Configuration & Membership ID Card Delivery (Nodemailer)
// =========================================================================
const EMAIL_CONFIG_FILE = path.resolve(process.cwd(), 'email-config.json');

interface EmailConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
  enabled: boolean;
  brevoApiKey?: string;
  resendApiKey?: string;
}

function loadEmailConfig(): EmailConfig {
  let fileCfg: Partial<EmailConfig> & Record<string, any> = {};
  try {
    if (fs.existsSync(EMAIL_CONFIG_FILE)) {
      fileCfg = JSON.parse(fs.readFileSync(EMAIL_CONFIG_FILE, 'utf-8'));
    }
  } catch (e) {
    console.warn('Could not load email-config.json:', e);
  }

  const host = String(fileCfg.host || process.env.SMTP_HOST || 'mail.mahasangh.in').trim();
  const portRaw = Number(fileCfg.port || process.env.SMTP_PORT || 465);
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 465;
  const user = String(
    fileCfg.user ||
      process.env.SMTP_USER ||
      (fileCfg as any).contactMailbox?.user ||
      'contact@mahasangh.in'
  ).trim();
  const pass = String(
    fileCfg.pass ||
      process.env.SMTP_PASS ||
      (fileCfg as any).contactMailbox?.pass ||
      'Nashik@2026'
  ).trim();
  const from = String(
    fileCfg.from ||
      process.env.SMTP_FROM ||
      user ||
      'contact@mahasangh.in'
  ).trim();
  const brevoApiKey = String(
    process.env.BREVO_API_KEY ||
      fileCfg.brevoApiKey ||
      fileCfg.BREVO_API_KEY ||
      ''
  ).trim();
  const resendApiKey = String(
    process.env.RESEND_API_KEY ||
      fileCfg.resendApiKey ||
      fileCfg.RESEND_API_KEY ||
      ''
  ).trim();
  const enabled = Boolean(brevoApiKey || resendApiKey || (host && user && pass));

  return { host, port, user, pass, from, enabled, brevoApiKey, resendApiKey };
}

interface ContactMailboxConfig {
  host: string;
  imapPort: number;
  smtpPort: number;
  user: string;
  pass: string;
}

function loadContactMailboxConfig(): ContactMailboxConfig {
  let fileCfg: Record<string, any> = {};
  try {
    if (fs.existsSync(EMAIL_CONFIG_FILE)) {
      fileCfg = JSON.parse(fs.readFileSync(EMAIL_CONFIG_FILE, 'utf-8'));
    }
  } catch (e) {
    console.warn('Could not load email-config.json for contact mailbox:', e);
  }

  const nested = (fileCfg.contactMailbox && typeof fileCfg.contactMailbox === 'object')
    ? fileCfg.contactMailbox
    : {};

  const rawHost = String(
    nested.host ||
      fileCfg.contactHost ||
      process.env.CONTACT_MAIL_HOST ||
      'mail.mahasangh.in'
  ).trim();
  const host =
    !rawHost || rawHost.toLowerCase() === 'mail.savezpschools.in'
      ? 'mail.mahasangh.in'
      : rawHost;
  const imapPortRaw = Number(
    nested.imapPort ||
      fileCfg.contactImapPort ||
      process.env.CONTACT_MAIL_IMAP_PORT ||
      993
  );
  const smtpPortRaw = Number(
    nested.smtpPort ||
      fileCfg.contactSmtpPort ||
      process.env.CONTACT_MAIL_SMTP_PORT ||
      465
  );
  const user = String(
    nested.user ||
      fileCfg.contactUser ||
      process.env.CONTACT_MAIL_USER ||
      'contact@mahasangh.in'
  ).trim();
  const pass = String(
    nested.pass ||
      fileCfg.contactPass ||
      process.env.CONTACT_MAIL_PASS ||
      'Nashik@2026'
  );

  return {
    host,
    imapPort: Number.isFinite(imapPortRaw) && imapPortRaw > 0 ? imapPortRaw : 993,
    smtpPort: Number.isFinite(smtpPortRaw) && smtpPortRaw > 0 ? smtpPortRaw : 465,
    user,
    pass,
  };
}

function getContactMailHostCandidates(primaryHost: string): string[] {
  const candidates = [primaryHost, 'mail.mahasangh.in', 'panel.hostkarle.in']
    .map((h) => String(h || '').trim())
    .filter(Boolean);
  return Array.from(new Set(candidates));
}

function createContactImapClient(cfg: ContactMailboxConfig, hostOverride?: string): ImapFlow {
  return new ImapFlow({
    host: hostOverride || cfg.host,
    port: cfg.imapPort,
    secure: cfg.imapPort === 993,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
    logger: false,
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

async function connectContactImapWithFallback(
  cfg: ContactMailboxConfig
): Promise<{ client: ImapFlow; activeHost: string }> {
  const hosts = getContactMailHostCandidates(cfg.host);
  let lastErr: any = null;
  for (const hostCandidate of hosts) {
    const client = createContactImapClient(cfg, hostCandidate);
    try {
      await client.connect();
      return { client, activeHost: hostCandidate };
    } catch (err: any) {
      lastErr = err;
      await client.logout().catch(() => {});
      const errCode = String(err?.code || '').toUpperCase();
      const errMsg = String(err?.message || '');
      const isDnsOrNetworkHostErr =
        errCode === 'ENOTFOUND' ||
        errCode === 'EAI_AGAIN' ||
        errCode === 'ECONNREFUSED' ||
        /ENOTFOUND|getaddrinfo/i.test(errMsg);
      if (!isDnsOrNetworkHostErr) {
        throw err;
      }
    }
  }
  throw lastErr || new Error('IMAP connection failed');
}

function isRealMemberEmail(email?: string): boolean {
  if (!email) return false;
  const clean = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return false;
  if (/^\d{10}@mahasangh\.in$/i.test(clean)) return false;
  return true;
}

function escapeEmailHtml(val?: string): string {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildMembershipEmailHtml(params: {
  salutation?: string;
  fullName: string;
  memberNumber: string;
  applicationNumber?: string;
  district?: string;
  professional?: string;
  paymentId?: string;
  trackUrl: string;
}): string {
  const fullTitle = `${params.salutation ? params.salutation + ' ' : ''}${params.fullName}`.trim();
  return `
  <div style="font-family: 'Noto Sans Devanagari', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 620px; margin: 0 auto; background: #f8fafc; padding: 20px 10px; color: #0f172a;">
    <div style="background: #ffffff; border: 2px solid #193568; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.08);">
      
      <!-- Official Header -->
      <div style="background: linear-gradient(135deg, #0b1e33 0%, #193568 100%); padding: 22px 18px; text-align: center; border-bottom: 4px solid #df6b16; color: #ffffff;">
        <div style="font-size: 13px; font-weight: 700; color: #fde047; letter-spacing: 0.8px; text-transform: uppercase;">महाराष्ट्र राज्य</div>
        <div style="font-size: 21px; font-weight: 900; margin: 5px 0; line-height: 1.3;">केंद्रप्रमुख व अधिकारी महासंघ</div>
        <div style="font-size: 11px; color: #cbd5e1;">नोंदणी क्र. श्रमिक संघ – महा/एनएसके/एन/2427 | मुख्य कार्यालय: नाशिक</div>
      </div>

      <!-- Main Body Content -->
      <div style="padding: 24px 20px; line-height: 1.7; font-size: 14.5px;">
        
        <p style="margin: 0 0 14px 0; font-size: 16.5px; font-weight: 800; color: #193568;">
          सप्रेम नमस्कार ${escapeEmailHtml(fullTitle)},
        </p>

        <!-- Congratulations Banner -->
        <div style="background: linear-gradient(to right, #ecfdf5, #f0fdf4); border: 1.5px solid #86efac; border-radius: 12px; padding: 15px 18px; margin-bottom: 20px;">
          <div style="font-size: 16px; font-weight: 800; color: #166534; margin-bottom: 4px;">
            🎉 हार्दिक अभिनंदन! आपले सदस्यत्व यशस्वीरीत्या मंजूर झाले आहे.
          </div>
          <p style="margin: 0; color: #14532d; font-size: 13.5px;">
            महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाच्या अधिकृत परिवारात आपले मनःपूर्वक स्वागत! आपले आजीवन सदस्यत्व सक्रिय करण्यात आले असून आपला अधिकृत सदस्य क्रमांक खालीलप्रमाणे आहे:
          </p>
        </div>

        <!-- Official Member Details Table -->
        <div style="background: #ffffff; border: 2px solid #e2e8f0; border-radius: 12px; padding: 16px 18px; margin-bottom: 20px;">
          <div style="font-size: 12.5px; font-weight: 800; color: #0b1e33; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 10px; border-bottom: 1.5px solid #f1f5f9; padding-bottom: 6px;">
            📋 अधिकृत सदस्यत्व तपशील
          </div>

          <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
            <tr style="border-bottom: 1px dashed #e2e8f0;">
              <td style="padding: 9px 0; color: #475569; width: 44%;"><strong>सदस्य क्रमांक (Member ID):</strong></td>
              <td style="padding: 9px 0; color: #193568; font-weight: 900; font-family: monospace; font-size: 17px; letter-spacing: 0.5px;">
                ${escapeEmailHtml(params.memberNumber)}
              </td>
            </tr>
            ${params.applicationNumber ? `
            <tr style="border-bottom: 1px dashed #e2e8f0;">
              <td style="padding: 7px 0; color: #475569;"><strong>अर्ज क्रमांक:</strong></td>
              <td style="padding: 7px 0; color: #0f172a; font-family: monospace;">${escapeEmailHtml(params.applicationNumber)}</td>
            </tr>` : ''}
            ${params.professional ? `
            <tr style="border-bottom: 1px dashed #e2e8f0;">
              <td style="padding: 7px 0; color: #475569;"><strong>पद / संवर्ग:</strong></td>
              <td style="padding: 7px 0; color: #0f172a;">${escapeEmailHtml(normalizeOfficialCadre(params.professional))}</td>
            </tr>` : ''}
            ${params.district ? `
            <tr style="border-bottom: 1px dashed #e2e8f0;">
              <td style="padding: 7px 0; color: #475569;"><strong>कार्यक्षेत्र (जिल्हा):</strong></td>
              <td style="padding: 7px 0; color: #0f172a;">${escapeEmailHtml(params.district)}</td>
            </tr>` : ''}
            ${params.paymentId ? `
            <tr style="border-bottom: 1px dashed #e2e8f0;">
              <td style="padding: 7px 0; color: #475569;"><strong>पेमेंट संदर्भ क्रमांक:</strong></td>
              <td style="padding: 7px 0; color: #0f172a; font-family: monospace;">${escapeEmailHtml(params.paymentId)}</td>
            </tr>` : ''}
            <tr>
              <td style="padding: 7px 0; color: #475569;"><strong>सदस्यत्व स्वरूप:</strong></td>
              <td style="padding: 7px 0; color: #166534; font-weight: 700;">आजीवन सदस्य (Life Member)</td>
            </tr>
          </table>
        </div>

        <!-- Online Tracking & ID Card Info (Direct Portal Download without file attachments) -->
        <div style="background: #fff7ed; border-left: 4px solid #df6b16; padding: 14px 16px; border-radius: 8px; margin-bottom: 22px; font-size: 13.5px; color: #7c2d12;">
          💡 <strong>अधिकृत आय-कार्ड व प्रमाणपत्र माहिती:</strong><br>
          आपण कधीही <a href="https://mahasangh.in" style="color: #c2410c; font-weight: 800; text-decoration: underline;">mahasangh.in</a> या महासंघाच्या अधिकृत संकेतस्थळावर जाऊन <strong>"अर्जाची स्थिती / आय-कार्ड"</strong> पर्यायातून आपला मोबाईल क्रमांक किंवा वरील सदस्य क्रमांक टाकून आपले अधिकृत ओळखपत्र (ID Card) डिजिटल स्वरूपात पाहू व डाऊनलोड करू शकता.
        </div>

        <!-- Action Button -->
        <div style="text-align: center; margin: 22px 0 16px 0;">
          <a href="${escapeEmailHtml(params.trackUrl)}" target="_blank" rel="noopener noreferrer" style="display: inline-block; background: #193568; color: #ffffff; text-decoration: none; font-weight: 800; font-size: 14px; padding: 13px 26px; border-radius: 8px; box-shadow: 0 4px 12px rgba(25, 53, 104, 0.25);">
            mahasangh.in वर अर्जाची स्थिती व आय-कार्ड तपासा →
          </a>
        </div>

        <p style="font-size: 12.5px; color: #64748b; margin: 16px 0 0 0; border-top: 1px solid #f1f5f9; padding-top: 14px;">
          कोणतीही अडचण किंवा चौकशी असल्यास आपण थेट <strong>contact@mahasangh.in</strong> या मेलवर संपर्क साधू शकता.
        </p>
      </div>

      <!-- Footer -->
      <div style="background: #f1f5f9; border-top: 1px solid #cbd5e1; padding: 16px 20px; text-align: center; font-size: 11.5px; color: #475569; line-height: 1.6;">
        <strong>महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ</strong><br>
        कार्यालय: 131, पाटणे, ता. मालेगाव, जि. नाशिक — 423203<br>
        अधिकृत ई-मेल: <a href="mailto:contact@mahasangh.in" style="color: #193568; font-weight: 700;">contact@mahasangh.in</a> | संपर्क: 9860704098 | मदत: 9423484305
      </div>
    </div>
  </div>`;
}

const pooledSmtpTransports = new Map<string, nodemailer.Transporter>();

function getPooledSmtpTransport(hostCandidate: string, emailCfg: EmailConfig): nodemailer.Transporter {
  const key = `${hostCandidate}|${emailCfg.port}|${emailCfg.user}|${emailCfg.pass.length}`;
  const existing = pooledSmtpTransports.get(key);
  if (existing) return existing;

  const transporter = nodemailer.createTransport({
    pool: true,
    maxConnections: 2,
    maxMessages: 100,
    rateDelta: 1000,
    rateLimit: 5,
    host: hostCandidate,
    port: emailCfg.port,
    secure: emailCfg.port === 465,
    auth: {
      user: emailCfg.user,
      pass: emailCfg.pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
    connectionTimeout: 12000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  });
  pooledSmtpTransports.set(key, transporter);
  return transporter;
}

function evictPooledSmtpTransport(hostCandidate: string, emailCfg: EmailConfig): void {
  const key = `${hostCandidate}|${emailCfg.port}|${emailCfg.user}|${emailCfg.pass.length}`;
  const existing = pooledSmtpTransports.get(key);
  if (existing) {
    try {
      existing.close();
    } catch {}
    pooledSmtpTransports.delete(key);
  }
}

async function sendViaTransactionalApiIfConfigured(params: {
  fromEmail: string;
  fromName: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  brevoApiKey?: string;
  resendApiKey?: string;
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
}): Promise<{ handled: boolean; sent: boolean; transport?: 'brevo' | 'resend'; messageId?: string; reason?: string }> {
  const brevoKey = String(params.brevoApiKey || process.env.BREVO_API_KEY || '').trim();
  if (brevoKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const brevoPayload: Record<string, any> = {
        sender: { name: params.fromName, email: params.fromEmail },
        replyTo: { name: params.fromName, email: params.fromEmail },
        to: [{ email: params.to.trim() }],
        subject: params.subject,
        htmlContent: params.html,
        textContent: params.text,
      };
      if (params.attachments && params.attachments.length > 0) {
        brevoPayload.attachment = params.attachments.map((att) => ({
          name: att.filename,
          content: att.content.toString('base64'),
        }));
      }
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(brevoPayload),
        signal: controller.signal,
      });
      const body = await resp.json().catch(() => ({} as any));
      if (!resp.ok) {
        return {
          handled: true,
          sent: false,
          transport: 'brevo',
          reason: body?.message || `Brevo API error (${resp.status})`,
        };
      }
      return { handled: true, sent: true, transport: 'brevo', messageId: body?.messageId };
    } catch (err: any) {
      return {
        handled: true,
        sent: false,
        transport: 'brevo',
        reason: err?.message || 'Brevo API request failed',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const resendKey = String(params.resendApiKey || process.env.RESEND_API_KEY || '').trim();
  if (resendKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const resendPayload: Record<string, any> = {
        from: `${params.fromName} <${params.fromEmail}>`,
        reply_to: params.fromEmail,
        to: [params.to.trim()],
        subject: params.subject,
        html: params.html,
        text: params.text,
      };
      if (params.attachments && params.attachments.length > 0) {
        resendPayload.attachments = params.attachments.map((att) => ({
          filename: att.filename,
          content: att.content.toString('base64'),
        }));
      }
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(resendPayload),
        signal: controller.signal,
      });
      const body = await resp.json().catch(() => ({} as any));
      if (!resp.ok) {
        return {
          handled: true,
          sent: false,
          transport: 'resend',
          reason: body?.message || `Resend API error (${resp.status})`,
        };
      }
      return { handled: true, sent: true, transport: 'resend', messageId: body?.id };
    } catch (err: any) {
      return {
        handled: true,
        sent: false,
        transport: 'resend',
        reason: err?.message || 'Resend API request failed',
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return { handled: false, sent: false };
}

async function sendMembershipEmail(params: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
}): Promise<{ sent: boolean; reason?: string; transport?: 'brevo' | 'resend' | 'smtp_pool'; messageId?: string }> {
  const emailCfg = loadEmailConfig();
  if (!isRealMemberEmail(params.to)) {
    return { sent: false, reason: 'Recipient email is not valid' };
  }

  const plainText =
    params.text ||
    params.html
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const fromName = 'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ';

  // Prefer Dedicated Transactional Email API (Brevo / Resend) if configured via env vars or email-config.json
  const apiRes = await sendViaTransactionalApiIfConfigured({
    fromEmail: emailCfg.from || 'contact@mahasangh.in',
    fromName,
    to: params.to,
    subject: params.subject,
    html: params.html,
    text: plainText,
    brevoApiKey: emailCfg.brevoApiKey,
    resendApiKey: emailCfg.resendApiKey,
    attachments: params.attachments,
  });
  if (apiRes.handled) {
    if (!apiRes.sent) {
      throw new Error(apiRes.reason || 'Transactional email API failed');
    }
    return { sent: true, transport: apiRes.transport, messageId: apiRes.messageId };
  }

  if (!emailCfg.enabled) {
    return { sent: false, reason: 'SMTP not configured' };
  }

  const isLocalHostKarleSmtp = /mahasangh\.in$|hostkarle\.in$/i.test(emailCfg.host);
  const hosts = isLocalHostKarleSmtp
    ? getContactMailHostCandidates(emailCfg.host)
    : [emailCfg.host];
  let lastErr: any = null;

  for (const hostCandidate of hosts) {
    const transporter = getPooledSmtpTransport(hostCandidate, emailCfg);

    try {
      const recipientAddr = params.to.trim();
      const info = await transporter.sendMail({
        from: { name: fromName, address: emailCfg.from },
        replyTo: emailCfg.from,
        envelope: {
          from: emailCfg.from,
          to: recipientAddr,
        },
        to: recipientAddr,
        subject: params.subject,
        text: plainText,
        html: params.html,
        attachments: params.attachments,
      });

      const rejectedList = Array.isArray(info?.rejected) ? info.rejected : [];
      const acceptedList = Array.isArray(info?.accepted) ? info.accepted : [];
      if (rejectedList.length > 0 || acceptedList.length === 0) {
        throw new Error(
          `SMTP सर्व्हरने ईमेल नाकारला (${info?.response || rejectedList.join(', ') || 'No accepted recipients'})`
        );
      }

      return { sent: true, transport: 'smtp_pool', messageId: info?.messageId };
    } catch (err: any) {
      lastErr = err;
      // Reset pooled connection on transport failure so next send gets a fresh socket
      evictPooledSmtpTransport(hostCandidate, emailCfg);
      const errCode = String(err?.code || '').toUpperCase();
      const errMsg = String(err?.message || '');
      const isNetworkOrHostErr =
        errCode === 'ENOTFOUND' ||
        errCode === 'EAI_AGAIN' ||
        errCode === 'ECONNREFUSED' ||
        errCode === 'ETIMEDOUT' ||
        errCode === 'ESOCKET' ||
        /ENOTFOUND|getaddrinfo|ECONNREFUSED|timeout/i.test(errMsg);
      if (!isNetworkOrHostErr) {
        throw err;
      }
    }
  }

  throw lastErr || new Error('SMTP delivery failed');
}

const welcomeEmailInFlight = new Map<
  string,
  Promise<{ sent: boolean; alreadySent?: boolean; reason?: string }>
>();
const recentMockWelcomeEmailsSent = new Set<string>();

/**
 * Automatically dispatches official congratulatory email from contact@mahasangh.in
 * containing member number and membership details when an application is approved.
 * Uses single-flight deduplication so concurrent triggers (verify-payment, webhook,
 * approve-atomic, client confirmation) never send duplicate emails.
 */
async function sendApprovalCongratulatoryEmail(
  app: Record<string, any>,
  req?: express.Request
): Promise<{ sent: boolean; alreadySent?: boolean; reason?: string }> {
  const lockKey = String(app.id || app.applicationNumber || app.email || '').trim().toLowerCase();
  if (lockKey && welcomeEmailInFlight.has(lockKey)) {
    return welcomeEmailInFlight.get(lockKey)!;
  }

  const runTask = (async (): Promise<{ sent: boolean; alreadySent?: boolean; reason?: string }> => {
    try {
      let effectiveApp: Record<string, any> = { ...app };

      // Enrich with authoritative MySQL row so fresh email/memberNumber/welcomeEmailSent flag are respected
      if (isMysqlActive() && app.id) {
        try {
          const fresh = await mysqlGetApplicationById(String(app.id));
          if (fresh) {
            effectiveApp = {
              ...effectiveApp,
              ...fresh,
              email: fresh.email || effectiveApp.email,
              memberNumber: fresh.memberNumber || effectiveApp.memberNumber,
            };
          }
        } catch {}
      }

      const email = String(effectiveApp.email || '').trim();
      if (!isRealMemberEmail(email)) {
        return { sent: false, reason: 'Recipient email is not valid' };
      }

      if (effectiveApp.welcomeEmailSent === true || (lockKey && recentMockWelcomeEmailsSent.has(lockKey))) {
        return { sent: true, alreadySent: true, reason: 'Already sent' };
      }

      // On localhost/AI Studio preview mock mode without explicit SMTP credentials configured, skip cleanly
      if (!isMysqlActive() && !fs.existsSync(EMAIL_CONFIG_FILE) && !process.env.SMTP_PASS) {
        return { sent: false, reason: 'Preview mock mode: live SMTP disabled' };
      }

      const memberNo = String(effectiveApp.memberNumber || '').trim();
      const host = req?.get('host') || 'mahasangh.in';
      const origin = host.includes('mahasangh.in')
        ? 'https://mahasangh.in'
        : `${req?.protocol || 'https'}://${host}`;
      const trackUrl = `${origin}/?track=${encodeURIComponent(
        memberNo || effectiveApp.phone || effectiveApp.applicationNumber || ''
      )}`;

      const html = buildMembershipEmailHtml({
        salutation: effectiveApp.salutation,
        fullName: effectiveApp.fullName || 'सदस्य',
        memberNumber: memberNo,
        applicationNumber: effectiveApp.applicationNumber,
        district: effectiveApp.district,
        professional: effectiveApp.professional,
        paymentId: effectiveApp.razorpayPaymentId || effectiveApp.paymentRef,
        trackUrl,
      });

      const subject = `महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ - सदस्यत्व मंजूर व सदस्य क्रमांक: ${
        memberNo || effectiveApp.applicationNumber || ''
      }`.trim();
      const text = `सप्रेम नमस्कार ${
        effectiveApp.fullName || 'सदस्य'
      }, महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाचे आपले आजीवन सदस्यत्व (सदस्य क्र.: ${memberNo}) यशस्वीरीत्या मंजूर करण्यात आले आहे. आपले मनःपूर्वक अभिनंदन! महासंघाच्या पोर्टलवर अर्जाची स्थिती व आय-कार्ड तपासण्यासाठी लिंक: ${trackUrl}`;

      const result = await sendMembershipEmail({
        to: email,
        subject,
        text,
        html,
      });

      if (result.sent) {
        if (lockKey) recentMockWelcomeEmailsSent.add(lockKey);
        if (isMysqlActive() && effectiveApp.id) {
          await mysqlMarkEmailSent(String(effectiveApp.id), 'welcomeEmailSent');
        }
        console.log(
          `✓ Automatically sent approval congratulatory email from contact@mahasangh.in to ${email} (${memberNo})`
        );
      }
      return result;
    } catch (err: any) {
      console.error('Failed to auto-send approval congratulatory email:', err);
      return { sent: false, reason: err?.message || 'SMTP send failure' };
    }
  })();

  if (lockKey) {
    welcomeEmailInFlight.set(lockKey, runTask);
    runTask.finally(() => {
      welcomeEmailInFlight.delete(lockKey);
    });
  }

  return runTask;
}

// =========================================================================
// Verified Application Approval (HostKarle MySQL / Mock Engine)
// =========================================================================
async function approveApplicationOnServer(params: {
  applicationId?: string;
  phone?: string;
  email?: string;
  paymentId: string;
  orderId?: string;
  source: 'razorpay_checkout' | 'razorpay_webhook';
}): Promise<Record<string, any> | null> {
  if (isMysqlActive()) {
    const foundMysql = await mysqlFindApplicationForPayment({
      applicationId: params.applicationId,
      orderId: params.orderId,
      phone: params.phone,
      email: params.email,
      source: params.source,
    });
    if (!foundMysql) {
      console.warn('Razorpay MySQL approval: matching application not found for', {
        applicationId: params.applicationId,
        phone: params.phone,
        email: params.email,
      });
      return null;
    }
    const txRes = await mysqlApproveApplicationAtomic({
      appId: foundMysql.id,
      district: foundMysql.district,
      extraUpdates: {
        paymentConfirmed: true,
        paymentRef: params.paymentId,
        razorpayPaymentId: params.paymentId,
        razorpayOrderId: params.orderId || foundMysql.razorpayOrderId || '',
        approvedBy: foundMysql.approvedBy || params.source,
      },
    });
    return {
      ...txRes.application,
      alreadyApproved: txRes.alreadyApproved,
    };
  }

  return {
    id: params.applicationId || 'mock-app-id',
    fullName: 'सदस्य',
    status: 'approved',
    memberNumber: 'MS/2026/02167',
    paymentConfirmed: true,
    paymentRef: params.paymentId,
    alreadyApproved: false,
  };
}

// =========================================================================
// Security Middleware (Helmet, Strict CORS, Balanced Rate Limiting, Session Guards)
// =========================================================================
const DEFAULT_ADMIN_EMAIL = 'padmakarshinde043@gmail.com';
const MASTER_RECOVERY_KEY = 'RK@Mahasangh2026';

const ALL_SUPER_ADMIN_PERMISSIONS: Record<string, boolean> = {
  approveMembers: true,
  editMembers: true,
  manageLeadership: true,
  manageNews: true,
  manageGovOrders: true,
  manageLatestBanners: true,
  viewIdCardPreview: true,
  viewContactSystem: true,
  manageContactMessages: true,
  manageAdmins: true,
  manageRazorpay: true,
  manageCloudinary: true,
};

const ALLOWED_EXACT_ORIGINS = new Set([
  'https://mahasangh.in',
  'https://www.mahasangh.in',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://aistudio.google.com',
]);

function isAllowedCorsOrigin(origin?: string): boolean {
  if (!origin) return true; // same-origin navigation, server-to-server webhooks, curl
  if (ALLOWED_EXACT_ORIGINS.has(origin)) return true;
  try {
    const { hostname, protocol } = new URL(origin);
    if (protocol !== 'https:' && protocol !== 'http:') return false;
    if (
      hostname === 'mahasangh.in' ||
      hostname.endsWith('.mahasangh.in') ||
      hostname.endsWith('.run.app') ||
      hostname.endsWith('.googleusercontent.com') ||
      hostname === 'localhost' ||
      hostname === '127.0.0.1'
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

// Canonical HTTP 301 Redirect: enforce https://mahasangh.in (HTTP -> HTTPS & www -> non-www)
app.use((req, res, next) => {
  const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const hostname = rawHost.split(':')[0];

  if (hostname === 'mahasangh.in' || hostname === 'www.mahasangh.in') {
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const needsHttps = rawProto !== 'https';
    const needsNonWww = hostname === 'www.mahasangh.in';
    if (needsHttps || needsNonWww) {
      return res.redirect(301, `https://mahasangh.in${req.originalUrl}`);
    }
  }
  return next();
});

app.use(
  helmet({
    xFrameOptions: false,
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    hsts: process.env.NODE_ENV === 'production'
      ? { maxAge: 31536000, includeSubDomains: true }
      : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          "'unsafe-eval'",
          'https://checkout.razorpay.com',
          'https://apis.google.com',
          'https://www.gstatic.com',
        ],
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        mediaSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: [
          "'self'",
          'https://api.razorpay.com',
          'https://lumberjack.razorpay.com',
          'https://checkout.razorpay.com',
          'https://api.cloudinary.com',
          'https://res.cloudinary.com',
          'https://*.googleapis.com',
          'wss:',
          'ws:',
        ],
        frameSrc: [
          "'self'",
          'https://api.razorpay.com',
          'https://checkout.razorpay.com',
          'https://drive.google.com',
        ],
        frameAncestors: [
          "'self'",
          'https://aistudio.google.com',
          'https://*.googleusercontent.com',
          'https://*.google.com',
        ],
        workerSrc: ["'self'", 'blob:'],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (isAllowedCorsOrigin(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Cache-Control', 'Pragma'],
  })
);

// Enable fast gzip compression for all API JSON payloads and Vite dist assets
app.use(compression({ threshold: 1024 }));

const rateLimitMessage = {
  status: 'error',
  message: 'अनेक विनंत्या आल्यामुळे तात्पुरते थांबवले आहे. कृपया काही मिनिटांनी पुन्हा प्रयत्न करा.',
};

function extractClientIpForLimiter(req: express.Request): string {
  const cfIp = String(req.headers['cf-connecting-ip'] || '').trim();
  if (cfIp) return cfIp;
  const xff = String(req.headers['x-forwarded-for'] || '')
    .split(',')[0]
    .trim();
  if (xff) return xff;
  const realIp = String(req.headers['x-real-ip'] || '').trim();
  if (realIp) return realIp;
  return String(req.ip || req.socket?.remoteAddress || 'unknown');
}

const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => `${extractClientIpForLimiter(req)}:${req.path}`,
  skip: (req) => req.method === 'GET' || req.path === '/session' || req.path === '/logout',
  validate: { trustProxy: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
  message: rateLimitMessage,
});

const contactMailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => extractClientIpForLimiter(req),
  validate: { trustProxy: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
  message: rateLimitMessage,
});

const appSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 35,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => extractClientIpForLimiter(req),
  validate: { trustProxy: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
  message: rateLimitMessage,
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1500,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => extractClientIpForLimiter(req),
  validate: { trustProxy: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
  skip: (req) => req.path === '/razorpay/webhook' || req.path === '/health' || req.path === '/auth/session',
  message: rateLimitMessage,
});

const mediaUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 80,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => extractClientIpForLimiter(req),
  validate: { trustProxy: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
  message: rateLimitMessage,
});

const itWingRegisterLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => extractClientIpForLimiter(req),
  validate: { trustProxy: false, xForwardedForHeader: false, keyGeneratorIpFallback: false },
  message: rateLimitMessage,
});

app.use('/api/', apiLimiter);
app.use('/api/auth', authLimiter);
app.use('/api/vip-auth/login', authLimiter);
app.use('/api/vip-auth/setup-password', authLimiter);
app.use('/api/vip-auth/change-password', authLimiter);
app.use('/api/it-wing/register', itWingRegisterLimiter);
app.use('/api/email', contactMailLimiter);
app.use('/api/mailbox/send', contactMailLimiter);
app.use('/api/media/upload', mediaUploadLimiter);

function requireRoles(
  allowedRoles: SessionRole[],
  requiredPerm?: string | string[]
): express.RequestHandler {
  return (req, res, next) => {
    const session = extractRequestSession(req);
    if (!session) {
      return res.status(401).json({
        status: 'error',
        message: 'प्रवेश नाकारला: कृपया आधी अधिकृत लॉगिन करा.',
      });
    }
    if (!allowedRoles.includes(session.role)) {
      return res.status(403).json({
        status: 'error',
        message: 'आपल्याला या कृतीसाठी आवश्यक अधिकार नाहीत.',
      });
    }
    if (session.role === 'sub_admin' && requiredPerm) {
      const permsToCheck = Array.isArray(requiredPerm) ? requiredPerm : [requiredPerm];
      const hasAny = permsToCheck.some((p) => Boolean(session.permissions?.[p]));
      if (!hasAny) {
        return res.status(403).json({
          status: 'error',
          message: 'आपल्या खात्याला या विभागाचे अधिकार दिलेले नाहीत.',
        });
      }
    }
    (req as express.Request & { authSession?: SessionPayload }).authSession = session;
    next();
  };
}

const requireSuperAdmin = requireRoles(['super_admin']);
const requireAdminOrSubAdmin = (perm?: string | string[]) =>
  requireRoles(['super_admin', 'sub_admin'], perm);
const requirePresidentOrSuperAdmin = requireRoles(['super_admin', 'state_president']);
const requireOfficialEditor = requireRoles(['super_admin', 'state_president', 'district_admin']);
const requireContactDirectoryReader = requireRoles(
  ['super_admin', 'state_president', 'district_admin', 'sub_admin', 'vip'],
  ['viewContactSystem', 'approveMembers', 'editMembers', 'manageLeadership']
);

function sanitizeSubAdminForResponse(admin: Record<string, any>) {
  const hasPassword = Boolean(admin.hasPassword || (admin.password && String(admin.password).trim()));
  return {
    ...admin,
    password: '',
    hasPassword,
  };
}

// Raw body parser for Razorpay Webhook signature verification
app.use('/api/razorpay/webhook', express.raw({ type: 'application/json' }));
app.use('/api/backup/restore', express.json({ limit: '60mb' }));
app.use('/api/media/upload', express.json({ limit: '12mb' }));
app.use(express.json({ limit: '10mb' }));

// =========================================================================
// Local Server Disk Media Storage (Banners, News, GR PDFs, WhatsApp Media)
// Eliminates Cloudinary bandwidth/quota usage with 1-year immutable caching
// =========================================================================
const UPLOADS_ROOT_DIR = path.resolve(
  (process.env.UPLOADS_DIR || '').trim() || path.join(process.cwd(), 'uploads')
);

const ALLOWED_MEDIA_FOLDERS: Record<
  string,
  { subAdminPerm?: string; superAdminOnly?: boolean; allowVideo?: boolean; allowPdf?: boolean }
> = {
  banners: { subAdminPerm: 'manageLatestBanners', allowVideo: true },
  news: { subAdminPerm: 'manageNews' },
  gr: { subAdminPerm: 'manageGovOrders', allowPdf: true },
  whatsapp: { superAdminOnly: true },
};

function detectSafeMediaFileFromBuffer(
  buf: Buffer,
  folderSpec: { allowVideo?: boolean; allowPdf?: boolean }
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
    return { ext: 'webp', mime: 'image/webp', maxBytes: 2.5 * 1024 * 1024 };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg', maxBytes: 2.5 * 1024 * 1024 };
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
    return { ext: 'png', mime: 'image/png', maxBytes: 2.5 * 1024 * 1024 };
  }

  // MP4: ....ftyp (only allowed for banners)
  if (
    folderSpec.allowVideo &&
    buf[4] === 0x66 &&
    buf[5] === 0x74 &&
    buf[6] === 0x79 &&
    buf[7] === 0x70
  ) {
    return { ext: 'mp4', mime: 'video/mp4', maxBytes: 3.2 * 1024 * 1024 };
  }

  // WebM: 1A 45 DF A3 (only allowed for banners)
  if (
    folderSpec.allowVideo &&
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    return { ext: 'webm', mime: 'video/webm', maxBytes: 3.2 * 1024 * 1024 };
  }

  // PDF: %PDF- (only allowed for gr)
  if (
    folderSpec.allowPdf &&
    buf[0] === 0x25 &&
    buf[1] === 0x50 &&
    buf[2] === 0x44 &&
    buf[3] === 0x46 &&
    buf[4] === 0x2d
  ) {
    return { ext: 'pdf', mime: 'application/pdf', maxBytes: 6 * 1024 * 1024 };
  }

  return null;
}

app.post('/api/media/upload', requireAdminOrSubAdmin(), async (req, res) => {
  try {
    const authSession = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const rawFolder = String(req.body?.folder || '').trim().toLowerCase();
    const folderSpec = ALLOWED_MEDIA_FOLDERS[rawFolder];
    if (!folderSpec) {
      return res.status(400).json({ status: 'error', message: 'अवैध मीडिया फोल्डर निवडले आहे.' });
    }

    // Enforce super-admin or granular sub-admin permission per media category
    if (folderSpec.superAdminOnly && authSession?.role !== 'super_admin') {
      return res.status(403).json({
        status: 'error',
        message: 'या विभागात फाईल अपलोड करण्याचा अधिकार फक्त सुपर अ‍ॅडमिनला आहे.',
      });
    }
    if (
      authSession?.role === 'sub_admin' &&
      folderSpec.subAdminPerm &&
      !Boolean(authSession.permissions?.[folderSpec.subAdminPerm])
    ) {
      return res.status(403).json({
        status: 'error',
        message: 'आपल्या खात्याला या विभागात फाईल अपलोड करण्याचे अधिकार नाहीत.',
      });
    }

    const rawDataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const dataUrlMatch = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(rawDataUrl);
    if (!dataUrlMatch) {
      return res.status(400).json({ status: 'error', message: 'अवैध फाईल डेटा फॉरमॅट.' });
    }

    const fileBuffer = Buffer.from(dataUrlMatch[2].replace(/\s+/g, ''), 'base64');
    if (!fileBuffer.length) {
      return res.status(400).json({ status: 'error', message: 'रिकामी फाईल अपलोड करता येणार नाही.' });
    }

    const detected = detectSafeMediaFileFromBuffer(fileBuffer, folderSpec);
    if (!detected) {
      return res.status(415).json({
        status: 'error',
        message: 'असमर्थित फाईल प्रकार. फक्त JPG, PNG, WebP (आणि बॅनरसाठी MP4/WebM किंवा GR साठी PDF) चालतील.',
      });
    }

    if (fileBuffer.length > detected.maxBytes) {
      const limitMb = (detected.maxBytes / (1024 * 1024)).toFixed(1);
      return res.status(413).json({
        status: 'error',
        message: `फाईलचा आकार ${limitMb} MB मर्यादेपेक्षा जास्त आहे.`,
      });
    }

    // Primary storage: Hostkarle MySQL `media_assets` table (redeploy-proof & SHA-256 deduplicated)
    if (isMysqlActive()) {
      const saved = await mysqlSaveMediaAsset({
        folder: rawFolder,
        mimeType: detected.mime,
        ext: detected.ext,
        buffer: fileBuffer,
      });
      return res.json({
        status: 'success',
        url: saved.url,
        id: saved.id,
        mime: detected.mime,
        sizeKb: Math.max(1, Math.round(saved.sizeBytes / 1024)),
        storage: 'mysql',
        deduplicated: saved.deduplicated,
      });
    }

    // Local preview fallback when MySQL is disabled
    const targetDir = path.resolve(UPLOADS_ROOT_DIR, rawFolder);
    if (!targetDir.startsWith(UPLOADS_ROOT_DIR + path.sep)) {
      return res.status(400).json({ status: 'error', message: 'अवैध स्टोरेज मार्ग.' });
    }

    fs.mkdirSync(targetDir, { recursive: true });
    const safeFilename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${detected.ext}`;
    const targetFilePath = path.resolve(targetDir, safeFilename);
    if (!targetFilePath.startsWith(targetDir + path.sep)) {
      return res.status(400).json({ status: 'error', message: 'अवैध फाईल मार्ग.' });
    }

    fs.writeFileSync(targetFilePath, fileBuffer);
    const publicUrl = `/uploads/${rawFolder}/${safeFilename}`;
    return res.json({
      status: 'success',
      url: publicUrl,
      mime: detected.mime,
      sizeKb: Math.max(1, Math.round(fileBuffer.length / 1024)),
      storage: 'disk',
    });
  } catch (err: any) {
    console.error('Media upload error:', err);
    return res.status(500).json({
      status: 'error',
      message: 'सर्व्हरवर फाईल सेव्ह करताना त्रुटी आली: ' + (err?.message || 'Error'),
    });
  }
});

// Public immutable media delivery from Hostkarle MySQL `media_assets`
// Supports 1-year browser/PWA caching, ETag 304, and HTTP Range streaming for videos
app.get('/api/media/file/:id', async (req, res) => {
  try {
    const id = String(req.params?.id || '').trim();
    if (!isValidMediaAssetId(id)) {
      return res.status(400).send('Invalid media ID');
    }
    if (!isMysqlActive()) {
      return res.status(404).send('Media not found');
    }

    const asset = await mysqlGetMediaAssetById(id);
    if (!asset) {
      return res.status(404).send('Media not found');
    }

    const etag = asset.sha256 ? `"${asset.sha256}"` : `"${asset.id}"`;
    res.setHeader('Content-Type', asset.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('ETag', etag);
    res.setHeader('Accept-Ranges', 'bytes');
    if (asset.mimeType === 'application/pdf') {
      res.setHeader('Content-Disposition', `inline; filename="${asset.id}.pdf"`);
    }

    const ifNoneMatch = String(req.headers['if-none-match'] || '').trim();
    if (ifNoneMatch && ifNoneMatch === etag) {
      return res.status(304).end();
    }

    const totalLen = asset.dataBlob.length;
    const rangeHeader = String(req.headers.range || '').trim();
    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const rangeParts = rangeHeader.replace(/^bytes=/i, '').split('-');
      const start = parseInt(rangeParts[0], 10);
      const end = rangeParts[1] ? parseInt(rangeParts[1], 10) : totalLen - 1;
      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start < 0 ||
        end >= totalLen ||
        start > end
      ) {
        res.setHeader('Content-Range', `bytes */${totalLen}`);
        return res.status(416).end();
      }
      const chunk = asset.dataBlob.subarray(start, end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalLen}`);
      res.setHeader('Content-Length', String(chunk.length));
      return res.end(chunk);
    }

    res.setHeader('Content-Length', String(totalLen));
    return res.end(asset.dataBlob);
  } catch (err: any) {
    console.error('MySQL media serve error:', err);
    return res.status(500).send('Media read error');
  }
});

// Super Admin: Audit all remaining Cloudinary URLs across every MySQL table
app.get('/api/media/cloudinary-audit', requireSuperAdmin, async (req, res) => {
  try {
    if (!isMysqlActive()) {
      return sendFreshJson(req, res, {
        status: 'success',
        mysqlActive: false,
        totalRemainingRows: 0,
        tables: [],
        mediaStats: { totalFiles: 0, totalBytes: 0, byFolder: [] },
        checkedAt: new Date().toISOString(),
      });
    }
    const report = await mysqlAuditCloudinaryReferences();
    return sendFreshJson(req, res, {
      status: 'success',
      mysqlActive: true,
      ...report,
    });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: 'Cloudinary ऑडिट करताना त्रुटी आली: ' + (err?.message || 'Error'),
    });
  }
});

// Super Admin: Safe batch migration of Cloudinary URLs directly into Hostkarle MySQL `media_assets`
app.post('/api/media/cloudinary-migrate', requireSuperAdmin, async (req, res) => {
  try {
    if (!isMysqlActive()) {
      return res.status(400).json({
        status: 'error',
        message: 'MySQL डेटाबेस सक्रिय नाही. कृपया आधी Hostkarle MySQL कनेक्ट करा.',
      });
    }
    const batchSize = Math.min(25, Math.max(1, Number(req.body?.batchSize || 10)));
    const targetTable = typeof req.body?.targetTable === 'string' ? req.body.targetTable.trim() : '';
    const skipRowKeys = Array.isArray(req.body?.skipRowKeys) ? req.body.skipRowKeys : [];

    const result = await mysqlMigrateCloudinaryBatch({
      batchSize,
      targetTable: targetTable || undefined,
      skipRowKeys,
    });
    return res.json({
      status: 'success',
      ...result,
    });
  } catch (err: any) {
    console.error('Cloudinary → MySQL migration error:', err);
    return res.status(500).json({
      status: 'error',
      message: 'स्थलांतर प्रक्रियेत त्रुटी आली: ' + (err?.message || 'Error'),
    });
  }
});

// Health check endpoint (no secrets exposed)
app.get('/api/health', (_req, res) => {
  const config = loadRazorpayConfig();
  const emailConfig = loadEmailConfig();
  const mysqlActive = isMysqlActive();
  res.json({
    status: 'ok',
    razorpayConfigured: Boolean(config.keyId && config.keySecret && config.enabled),
    webhookSecretConfigured: Boolean(config.webhookSecret),
    mysqlConfigured: isMysqlConfigured(),
    activeBackend: mysqlActive ? 'mysql' : 'mock',
    emailConfigured: emailConfig.enabled
  });
});

// Safe same-origin image proxy for PDF / I-Card canvas rendering (prevents tainted canvas & CORS errors)
app.get('/api/proxy-image', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const check = isSafeExternalImageProxyUrl(rawUrl);
  if (!check.valid || !check.url) {
    return res.status(400).json({ status: 'error', message: check.reason || 'Invalid image URL' });
  }

  try {
    const resolved = await dns.lookup(check.url.hostname, { all: true });
    if (!resolved.length || resolved.some((entry) => isPrivateOrReservedIpAddress(entry.address))) {
      return res.status(403).json({ status: 'error', message: 'Blocked destination host' });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let upstream: Response;
    try {
      upstream = await fetch(check.url.toString(), {
        signal: controller.signal,
        redirect: 'follow',
        headers: {
          Accept: 'image/*,*/*;q=0.8',
          'User-Agent': 'MahasanghPortal/1.0',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (!upstream.ok) {
      return res.status(502).json({ status: 'error', message: `Upstream HTTP ${upstream.status}` });
    }

    // Re-check final redirected URL to guard against open-redirect SSRF
    if (upstream.url) {
      const finalCheck = isSafeExternalImageProxyUrl(upstream.url);
      if (!finalCheck.valid) {
        return res.status(403).json({ status: 'error', message: 'Blocked redirected image host' });
      }
    }

    const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!contentType.startsWith('image/')) {
      return res.status(415).json({ status: 'error', message: 'Target is not a valid image' });
    }

    const arrayBuf = await upstream.arrayBuffer();
    if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > 5 * 1024 * 1024) {
      return res.status(413).json({ status: 'error', message: 'Image size out of bounds' });
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    return res.send(Buffer.from(arrayBuf));
  } catch (err: any) {
    return res.status(502).json({
      status: 'error',
      message: err?.name === 'AbortError' ? 'Image fetch timed out' : 'Failed to load remote image',
    });
  }
});

// Active DB mode endpoint (used once on client boot)
app.get('/api/db/mode', (_req, res) => {
  res.json({
    backend: isMysqlActive() ? 'mysql' : 'mock',
    mysqlConfigured: isMysqlConfigured(),
  });
});

// =========================================================================
// Server-Side Authentication Routes (/api/auth/*)
// =========================================================================

async function getServerAdminCredsUnified(): Promise<{ email: string; password: string }> {
  if (isMysqlActive()) {
    return mysqlGetAdminAuth();
  }
  return { email: DEFAULT_ADMIN_EMAIL, password: 'Padmakar@2027' };
}

async function getServerSubAdminsUnified(): Promise<Record<string, any>[]> {
  if (isMysqlActive()) {
    return mysqlListSubAdmins();
  }
  return [];
}

// In-memory mock fallback state when MySQL is inactive (AI Studio preview only)
let mockAppointedPosts: AppointedPostItem[] | null = null;
const mockOfficials: Record<string, any>[] = [];
const mockDistrictPasswords: Record<string, string> = {};
let mockPresidentPassword: string | null = null;

async function getServerDistrictPasswordsUnified(): Promise<Record<string, string>> {
  if (isMysqlActive()) {
    return mysqlListDistrictPasswords();
  }
  return { ...mockDistrictPasswords };
}

async function getServerPresidentPasswordUnified(): Promise<string> {
  if (isMysqlActive()) {
    return mysqlGetPresidentPassword();
  }
  return mockPresidentPassword || SUPER_ADMIN_PASSWORD;
}

let mockVipUsers: VipStoredRecord[] = [];

async function loadVipUsersUnified(): Promise<VipStoredRecord[]> {
  if (isMysqlActive()) {
    try {
      const saved = await mysqlGetSystemSetting<{ items?: VipStoredRecord[] } | VipStoredRecord[]>(
        VIP_SYSTEM_SETTING_KEY
      );
      if (Array.isArray(saved)) {
        return normalizeVipRecordList(saved);
      }
      if (saved && Array.isArray((saved as { items?: VipStoredRecord[] }).items)) {
        return normalizeVipRecordList((saved as { items: VipStoredRecord[] }).items);
      }
      return [];
    } catch {
      return [...mockVipUsers];
    }
  }
  return [...mockVipUsers];
}

async function saveVipUsersUnified(records: VipStoredRecord[]): Promise<VipStoredRecord[]> {
  const normalized = normalizeVipRecordList(records);
  mockVipUsers = normalized;
  if (isMysqlActive()) {
    await mysqlSaveSystemSetting(VIP_SYSTEM_SETTING_KEY, {
      items: normalized,
      updatedAt: new Date().toISOString(),
    });
  }
  return normalized;
}

let mockItWingRegistrations: ItWingRegistration[] = [];

async function loadItWingUnified(): Promise<ItWingRegistration[]> {
  if (isMysqlActive()) {
    try {
      const saved = await mysqlGetSystemSetting<{ items?: ItWingRegistration[] } | ItWingRegistration[]>(
        IT_WING_SYSTEM_SETTING_KEY
      );
      if (Array.isArray(saved)) {
        return normalizeItWingList(saved);
      }
      if (saved && Array.isArray((saved as { items?: ItWingRegistration[] }).items)) {
        return normalizeItWingList((saved as { items: ItWingRegistration[] }).items);
      }
      return [];
    } catch {
      return [...mockItWingRegistrations];
    }
  }
  return [...mockItWingRegistrations];
}

async function saveItWingUnified(records: ItWingRegistration[]): Promise<ItWingRegistration[]> {
  const normalized = normalizeItWingList(records);
  mockItWingRegistrations = normalized;
  if (isMysqlActive()) {
    await mysqlSaveSystemSetting(IT_WING_SYSTEM_SETTING_KEY, {
      items: normalized,
      updatedAt: new Date().toISOString(),
    });
  }
  return normalized;
}

app.get('/api/auth/session', async (req, res) => {
  try {
    const session = extractRequestSession(req);
    if (!session) {
      return res.json({ authenticated: false, session: null });
    }

    if (session.role === 'super_admin') {
      const creds = await getServerAdminCredsUnified();
      const validSuperEmail = String(creds.email || session.email || DEFAULT_ADMIN_EMAIL)
        .trim()
        .toLowerCase();
      const refreshedToken = signSessionToken(
        {
          role: 'super_admin',
          email: validSuperEmail,
          name: 'मुख्य प्रशासक (Super Admin)',
          permissions: ALL_SUPER_ADMIN_PERMISSIONS,
        },
        ADMIN_PERSISTENT_TTL_MS
      );
      setSessionCookie(res, refreshedToken, req, ADMIN_PERSISTENT_MAX_AGE_SECONDS);
      return res.json({
        authenticated: true,
        session,
        token: refreshedToken,
        user: {
          id: 'super-admin',
          email: validSuperEmail,
          name: 'मुख्य प्रशासक (Super Admin)',
          isSuperAdmin: true,
          permissions: ALL_SUPER_ADMIN_PERMISSIONS,
          createdAt: '',
        },
      });
    }

    if (session.role === 'sub_admin') {
      const subAdmins = await getServerSubAdminsUnified();
      const matching = subAdmins.find(
        (a) => String(a.email || '').trim().toLowerCase() === String(session.email || '').trim().toLowerCase()
      );
      if (!matching) {
        clearSessionCookie(res, req);
        return res.json({ authenticated: false, session: null });
      }
      const sanitized = sanitizeSubAdminForResponse(matching);
      const refreshedToken = signSessionToken(
        {
          role: 'sub_admin',
          email: String(sanitized.email || session.email || '').toLowerCase(),
          name: String(sanitized.name || ''),
          permissions: (sanitized.permissions || {}) as Record<string, boolean>,
        },
        ADMIN_PERSISTENT_TTL_MS
      );
      setSessionCookie(res, refreshedToken, req, ADMIN_PERSISTENT_MAX_AGE_SECONDS);
      return res.json({
        authenticated: true,
        session,
        token: refreshedToken,
        user: sanitized,
      });
    }

    if (session.role === 'vip' && session.vipId) {
      const allVips = await loadVipUsersUnified();
      const matched = allVips.find((v) => v.id === session.vipId && v.isActive);
      if (!matched || !matched.passwordHash) {
        clearSessionCookie(res, req);
        return res.json({ authenticated: false, session: null });
      }
      return res.json({
        authenticated: true,
        session,
        vip: toVipPublicProfile(matched),
      });
    }

    return res.json({ authenticated: true, session });
  } catch {
    const session = extractRequestSession(req);
    return res.json({ authenticated: Boolean(session), session });
  }
});

app.post('/api/auth/logout', (req, res) => {
  clearSessionCookie(res, req);
  res.json({ status: 'success' });
});

app.post('/api/auth/admin-login', async (req, res) => {
  try {
    const inputEmail = String(req.body?.email || '').trim().toLowerCase();
    const inputPass = String(req.body?.password || '').trim();

    if (!inputEmail) {
      return res.status(400).json({ status: 'error', message: 'कृपया ई-मेल प्रविष्ट करा.' });
    }

    const [creds, subAdmins] = await Promise.all([
      getServerAdminCredsUnified(),
      getServerSubAdminsUnified(),
    ]);

    const validSuperEmail = String(creds.email || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();

    if (inputEmail === validSuperEmail || inputEmail === DEFAULT_ADMIN_EMAIL.toLowerCase()) {
      if (!inputPass) {
        return res.status(400).json({ status: 'error', message: 'कृपया पासवर्ड प्रविष्ट करा.' });
      }
      const isPassValid =
        verifyPassword(inputPass, creds.password) ||
        verifyPassword(inputPass, MASTER_RECOVERY_KEY);

      if (!isPassValid) {
        return res.status(401).json({ status: 'error', message: 'चुकीचा पासवर्ड. कृपया पुन्हा प्रयत्न करा.' });
      }

      const token = signSessionToken(
        {
          role: 'super_admin',
          email: validSuperEmail,
          name: 'मुख्य प्रशासक (Super Admin)',
          permissions: ALL_SUPER_ADMIN_PERMISSIONS,
        },
        ADMIN_PERSISTENT_TTL_MS
      );
      setSessionCookie(res, token, req, ADMIN_PERSISTENT_MAX_AGE_SECONDS);

      return res.json({
        status: 'success',
        token,
        user: {
          id: 'super-admin',
          email: validSuperEmail,
          name: 'मुख्य प्रशासक (Super Admin)',
          isSuperAdmin: true,
          permissions: ALL_SUPER_ADMIN_PERMISSIONS,
          createdAt: '',
        },
        subAdmins: subAdmins.map(sanitizeSubAdminForResponse),
      });
    }

    const matchingSubAdmin = subAdmins.find(
      (a) => String(a.email || '').trim().toLowerCase() === inputEmail
    );
    if (!matchingSubAdmin) {
      return res.status(401).json({
        status: 'error',
        message: 'अवैध ई-मेल. कृपया अधिकृत ॲडमिन ई-मेल वापरा किंवा मुख्य प्रशासकाशी संपर्क साधा.',
      });
    }

    if (matchingSubAdmin.isFirstLogin || !matchingSubAdmin.password) {
      return res.json({
        status: 'first_login',
        email: matchingSubAdmin.email,
        name: matchingSubAdmin.name || '',
      });
    }

    if (!inputPass) {
      return res.status(400).json({ status: 'error', message: 'कृपया पासवर्ड प्रविष्ट करा.' });
    }

    if (!verifyPassword(inputPass, String(matchingSubAdmin.password || ''))) {
      return res.status(401).json({ status: 'error', message: 'चुकीचा पासवर्ड. कृपया पुन्हा प्रयत्न करा.' });
    }

    if (isMysqlActive()) {
      await mysqlTouchSubAdminLastLogin(String(matchingSubAdmin.id)).catch(() => {});
    }

    const token = signSessionToken(
      {
        role: 'sub_admin',
        email: String(matchingSubAdmin.email).toLowerCase(),
        name: String(matchingSubAdmin.name || ''),
        permissions: (matchingSubAdmin.permissions || {}) as Record<string, boolean>,
      },
      ADMIN_PERSISTENT_TTL_MS
    );
    setSessionCookie(res, token, req, ADMIN_PERSISTENT_MAX_AGE_SECONDS);

    return res.json({
      status: 'success',
      token,
      user: sanitizeSubAdminForResponse(matchingSubAdmin),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: 'लॉगिन करताना त्रुटी आली: ' + (err?.message || 'Error') });
  }
});

app.post('/api/auth/sub-admin-first-login', async (req, res) => {
  try {
    const targetEmail = String(req.body?.email || '').trim().toLowerCase();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!targetEmail || !newPassword || newPassword.length < 4) {
      return res.status(400).json({ status: 'error', message: 'पासवर्ड किमान 4 अक्षरांचा असावा.' });
    }

    const subAdmins = await getServerSubAdminsUnified();
    const matching = subAdmins.find(
      (a) => String(a.email || '').trim().toLowerCase() === targetEmail
    );

    if (!matching || (!matching.isFirstLogin && Boolean(matching.password))) {
      return res.status(403).json({
        status: 'error',
        message: 'पहिल्या लॉगिनची परवानगी उपलब्ध नाही किंवा पासवर्ड आधीच सेट आहे.',
      });
    }

    let updatedUser: Record<string, any> | null = null;
    if (isMysqlActive()) {
      updatedUser = await mysqlUpdateSubAdminPassword(targetEmail, newPassword);
    } else {
      updatedUser = sanitizeSubAdminForResponse({
        ...matching,
        password: hashPassword(newPassword),
        isFirstLogin: false,
      });
    }

    if (!updatedUser) {
      return res.status(404).json({ status: 'error', message: 'सब-ॲडमिन खाते सापडले नाही.' });
    }

    const token = signSessionToken(
      {
        role: 'sub_admin',
        email: targetEmail,
        name: String(updatedUser.name || ''),
        permissions: (updatedUser.permissions || {}) as Record<string, boolean>,
      },
      ADMIN_PERSISTENT_TTL_MS
    );
    setSessionCookie(res, token, req, ADMIN_PERSISTENT_MAX_AGE_SECONDS);

    res.json({
      status: 'success',
      token,
      user: updatedUser,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/auth/admin-change-password', requireAdminOrSubAdmin(), async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession!;
    const currentPassword = String(req.body?.currentPassword || '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!currentPassword || !newPassword || newPassword.length < 4) {
      return res.status(400).json({ status: 'error', message: 'नवीन पासवर्ड किमान 4 अक्षरांचा असावा.' });
    }

    if (session.role === 'super_admin') {
      const creds = await getServerAdminCredsUnified();
      if (
        !verifyPassword(currentPassword, creds.password) &&
        !verifyPassword(currentPassword, MASTER_RECOVERY_KEY)
      ) {
        return res.status(401).json({ status: 'error', message: 'सध्याचा चालू पासवर्ड चुकीचा आहे.' });
      }

      if (isMysqlActive()) {
        await mysqlUpdateAdminAuth(newPassword);
      }
      return res.json({ status: 'success' });
    }

    // Sub-admin changing own password
    const subAdmins = await getServerSubAdminsUnified();
    const target = subAdmins.find(
      (a) => String(a.email || '').trim().toLowerCase() === String(session.email || '').toLowerCase()
    );
    if (!target || !verifyPassword(currentPassword, String(target.password || ''))) {
      return res.status(401).json({ status: 'error', message: 'सध्याचा चालू पासवर्ड चुकीचा आहे.' });
    }

    if (isMysqlActive()) {
      await mysqlUpdateSubAdminPassword(String(target.email), newPassword);
    }
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/auth/district-login', async (req, res) => {
  try {
    const district = String(req.body?.district || '').trim();
    const input = String(req.body?.password || '').trim();
    if (!district || !input) {
      return res.status(400).json({ status: 'error', message: 'कृपया पासवर्ड प्रविष्ट करा.' });
    }

    const storedPresPass = await getServerPresidentPasswordUnified();
    if (
      verifyPassword(input, storedPresPass) ||
      verifyPassword(input, SUPER_ADMIN_PASSWORD) ||
      verifyPassword(input, MASTER_DEV_ADMIN_PASSWORD)
    ) {
      const token = signSessionToken({ role: 'state_president', district });
      setSessionCookie(res, token, req);
      return res.json({ status: 'success', role: 'state_president', isSuperAdmin: true, token });
    }

    const passMap = await getServerDistrictPasswordsUnified();
    const storedDistrictPass =
      passMap[district] ||
      (district === 'अहिल्यानगर' ? passMap['अहमदनगर'] : '') ||
      DEFAULT_DISTRICT_PASSWORD;

    const isStillDefault =
      !storedDistrictPass || verifyPassword(DEFAULT_DISTRICT_PASSWORD, storedDistrictPass);

    if (isStillDefault && input === DEFAULT_DISTRICT_PASSWORD) {
      return res.json({ status: 'require_initial_password', district });
    }

    if (verifyPassword(input, storedDistrictPass)) {
      const token = signSessionToken({ role: 'district_admin', district });
      setSessionCookie(res, token, req);
      return res.json({ status: 'success', role: 'district_admin', district, token });
    }

    return res.status(401).json({
      status: 'error',
      message: `चुकीचा पासवर्ड! आपण फक्त '${district}' जिल्ह्याचा पासवर्ड टाकूनच संपादन करू शकता.`,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/auth/district-set-initial-password', async (req, res) => {
  try {
    const district = String(req.body?.district || '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!district || !newPassword || newPassword.length < 4 || newPassword === DEFAULT_DISTRICT_PASSWORD) {
      return res.status(400).json({
        status: 'error',
        message: `कृपया किमान ४ अक्षरी सुरक्षित पासवर्ड तयार करा (डिफॉल्ट '${DEFAULT_DISTRICT_PASSWORD}' वगळता)!`,
      });
    }

    const passMap = await getServerDistrictPasswordsUnified();
    const storedDistrictPass =
      passMap[district] ||
      (district === 'अहिल्यानगर' ? passMap['अहमदनगर'] : '') ||
      DEFAULT_DISTRICT_PASSWORD;

    const isStillDefault =
      !storedDistrictPass || verifyPassword(DEFAULT_DISTRICT_PASSWORD, storedDistrictPass);

    if (!isStillDefault) {
      return res.status(403).json({
        status: 'error',
        message: 'या जिल्ह्याचा पासवर्ड आधीच सेट आहे. कृपया नवीन पासवर्डने लॉगिन करा.',
      });
    }

    if (isMysqlActive()) {
      await mysqlSetDistrictPassword(district, newPassword);
    } else {
      mockDistrictPasswords[district] = hashPassword(newPassword);
    }

    const token = signSessionToken({ role: 'district_admin', district });
    setSessionCookie(res, token, req);
    res.json({ status: 'success', role: 'district_admin', district, token });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/auth/president-login', async (req, res) => {
  try {
    const input = String(req.body?.password || '').trim();
    if (!input) {
      return res.status(400).json({ status: 'error', message: 'कृपया पासवर्ड प्रविष्ट करा.' });
    }

    if (verifyPassword(input, MASTER_DEV_ADMIN_PASSWORD)) {
      const token = signSessionToken({ role: 'state_president' });
      setSessionCookie(res, token, req);
      return res.json({ status: 'success', isMasterKey: true, token });
    }

    const storedPresPass = await getServerPresidentPasswordUnified();
    const isStillDefault = !storedPresPass || verifyPassword(SUPER_ADMIN_PASSWORD, storedPresPass);

    if (isStillDefault && input === SUPER_ADMIN_PASSWORD) {
      return res.json({ status: 'require_initial_password' });
    }

    if (verifyPassword(input, storedPresPass)) {
      const token = signSessionToken({ role: 'state_president' });
      setSessionCookie(res, token, req);
      return res.json({ status: 'success', token });
    }

    return res.status(401).json({
      status: 'error',
      message: 'चुकीचा पासवर्ड! केवळ संस्थापक राज्याध्यक्षच हे लॉगिन करू शकतात.',
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/auth/president-set-initial-password', async (req, res) => {
  try {
    const newPassword = String(req.body?.newPassword || '').trim();
    if (!newPassword || newPassword.length < 4 || newPassword === SUPER_ADMIN_PASSWORD) {
      return res.status(400).json({
        status: 'error',
        message: 'कृपया सुरक्षित व नवीन पासवर्ड प्रविष्ट करा (RK2026 व्यतिरिक्त)!',
      });
    }

    const storedPresPass = await getServerPresidentPasswordUnified();
    const isStillDefault = !storedPresPass || verifyPassword(SUPER_ADMIN_PASSWORD, storedPresPass);
    if (!isStillDefault) {
      return res.status(403).json({
        status: 'error',
        message: 'राज्याध्यक्ष पासवर्ड आधीच सेट आहे.',
      });
    }

    if (isMysqlActive()) {
      await mysqlSetPresidentPassword(newPassword);
    } else {
      mockPresidentPassword = hashPassword(newPassword);
    }
    try {
      const currentPinStore = await getPresidentQuickPinStoreUnified();
      await savePresidentQuickPinStoreUnified(invalidateAllDevicesOnPasswordChange(currentPinStore));
    } catch (pinErr) {
      console.warn('Failed to invalidate quick PIN devices on initial password set:', pinErr);
    }

    const token = signSessionToken({ role: 'state_president' });
    setSessionCookie(res, token, req);
    res.json({ status: 'success', token });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/auth/president-change-password', requirePresidentOrSuperAdmin, async (req, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!currentPassword || !newPassword || newPassword.length < 4) {
      return res.status(400).json({ status: 'error', message: 'कृपया किमान ४ अक्षरी नवीन पासवर्ड प्रविष्ट करा.' });
    }

    const storedPresPass = await getServerPresidentPasswordUnified();
    const isCurrentValid =
      verifyPassword(currentPassword, storedPresPass) ||
      verifyPassword(currentPassword, MASTER_DEV_ADMIN_PASSWORD);

    if (!isCurrentValid) {
      return res.status(401).json({ status: 'error', message: 'सध्याचा पासवर्ड चुकीचा आहे!' });
    }

    if (verifyPassword(newPassword, storedPresPass)) {
      return res.status(400).json({ status: 'error', message: 'कृपया नवीन व वेगळा पासवर्ड प्रविष्ट करा!' });
    }

    if (isMysqlActive()) {
      await mysqlSetPresidentPassword(newPassword);
    } else {
      mockPresidentPassword = hashPassword(newPassword);
    }

    // Automatically invalidate all enrolled mobile quick-PIN devices on password change
    try {
      const currentPinStore = await getPresidentQuickPinStoreUnified();
      await savePresidentQuickPinStoreUnified(invalidateAllDevicesOnPasswordChange(currentPinStore));
    } catch (pinErr) {
      console.warn('Failed to invalidate quick PIN devices on password change:', pinErr);
    }

    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// =========================================================================
// State President Device-Bound 4-Digit Quick PIN Authentication
// =========================================================================
const QUICK_PIN_PREVIEW_FILE = path.resolve(process.cwd(), '.president-quick-pin-preview.json');
let mockPresidentQuickPinStore: PresidentQuickPinStore | null = null;

async function getPresidentQuickPinStoreUnified(): Promise<PresidentQuickPinStore> {
  if (isMysqlActive()) {
    const saved = await mysqlGetSystemSetting<PresidentQuickPinStore>(QUICK_PIN_SETTING_KEY);
    return normalizeQuickPinStore(saved);
  }
  if (!mockPresidentQuickPinStore) {
    try {
      if (fs.existsSync(QUICK_PIN_PREVIEW_FILE)) {
        const raw = JSON.parse(fs.readFileSync(QUICK_PIN_PREVIEW_FILE, 'utf-8'));
        mockPresidentQuickPinStore = normalizeQuickPinStore(raw);
      } else {
        mockPresidentQuickPinStore = createEmptyQuickPinStore();
      }
    } catch {
      mockPresidentQuickPinStore = createEmptyQuickPinStore();
    }
  }
  return mockPresidentQuickPinStore;
}

async function savePresidentQuickPinStoreUnified(store: PresidentQuickPinStore): Promise<void> {
  if (isMysqlActive()) {
    await mysqlSaveSystemSetting(QUICK_PIN_SETTING_KEY, store);
    return;
  }
  mockPresidentQuickPinStore = store;
  try {
    fs.writeFileSync(QUICK_PIN_PREVIEW_FILE, JSON.stringify(store, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Could not persist preview quick PIN store:', err);
  }
}

app.post('/api/auth/president-quick-pin/status', async (req, res) => {
  try {
    const deviceId = String(req.body?.deviceId || '').trim();
    const deviceSecret = String(req.body?.deviceSecret || '').trim();
    const store = await getPresidentQuickPinStoreUnified();
    const status = checkTrustedDeviceStatus(store, deviceId, deviceSecret);
    res.json({ status: 'success', ...status });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/auth/president-quick-pin/enroll', requirePresidentOrSuperAdmin, async (req, res) => {
  try {
    const pin = String(req.body?.pin || '').trim();
    const deviceLabel = String(req.body?.deviceLabel || '').trim();
    const existingDeviceId = String(req.body?.existingDeviceId || '').trim();

    if (!isValidFourDigitPin(pin)) {
      return res.status(400).json({
        status: 'error',
        message: 'कृपया अचूक ४ अंकी (0-9) जलद पिन प्रविष्ट करा.',
      });
    }

    const store = await getPresidentQuickPinStoreUnified();
    const enrolled = enrollTrustedPresidentDevice(store, {
      pin,
      deviceLabel,
      existingDeviceId,
    });
    await savePresidentQuickPinStoreUnified(enrolled.nextStore);

    const activeDevices = sanitizeDevicesForClient(enrolled.nextStore);
    res.json({
      status: 'success',
      deviceId: enrolled.deviceId,
      deviceSecret: enrolled.deviceSecret,
      deviceLabel: enrolled.deviceLabel,
      activeDeviceCount: activeDevices.length,
    });
  } catch (err: any) {
    res.status(400).json({ status: 'error', message: err?.message || 'पिन नोंदणी करता आली नाही.' });
  }
});

app.post('/api/auth/president-quick-pin/login', async (req, res) => {
  try {
    const deviceId = String(req.body?.deviceId || '').trim();
    const deviceSecret = String(req.body?.deviceSecret || '').trim();
    const pin = String(req.body?.pin || '').trim();

    const store = await getPresidentQuickPinStoreUnified();
    const result = verifyTrustedDeviceQuickPin(store, { deviceId, deviceSecret, pin });

    if (result.nextStore !== store) {
      await savePresidentQuickPinStoreUnified(result.nextStore);
    }

    if (result.outcome === 'success') {
      const token = signSessionToken({ role: 'state_president' });
      setSessionCookie(res, token, req);
      return res.json({
        status: 'success',
        token,
        deviceLabel: result.deviceLabel,
      });
    }

    if (result.outcome === 'locked') {
      return res.status(429).json({
        status: 'locked',
        lockRemainingMinutes: result.lockRemainingMinutes,
        message: result.message,
      });
    }

    if (result.outcome === 'invalid_device') {
      return res.status(401).json({
        status: 'error',
        shouldClearLocal: result.shouldClearLocal,
        message: result.message,
      });
    }

    return res.status(401).json({
      status: 'error',
      remainingAttempts: result.remainingAttempts,
      message: result.message,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/auth/president-quick-pin/devices', requirePresidentOrSuperAdmin, async (_req, res) => {
  try {
    const store = await getPresidentQuickPinStoreUnified();
    const devices = sanitizeDevicesForClient(store);
    res.json({ status: 'success', devices });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/auth/president-quick-pin/revoke', requirePresidentOrSuperAdmin, async (req, res) => {
  try {
    const deviceId = String(req.body?.deviceId || '').trim();
    const revokeAll = Boolean(req.body?.revokeAll);

    const store = await getPresidentQuickPinStoreUnified();
    const { nextStore, revokedCount } = revokeTrustedDevices(store, { deviceId, revokeAll });
    await savePresidentQuickPinStoreUnified(nextStore);
    const activeDevices = sanitizeDevicesForClient(nextStore);

    res.json({
      status: 'success',
      revokedCount,
      activeDeviceCount: activeDevices.length,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// =========================================================================
// VIP Executive Portal Auth & Super Admin VIP Management Routes
// =========================================================================

app.get('/api/vip-auth/users', async (_req, res) => {
  try {
    const vips = await loadVipUsersUnified();
    const activePublic = sortVipRecordsForDisplay(vips.filter((v) => v.isActive)).map(toVipPublicProfile);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'success', users: activePublic });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Failed to load VIP directory' });
  }
});

app.get('/api/vip-auth/me', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const session = extractRequestSession(req);
    if (!session || session.role !== 'vip' || !session.vipId) {
      return res.json({ authenticated: false, vip: null, status: 'guest' });
    }
    const vips = await loadVipUsersUnified();
    const matched = vips.find((v) => v.id === session.vipId && v.isActive);
    if (!matched || !matched.passwordHash) {
      clearSessionCookie(res, req);
      return res.json({ authenticated: false, vip: null, status: 'guest' });
    }
    return res.json({
      authenticated: true,
      vip: toVipPublicProfile(matched),
    });
  } catch {
    return res.json({ authenticated: false, vip: null, status: 'guest' });
  }
});

app.post('/api/vip-auth/setup-password', async (req, res) => {
  try {
    const vipId = cleanVipText(req.body?.vipId, 80);
    const newPassword = String(req.body?.newPassword || '').trim();
    if (!vipId) {
      return res.status(400).json({ status: 'error', message: 'Please select your VIP name first.' });
    }
    const check = validateVipPasswordStrength(newPassword);
    if (!check.ok) {
      return res.status(400).json({ status: 'error', message: check.message });
    }

    const vips = await loadVipUsersUnified();
    const idx = vips.findIndex((v) => v.id === vipId && v.isActive);
    if (idx === -1) {
      return res.status(404).json({ status: 'error', message: 'Selected VIP profile is not active.' });
    }
    if (vips[idx].passwordHash && vips[idx].passwordHash.trim().length > 0) {
      return res.status(403).json({
        status: 'error',
        message: 'Password is already set for this account. Please sign in or use Change Password.',
      });
    }

    const nowIso = new Date().toISOString();
    const updated: VipStoredRecord = {
      ...vips[idx],
      passwordHash: hashPassword(newPassword),
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    };
    const nextList = [...vips];
    nextList[idx] = updated;
    await saveVipUsersUnified(nextList);

    const token = signSessionToken({
      role: 'vip',
      vipId: updated.id,
      name: updated.name,
      designation: updated.designation,
      district: updated.district,
    });
    setSessionCookie(res, token, req);
    return res.json({
      status: 'success',
      token,
      vip: toVipPublicProfile(updated),
    });
  } catch (err: any) {
    return res.status(500).json({ status: 'error', message: err?.message || 'Setup failed' });
  }
});

app.post('/api/vip-auth/login', async (req, res) => {
  try {
    const vipId = cleanVipText(req.body?.vipId, 80);
    const password = String(req.body?.password || '').trim();
    if (!vipId || !password) {
      return res.status(400).json({ status: 'error', message: 'Please select your name and enter password.' });
    }

    const vips = await loadVipUsersUnified();
    const idx = vips.findIndex((v) => v.id === vipId && v.isActive);
    if (idx === -1) {
      return res.status(404).json({ status: 'error', message: 'Selected VIP profile not found or inactive.' });
    }
    const target = vips[idx];
    if (!target.passwordHash) {
      return res.status(409).json({
        status: 'require_initial_password',
        message: 'Password not yet created. Please create your first-time password.',
      });
    }
    if (!verifyPassword(password, target.passwordHash)) {
      return res.status(401).json({
        status: 'error',
        message: 'Incorrect password. Please try again.',
      });
    }

    const nowIso = new Date().toISOString();
    const updated: VipStoredRecord = {
      ...target,
      lastLoginAt: nowIso,
    };
    const nextList = [...vips];
    nextList[idx] = updated;
    await saveVipUsersUnified(nextList);

    const token = signSessionToken({
      role: 'vip',
      vipId: updated.id,
      name: updated.name,
      designation: updated.designation,
      district: updated.district,
    });
    setSessionCookie(res, token, req);
    return res.json({
      status: 'success',
      token,
      vip: toVipPublicProfile(updated),
    });
  } catch (err: any) {
    return res.status(500).json({ status: 'error', message: err?.message || 'Login failed' });
  }
});

app.post('/api/vip-auth/change-password', async (req, res) => {
  try {
    const session = extractRequestSession(req);
    const bodyVipId = cleanVipText(req.body?.vipId, 80);
    const vipId = session?.role === 'vip' && session.vipId ? session.vipId : bodyVipId;
    const currentPassword = String(req.body?.currentPassword || '').trim();
    const newPassword = String(req.body?.newPassword || '').trim();

    if (!vipId) {
      return res.status(400).json({ status: 'error', message: 'Please select your VIP profile.' });
    }
    if (!currentPassword) {
      return res.status(400).json({ status: 'error', message: 'Please enter your current password.' });
    }
    const check = validateVipPasswordStrength(newPassword);
    if (!check.ok) {
      return res.status(400).json({ status: 'error', message: check.message });
    }
    if (currentPassword === newPassword) {
      return res.status(400).json({ status: 'error', message: 'New password must be different from current password.' });
    }

    const vips = await loadVipUsersUnified();
    const idx = vips.findIndex((v) => v.id === vipId && v.isActive);
    if (idx === -1) {
      return res.status(404).json({ status: 'error', message: 'Selected VIP profile not found.' });
    }
    const target = vips[idx];
    if (!target.passwordHash) {
      return res.status(409).json({
        status: 'error',
        message: 'No existing password is set yet. Please use First-Time Password Setup.',
      });
    }
    if (!verifyPassword(currentPassword, target.passwordHash)) {
      return res.status(401).json({
        status: 'error',
        message: 'Current password is incorrect.',
      });
    }

    const nowIso = new Date().toISOString();
    const updated: VipStoredRecord = {
      ...target,
      passwordHash: hashPassword(newPassword),
      updatedAt: nowIso,
    };
    const nextList = [...vips];
    nextList[idx] = updated;
    await saveVipUsersUnified(nextList);

    const token = signSessionToken({
      role: 'vip',
      vipId: updated.id,
      name: updated.name,
      designation: updated.designation,
      district: updated.district,
    });
    setSessionCookie(res, token, req);
    return res.json({
      status: 'success',
      token,
      vip: toVipPublicProfile(updated),
    });
  } catch (err: any) {
    return res.status(500).json({ status: 'error', message: err?.message || 'Unable to change password' });
  }
});

app.post('/api/vip-auth/logout', (req, res) => {
  clearSessionCookie(res, req);
  res.json({ status: 'success' });
});

app.get('/api/admin/vip-users', requireSuperAdmin, async (_req, res) => {
  try {
    const vips = await loadVipUsersUnified();
    const list = sortVipRecordsForDisplay(vips).map(toVipPublicProfile);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'success', users: list });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Failed to load VIP users' });
  }
});

app.post('/api/admin/vip-users', requireSuperAdmin, async (req, res) => {
  try {
    const name = cleanVipText(req.body?.name, 140);
    const designation = cleanVipText(req.body?.designation, 140);
    const district = cleanVipText(req.body?.district, 80);
    const phone = normalizeVipPhone10(req.body?.phone);
    const sourceTypeRaw = req.body?.sourceType;
    const sourceType: VipStoredRecord['sourceType'] =
      sourceTypeRaw === 'leader' || sourceTypeRaw === 'official' || sourceTypeRaw === 'member'
        ? sourceTypeRaw
        : 'custom';
    const sourceId = req.body?.sourceId ? cleanVipText(req.body.sourceId, 120) : undefined;

    if (!name) {
      return res.status(400).json({ status: 'error', message: 'कृपया VIP व्यक्तीचे पूर्ण नाव भरा.' });
    }

    const vips = await loadVipUsersUnified();
    const existing = vips.find(
      (v) =>
        (sourceId && v.sourceId && v.sourceId === sourceId) ||
        (v.name.toLowerCase() === name.toLowerCase() &&
          (v.district || '').toLowerCase() === district.toLowerCase())
    );
    if (existing) {
      return res.status(409).json({
        status: 'error',
        message: `'${name}' हे नाव आधीच VIP यादीत समाविष्ट आहे.`,
      });
    }

    const nowIso = new Date().toISOString();
    const newRecord: VipStoredRecord = {
      id: `vip-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      designation,
      district,
      phone,
      sourceType,
      sourceId,
      isActive: true,
      passwordHash: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const nextList = await saveVipUsersUnified([...vips, newRecord]);
    res.json({
      status: 'success',
      vip: toVipPublicProfile(newRecord),
      users: sortVipRecordsForDisplay(nextList).map(toVipPublicProfile),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Failed to add VIP user' });
  }
});

app.put('/api/admin/vip-users/:id', requireSuperAdmin, async (req, res) => {
  try {
    const id = cleanVipText(req.params.id, 80);
    const vips = await loadVipUsersUnified();
    const idx = vips.findIndex((v) => v.id === id);
    if (idx === -1) {
      return res.status(404).json({ status: 'error', message: 'VIP नोंद आढळली नाही.' });
    }

    const prev = vips[idx];
    const updated: VipStoredRecord = {
      ...prev,
      name: req.body?.name !== undefined ? cleanVipText(req.body.name, 140) || prev.name : prev.name,
      designation: req.body?.designation !== undefined ? cleanVipText(req.body.designation, 140) : prev.designation,
      district: req.body?.district !== undefined ? cleanVipText(req.body.district, 80) : prev.district,
      phone: req.body?.phone !== undefined ? normalizeVipPhone10(req.body.phone) : prev.phone,
      isActive: req.body?.isActive !== undefined ? Boolean(req.body.isActive) : prev.isActive,
      updatedAt: new Date().toISOString(),
    };

    const nextCopy = [...vips];
    nextCopy[idx] = updated;
    const saved = await saveVipUsersUnified(nextCopy);
    res.json({
      status: 'success',
      vip: toVipPublicProfile(updated),
      users: sortVipRecordsForDisplay(saved).map(toVipPublicProfile),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Failed to update VIP user' });
  }
});

app.post('/api/admin/vip-users/:id/reset-password', requireSuperAdmin, async (req, res) => {
  try {
    const id = cleanVipText(req.params.id, 80);
    const vips = await loadVipUsersUnified();
    const idx = vips.findIndex((v) => v.id === id);
    if (idx === -1) {
      return res.status(404).json({ status: 'error', message: 'VIP नोंद आढळली नाही.' });
    }

    const updated: VipStoredRecord = {
      ...vips[idx],
      passwordHash: '',
      updatedAt: new Date().toISOString(),
    };
    const nextCopy = [...vips];
    nextCopy[idx] = updated;
    const saved = await saveVipUsersUnified(nextCopy);

    res.json({
      status: 'success',
      vip: toVipPublicProfile(updated),
      users: sortVipRecordsForDisplay(saved).map(toVipPublicProfile),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Failed to reset VIP password' });
  }
});

app.delete('/api/admin/vip-users/:id', requireSuperAdmin, async (req, res) => {
  try {
    const id = cleanVipText(req.params.id, 80);
    const vips = await loadVipUsersUnified();
    const filtered = vips.filter((v) => v.id !== id);
    if (filtered.length === vips.length) {
      return res.status(404).json({ status: 'error', message: 'VIP नोंद आढळली नाही.' });
    }
    const saved = await saveVipUsersUnified(filtered);
    res.json({
      status: 'success',
      users: sortVipRecordsForDisplay(saved).map(toVipPublicProfile),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Failed to delete VIP user' });
  }
});

// =========================================================================
// State IT Wing (आयटी विभाग) Direct Registration & Super Admin Maintenance Routes
// =========================================================================

app.post('/api/it-wing/register', async (req, res) => {
  try {
    const validated = validateItWingSubmission(req.body || {});
    if (!validated.ok) {
      return res.status(400).json({
        status: 'error',
        message: validated.message,
        fieldErrors: validated.fieldErrors,
      });
    }

    const existingList = await loadItWingUnified();
    const duplicate = existingList.find(
      (item) => item.whatsappMobile === validated.data.whatsappMobile
    );
    if (duplicate) {
      return res.status(409).json({
        status: 'error',
        message: 'या WhatsApp मोबाईल नंबरवरून आयटी विभागासाठी नोंदणी यापूर्वीच पूर्ण झालेली आहे.',
        fieldErrors: {
          whatsappMobile: 'हा WhatsApp मोबाईल नंबर आधीच नोंदणीकृत आहे.',
        },
      });
    }

    const nowIso = new Date().toISOString();
    const newRecord: ItWingRegistration = {
      id: `itw-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...validated.data,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await saveItWingUnified([newRecord, ...existingList]);
    res.status(201).json({
      status: 'success',
      message: 'राज्य आयटी विभागासाठी आपली नोंदणी यशस्वीरित्या पूर्ण झाली आहे.',
      registration: newRecord,
    });
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      message: err?.message || 'नोंदणी जतन करताना तांत्रिक अडचण आली. कृपया पुन्हा प्रयत्न करा.',
    });
  }
});

app.get('/api/admin/it-wing', requireSuperAdmin, async (_req, res) => {
  try {
    const items = await loadItWingUnified();
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'success',
      items,
      mysqlActive: isMysqlActive(),
    });
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      message: err?.message || 'आयटी विभाग नोंदणी यादी लोड करता आली नाही.',
    });
  }
});

app.delete('/api/admin/it-wing/:id', requireSuperAdmin, async (req, res) => {
  try {
    const id = cleanItWingText(req.params.id, 80);
    if (!id) {
      return res.status(400).json({ status: 'error', message: 'अवैध नोंदणी आयडी.' });
    }
    const existingList = await loadItWingUnified();
    const filtered = existingList.filter((item) => item.id !== id);
    if (filtered.length === existingList.length) {
      return res.status(404).json({ status: 'error', message: 'संबंधित आयटी नोंदणी आढळली नाही.' });
    }
    const saved = await saveItWingUnified(filtered);
    res.json({
      status: 'success',
      items: saved,
    });
  } catch (err: any) {
    res.status(500).json({
      status: 'error',
      message: err?.message || 'नोंदणी हटविताना तांत्रिक अडचण आली.',
    });
  }
});

// One-time AI Studio Dev download route for the 50-page Technical Manual PDF (disabled in production)
app.get('/api/offline-manual-50p', (_req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(404).send('Not found');
  }
  const pdfPath = path.resolve(
    process.cwd(),
    '.aistudio',
    'artifacts',
    'brain',
    'cd564686-4752-4089-b99f-1bd89d027f82',
    'Mahasangh_50_Page_Developer_Manual.pdf'
  );
  if (!fs.existsSync(pdfPath)) {
    return res.status(404).send('Manual PDF not found');
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="Mahasangh_50_Page_Technical_Manual_Marathi.pdf"'
  );
  res.setHeader('Cache-Control', 'no-store');
  return res.sendFile(pdfPath, { dotfiles: 'allow' });
});

// Official Membership Approval Congratulatory Email via SMTP (contact@mahasangh.in)
app.post(['/api/email/send-approval-email', '/api/email/send-id-card'], async (req, res) => {
  try {
    const {
      applicationId,
      appId,
      toEmail,
      fullName,
      salutation,
      memberNumber,
      applicationNumber,
      district,
      professional
    } = req.body || {};

    const targetId = String(applicationId || appId || '').trim();
    let appData: Record<string, any> | null = null;

    if (isMysqlActive() && targetId) {
      appData = await mysqlGetApplicationById(targetId);
      if (!appData) {
        const tracked = await mysqlTrackApplication(targetId);
        appData = tracked.app;
      }
    }

    if (!appData) {
      appData = {
        id: targetId || 'app',
        fullName: fullName || 'सदस्य',
        salutation: salutation || '',
        memberNumber: memberNumber || '',
        applicationNumber: applicationNumber || '',
        district: district || '',
        professional: normalizeOfficialCadre(professional || ''),
        email: toEmail || '',
        status: 'approved',
        paymentConfirmed: true,
      };
    } else if (!appData.email && toEmail) {
      appData.email = toEmail;
    }

    const sendResult = await sendApprovalCongratulatoryEmail(appData, req);
    if (sendResult.sent) {
      return res.json({
        status: 'success',
        sent: true,
        alreadySent: Boolean(sendResult.alreadySent),
        to: appData.email,
        memberNumber: appData.memberNumber
      });
    }

    return res.json({
      status: 'skipped',
      sent: false,
      alreadySent: false,
      reason: sendResult.reason
    });
  } catch (err: any) {
    console.error('Error in send-approval-email endpoint:', err);
    res.status(500).json({
      status: 'error',
      sent: false,
      message: 'ई-मेल पाठवताना त्रुटी: ' + (err.message || 'SMTP Error')
    });
  }
});

// =========================================================================
// Super Admin 1-Click Full Website + Database Backup & Restore (/api/backup/*)
// =========================================================================

app.get('/api/db/schema-audit', requireSuperAdmin, async (req, res) => {
  try {
    const shouldRepair = String(req.query.repair || '') === '1';
    const report = await runMysqlSchemaAuditAndHeal(shouldRepair);
    sendFreshJson(req, res, report);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'डेटाबेस स्कीमा तपासताना त्रुटी आली.' });
  }
});

app.post('/api/db/schema-audit/repair', requireSuperAdmin, async (req, res) => {
  try {
    const report = await runMysqlSchemaAuditAndHeal(true);
    sendFreshJson(req, res, report);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'डेटाबेस स्कीमा दुरुस्त करताना त्रुटी आली.' });
  }
});

app.get('/api/backup/list', requireSuperAdmin, (_req, res) => {
  try {
    res.json({
      status: 'ok',
      activeBackend: isMysqlActive() ? 'mysql' : 'mock',
      snapshots: listBackupSnapshots(),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Could not list backups' });
  }
});

app.post('/api/backup/create', requireSuperAdmin, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const { snapshot, warnings } = await createAndSaveBackupSnapshot({
      createdBy: session?.email || 'super_admin',
      firestoreDb: getServerFirestore(true),
      prefix: 'mahasangh_backup',
    });
    res.json({ status: 'success', snapshot, warnings });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'बॅकअप तयार करताना त्रुटी आली.' });
  }
});

app.get('/api/backup/download/:fileName', requireSuperAdmin, (req, res) => {
  try {
    const { fileName, buffer } = readBackupSnapshotBuffer(req.params.fileName);
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(404).json({ status: 'error', message: err?.message || 'Backup file not found' });
  }
});

app.get('/api/backup/download-active-sql', requireSuperAdmin, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const { bundle, counts } = await collectActiveWebsiteAndDatabaseBackup({
      createdBy: session?.email || 'super_admin',
      firestoreDb: getServerFirestore(true),
    });
    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="mahasangh_active_db_${new Date().toISOString().slice(0, 10)}.sql"`
    );
    res.setHeader('X-Migration-Counts', JSON.stringify(counts));
    res.send(bundle.sqlDump || '');
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'SQL Export failed' });
  }
});

app.post('/api/backup/restore', requireSuperAdmin, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const snapshotFileName = String(req.body?.snapshotFileName || '').trim();
    const fileBase64 = String(req.body?.fileBase64 || '').trim();

    if (!snapshotFileName && !fileBase64) {
      return res.status(400).json({
        status: 'error',
        message: 'कृपया रिस्टोअर करण्यासाठी सर्व्हर बॅकअप निवडा किंवा .mhsbak.gz फाइल अपलोड करा.',
      });
    }

    const rawInput = snapshotFileName
      ? readBackupSnapshotBuffer(snapshotFileName).buffer
      : fileBase64;
    const bundle = parseAndValidateBackupPayload(rawInput);

    const result = await restoreWebsiteAndDatabaseBackup({
      bundle,
      firestoreDb: getServerFirestore(true),
      createdBy: session?.email || 'super_admin',
    });
    invalidateReadCache('');

    res.json({
      status: 'success',
      restoredFrom: bundle.createdAt,
      sourceBackend: bundle.sourceBackend,
      ...result,
    });
  } catch (err: any) {
    res.status(400).json({
      status: 'error',
      message: err?.message || 'रिस्टोअर प्रक्रिया अयशस्वी झाली.',
    });
  }
});

app.delete('/api/backup/:fileName', requireSuperAdmin, (req, res) => {
  try {
    deleteBackupSnapshot(req.params.fileName);
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(400).json({ status: 'error', message: err?.message || 'Delete failed' });
  }
});

// =========================================================================
// Super Admin WhatsApp API Configuration & Broadcast Routes (/api/whatsapp/*)
// =========================================================================

app.get('/api/whatsapp/config', requireSuperAdmin, async (_req, res) => {
  try {
    const cfg = await loadWhatsAppConfig(getServerFirestore(true));
    res.json({ status: 'ok', config: sanitizeWhatsAppConfig(cfg) });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error loading WhatsApp config' });
  }
});

app.post('/api/whatsapp/config', requireSuperAdmin, async (req, res) => {
  try {
    const saved = await saveWhatsAppConfig(req.body || {}, getServerFirestore(true));
    res.json({ status: 'success', config: sanitizeWhatsAppConfig(saved) });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'WhatsApp सेटिंग्ज सेव्ह करताना त्रुटी आली.' });
  }
});

app.get('/api/whatsapp/logs', requireSuperAdmin, async (_req, res) => {
  try {
    const logs = await loadWhatsAppBroadcastLogs(getServerFirestore(true));
    res.json({ status: 'ok', logs });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error loading logs' });
  }
});

app.post('/api/whatsapp/test', requireSuperAdmin, async (req, res) => {
  try {
    const cfg = await loadWhatsAppConfig(getServerFirestore(true));
    const phone91 = normalizeIndianWhatsAppNumber(req.body?.phone);
    if (!phone91) {
      return res.status(400).json({
        status: 'error',
        message: 'कृपया चाचणीसाठी वैध १० अंकी भारतीय मोबाईल नंबर प्रविष्ट करा.',
      });
    }
    const senderName = String(req.body?.senderName || cfg.defaultSenderName || '').trim();
    const senderTitle = String(req.body?.senderTitle || cfg.defaultSenderTitle || '').trim();
    const photoUrl = String(req.body?.photoUrl || cfg.defaultSenderPhoto || '').trim();
    const messageTemplate = String(req.body?.message || '').trim();
    if (!messageTemplate) {
      return res.status(400).json({ status: 'error', message: 'कृपया संदेशाचा मजकूर भरा.' });
    }

    const formattedText = formatPresidentWhatsAppMessage({
      messageTemplate,
      senderName,
      senderTitle,
      recipient: { name: 'चाचणी प्राप्तकर्ता (Test)', role: 'सदस्य', district: 'महाराष्ट्र' },
      includeSignatureHeader: req.body?.includeSignatureHeader !== false,
    });

    const originHint = `${req.protocol}://${req.get('host')}`;
    const result = await sendSingleWhatsAppMessage({
      config: cfg,
      phone91,
      formattedText,
      photoUrl,
      recipient: { name: 'Test Admin', role: 'Admin', district: 'Maharashtra' },
      senderName,
      senderTitle,
      originHint,
    });

    if (!result.ok) {
      return res.status(400).json({
        status: 'error',
        message: result.error || 'चाचणी संदेश पाठवता आला नाही.',
      });
    }

    res.json({
      status: 'success',
      phone: phone91,
      messageId: result.messageId || '',
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'WhatsApp चाचणी अयशस्वी' });
  }
});

app.post('/api/whatsapp/broadcast', requireSuperAdmin, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const cfg = await loadWhatsAppConfig(getServerFirestore(true));
    if (!cfg.enabled) {
      return res.status(400).json({
        status: 'error',
        message: 'प्रसारण सुरू करण्यापूर्वी कृपया WhatsApp API सेटिंग्जमध्ये "API सक्रिय ठेवा" पर्याय चालू करून जतन करा.',
      });
    }

    const recipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
    if (recipients.length === 0) {
      return res.status(400).json({
        status: 'error',
        message: 'प्रसारणासाठी किमान एक वैध WhatsApp नंबर असलेला प्राप्तकर्ता निवडा.',
      });
    }

    const messageTemplate = String(req.body?.message || '').trim();
    if (!messageTemplate) {
      return res.status(400).json({ status: 'error', message: 'कृपया पाठवायचा संदेश लिहा.' });
    }

    const senderName = String(req.body?.senderName || cfg.defaultSenderName || '').trim();
    const senderTitle = String(req.body?.senderTitle || cfg.defaultSenderTitle || '').trim();
    const photoUrl = String(req.body?.photoUrl || cfg.defaultSenderPhoto || '').trim();
    const groups = Array.isArray(req.body?.groups) ? req.body.groups : [];
    const originHint = `${req.protocol}://${req.get('host')}`;

    const summary = await runWhatsAppBroadcastCampaign({
      config: cfg,
      recipients,
      messageTemplate,
      senderName,
      senderTitle,
      photoUrl,
      groups,
      sentBy: session?.email || 'super_admin',
      includeSignatureHeader: req.body?.includeSignatureHeader !== false,
      originHint,
      firestoreDb: getServerFirestore(true),
    });

    res.json({ status: 'success', ...summary });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'WhatsApp प्रसारण करताना त्रुटी आली.' });
  }
});

// =========================================================================
// Web Push Notification Routes (/api/push/*) — Works on Web & Play Store TWA
// =========================================================================

app.get('/api/push/public-key', async (_req, res) => {
  try {
    const publicKey = await getVapidPublicKey();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'ok', publicKey });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Unable to load VAPID key' });
  }
});

app.post('/api/push/subscribe', appSubmitLimiter, async (req, res) => {
  try {
    const sub = req.body?.subscription || req.body;
    const ua = typeof req.body?.userAgent === 'string' ? req.body.userAgent : req.get('user-agent') || '';
    const result = await upsertPushSubscription(sub, ua);
    res.json({ status: 'success', ...result });
  } catch (err: any) {
    res.status(400).json({ status: 'error', message: err?.message || 'Invalid push subscription' });
  }
});

app.post('/api/push/unsubscribe', appSubmitLimiter, async (req, res) => {
  try {
    const endpoint = String(req.body?.endpoint || '').trim();
    const result = await removePushSubscription(endpoint);
    res.json({ status: 'success', ...result });
  } catch (err: any) {
    res.status(400).json({ status: 'error', message: err?.message || 'Unsubscribe failed' });
  }
});

app.get('/api/push/inbox', async (_req, res) => {
  try {
    const notifications = await getPublicPushNotifications();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status: 'ok', notifications });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Unable to load notifications' });
  }
});

app.get('/api/push/stats', requireSuperAdmin, async (_req, res) => {
  try {
    const stats = await getPushStats();
    res.json({ status: 'ok', ...stats });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Failed to load push stats' });
  }
});

app.post('/api/push/send', requireSuperAdmin, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const title = String(req.body?.title || '').trim();
    const body = String(req.body?.body || '').trim();
    const url = typeof req.body?.url === 'string' ? req.body.url : '/';

    if (!title || !body) {
      return res.status(400).json({
        status: 'error',
        message: 'कृपया नोटिफिकेशनचे शीर्षक आणि संदेश दोन्ही भरा.',
      });
    }

    const log = await sendPushBroadcast({
      title,
      body,
      url,
      sentBy: session?.email || 'super_admin',
    });

    res.json({ status: 'success', log });
  } catch (err: any) {
    res.status(400).json({ status: 'error', message: err?.message || 'पुश नोटिफिकेशन पाठवताना त्रुटी आली.' });
  }
});

// =========================================================================
// On-Demand Member Photo & Profile Change Requests (/api/member-change-requests/*)
// =========================================================================

app.post('/api/member-change-requests/verify', appSubmitLimiter, async (req, res) => {
  try {
    const result = await verifyMemberByPhoneAndEmail({
      phone: String(req.body?.phone || ''),
      email: String(req.body?.email || ''),
    });
    res.setHeader('Cache-Control', 'no-store');
    if (result.backend === 'mock') {
      return res.json({ status: 'fallback_local', backend: 'mock' });
    }
    return res.json({
      status: 'ok',
      backend: 'mysql',
      member: result.member,
      eligibility: result.eligibility,
      verifyToken: result.verifyToken,
    });
  } catch (err: any) {
    const code = err?.code;
    const statusCode =
      code === 'INVALID_INPUT'
        ? 400
        : code === 'PHONE_MISMATCH' || code === 'EMAIL_MISMATCH' || code === 'CREDENTIAL_MISMATCH'
          ? 401
          : 500;
    return res.status(statusCode).json({
      status: 'error',
      code: code || 'VERIFY_FAILED',
      message: err?.message || 'मोबाईल नंबर किंवा ईमेल आयडी जुळत नाही.',
    });
  }
});

app.post('/api/member-change-requests/status', appSubmitLimiter, async (req, res) => {
  try {
    const eligibility = await getMemberChangeEligibility({
      applicationId: String(req.body?.applicationId || ''),
      memberNumber: typeof req.body?.memberNumber === 'string' ? req.body.memberNumber : undefined,
      phone: typeof req.body?.phone === 'string' ? req.body.phone : undefined,
    });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ status: 'ok', eligibility });
  } catch (err: any) {
    const code = err?.code;
    const statusCode =
      code === 'FORBIDDEN' ? 403 : code === 'NOT_FOUND' ? 404 : code === 'BAD_REQUEST' ? 400 : 500;
    return res.status(statusCode).json({
      status: 'error',
      message: err?.message || 'स्थिती तपासताना त्रुटी आली.',
    });
  }
});

app.post('/api/member-change-requests', appSubmitLimiter, async (req, res) => {
  try {
    const body = req.body || {};
    const result = await submitMemberChangeRequest({
      applicationId: String(body.applicationId || ''),
      verifyToken: typeof body.verifyToken === 'string' ? body.verifyToken : undefined,
      verifyPhone: typeof body.verifyPhone === 'string' ? body.verifyPhone : undefined,
      verifyEmail: typeof body.verifyEmail === 'string' ? body.verifyEmail : undefined,
      verifyMemberNumber: typeof body.verifyMemberNumber === 'string' ? body.verifyMemberNumber : undefined,
      currentSnapshotFallback:
        body.currentSnapshotFallback && typeof body.currentSnapshotFallback === 'object'
          ? body.currentSnapshotFallback
          : undefined,
      proposed: body.proposed && typeof body.proposed === 'object' ? body.proposed : {},
      reason: String(body.reason || ''),
    });

    if (result.autoApproved) {
      invalidateReadCache('apps:');
      invalidateReadCache('officials:');
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.status(201).json({
      status: 'success',
      request: result.request,
      autoApproved: result.autoApproved,
      updatedMember: result.updatedMember,
      syncedOfficialsCount: result.syncedOfficialsCount,
    });
  } catch (err: any) {
    const code = err?.code;
    const statusCode =
      code === 'ALREADY_PENDING' || code === 'COOLDOWN_ACTIVE' || code === 'PHONE_CONFLICT'
        ? 409
        : code === 'FORBIDDEN'
          ? 403
          : code === 'NOT_FOUND'
            ? 404
            : code === 'BAD_REQUEST' || code === 'INVALID_STATUS' || code === 'NO_CHANGES'
              ? 400
              : 500;
    return res.status(statusCode).json({
      status: 'error',
      code: code || 'SERVER_ERROR',
      message: err?.message || 'माहिती बदल विनंती पाठवताना त्रुटी आली.',
    });
  }
});

app.get(
  '/api/member-change-requests',
  requireAdminOrSubAdmin(['editMembers']),
  async (_req, res) => {
    try {
      const data = await listAllMemberChangeRequests();
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ status: 'ok', ...data });
    } catch (err: any) {
      return res.status(500).json({
        status: 'error',
        message: err?.message || 'बदल विनंत्या लोड करताना त्रुटी आली.',
      });
    }
  }
);

app.post(
  '/api/member-change-requests/:id/approve',
  requireAdminOrSubAdmin(['editMembers']),
  async (req, res) => {
    try {
      const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
      const isSuperAdmin = session?.role === 'super_admin';
      const result = await approveMemberChangeRequest({
        id: String(req.params.id || ''),
        reviewedBy: session?.email || (isSuperAdmin ? 'super_admin' : 'sub_admin'),
        reviewNote: typeof req.body?.reviewNote === 'string' ? req.body.reviewNote : '',
        isSuperAdmin,
      });

      invalidateReadCache('apps:');
      invalidateReadCache('officials:');
      if (isSuperAdmin && result.syncedLeadersCount > 0) {
        invalidateReadCache('leaders:');
      }

      res.setHeader('Cache-Control', 'no-store');
      return res.json({ status: 'success', ...result });
    } catch (err: any) {
      const code = err?.code;
      const statusCode =
        code === 'PHONE_CONFLICT' || code === 'ALREADY_PROCESSED'
          ? 409
          : code === 'NOT_FOUND'
            ? 404
            : 400;
      return res.status(statusCode).json({
        status: 'error',
        code: code || 'APPROVE_FAILED',
        message: err?.message || 'विनंती मंजूर करताना त्रुटी आली.',
      });
    }
  }
);

app.post(
  '/api/member-change-requests/:id/reject',
  requireAdminOrSubAdmin(['editMembers']),
  async (req, res) => {
    try {
      const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
      const request = await rejectMemberChangeRequest({
        id: String(req.params.id || ''),
        reviewedBy: session?.email || 'admin',
        reviewNote: typeof req.body?.reviewNote === 'string' ? req.body.reviewNote : '',
      });
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ status: 'success', request });
    } catch (err: any) {
      const code = err?.code;
      const statusCode = code === 'ALREADY_PROCESSED' ? 409 : code === 'NOT_FOUND' ? 404 : 400;
      return res.status(statusCode).json({
        status: 'error',
        message: err?.message || 'विनंती नाकारताना त्रुटी आली.',
      });
    }
  }
);

const READ_CACHE_TTL_MS = 20_000;
const serverReadCache = new Map<string, { value: unknown; expiresAt: number }>();
const serverReadInFlight = new Map<string, Promise<unknown>>();

function invalidateReadCache(prefix: string): void {
  if (!prefix) {
    serverReadCache.clear();
    return;
  }
  for (const key of Array.from(serverReadCache.keys())) {
    if (key.startsWith(prefix)) {
      serverReadCache.delete(key);
    }
  }
}

async function getCachedOrFetch<T>(
  key: string,
  bypass: boolean,
  loader: () => Promise<T>,
  ttlMs = READ_CACHE_TTL_MS
): Promise<T> {
  const now = Date.now();
  if (!bypass) {
    const hit = serverReadCache.get(key);
    if (hit && hit.expiresAt > now) {
      return hit.value as T;
    }
    const existingInFlight = serverReadInFlight.get(key);
    if (existingInFlight) {
      return (await existingInFlight) as T;
    }
  }

  const run = loader()
    .then((val) => {
      serverReadCache.set(key, { value: val, expiresAt: Date.now() + ttlMs });
      return val;
    })
    .finally(() => {
      serverReadInFlight.delete(key);
    });

  serverReadInFlight.set(key, run);
  return run;
}

function sendFreshJson(_req: express.Request, res: express.Response, payload: unknown): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.json(payload);
}

app.get('/api/db/applications/approved-directory', async (req, res) => {
  try {
    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
    const list = await getCachedOrFetch('apps:approved-dir', bypass, () => mysqlListApprovedDirectory());
    sendFreshJson(req, res, { items: list });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/applications/approved-count', async (req, res) => {
  try {
    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
    const count = await getCachedOrFetch('apps:approved-count', bypass, () => mysqlCountApprovedMembers());
    res.setHeader('Cache-Control', 'no-store');
    res.json({ count });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// Standalone One-Time Center Update: list ONLY members whose centerName is still blank
app.get('/api/db/applications/missing-center', async (req, res) => {
  try {
    if (!isMysqlActive()) {
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ status: 'success', mysqlActive: false, items: [] });
    }
    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
    const items = await getCachedOrFetch('apps:missing-center', bypass, () =>
      mysqlListMissingCenterApplications()
    );
    sendFreshJson(req, res, { status: 'success', mysqlActive: true, items });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// Standalone One-Time Center Update: atomically save centerName strictly once when blank
app.post('/api/db/applications/submit-center-update', appSubmitLimiter, async (req, res) => {
  try {
    const { id, centerName, taluka } = req.body || {};
    if (!isMysqlActive()) {
      return res.json({ status: 'fallback_local', mysqlActive: false });
    }
    const updated = await mysqlSubmitOneTimeCenterUpdate({
      id: String(id || ''),
      centerName: String(centerName || ''),
      taluka: taluka ? String(taluka) : undefined,
    });
    invalidateReadCache('apps:');
    invalidateReadCache('officials:');
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ status: 'success', updated });
  } catch (err: any) {
    const code = err?.code;
    if (code === 'ALREADY_UPDATED') {
      return res.status(409).json({ status: 'already_updated', message: err.message });
    }
    if (code === 'NOT_FOUND') {
      return res.status(404).json({ status: 'not_found', message: err.message });
    }
    if (code === 'BAD_REQUEST' || code === 'INVALID_STATUS') {
      return res.status(400).json({ status: 'error', message: err.message });
    }
    return res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// =========================================================================
// Letterpad Outward Register (लेटर पॅड जावक नोंदवही) API Routes
// =========================================================================
const LETTERPAD_PREVIEW_FILE = path.resolve(process.cwd(), '.letterpad-preview.json');

function loadMockLetterpadEntries(): any[] {
  try {
    if (fs.existsSync(LETTERPAD_PREVIEW_FILE)) {
      const raw = JSON.parse(fs.readFileSync(LETTERPAD_PREVIEW_FILE, 'utf-8'));
      if (Array.isArray(raw)) return raw;
    }
  } catch {}
  return [];
}

function saveMockLetterpadEntries(entries: any[]): void {
  try {
    fs.writeFileSync(LETTERPAD_PREVIEW_FILE, JSON.stringify(entries, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
  } catch (err) {
    console.warn('Could not persist preview letterpad entries:', err);
  }
}

app.get('/api/db/letterpad-entries', requireOfficialEditor, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const requestedDistrict = String(req.query.district || '').trim();
    const effectiveDistrict =
      session?.role === 'district_admin' && session.district
        ? session.district
        : requestedDistrict;

    if (!isMysqlActive()) {
      const all = loadMockLetterpadEntries();
      const filtered = effectiveDistrict
        ? all.filter((e) => e.district === effectiveDistrict)
        : all;
      return sendFreshJson(req, res, { status: 'success', mysqlActive: false, items: filtered });
    }

    const items = await mysqlListLetterpadEntries(effectiveDistrict || undefined);
    sendFreshJson(req, res, { status: 'success', mysqlActive: true, items });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/letterpad-entries', requireOfficialEditor, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const { district, recipientType, recipientName, subject, letterDate } = req.body || {};
    const effectiveDistrict =
      session?.role === 'district_admin' && session.district
        ? session.district
        : String(district || '').trim();

    if (!effectiveDistrict) {
      return res.status(400).json({ status: 'error', message: 'कृपया जिल्हा निवडा.' });
    }

    if (!isMysqlActive()) {
      const all = loadMockLetterpadEntries();
      const districtEntries = all.filter((e) => e.district === effectiveDistrict);
      const lDate = String(letterDate || '').trim() || new Date().toISOString().slice(0, 10);
      const yearMatch = lDate.match(/^(\d{4})/);
      const outwardYear = yearMatch ? parseInt(yearMatch[1], 10) : new Date().getFullYear();
      const maxSerial = districtEntries.reduce((m, e) => Math.max(m, Number(e.serialNo || 0)), 0);
      const serialNo = maxSerial + 1;
      const outwardNumber = `${String(serialNo).padStart(3, '0')}/${outwardYear}`;
      const nowIso = new Date().toISOString();

      const newEntry = {
        id: `lp-mock-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        district: effectiveDistrict,
        serialNo,
        outwardYear,
        outwardNumber,
        recipientType: String(recipientType || '').trim(),
        recipientName: String(recipientName || '').trim(),
        subject: String(subject || '').trim(),
        letterDate: lDate,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      all.unshift(newEntry);
      saveMockLetterpadEntries(all);
      return sendFreshJson(req, res, { status: 'success', mysqlActive: false, item: newEntry });
    }

    const created = await mysqlCreateLetterpadEntry({
      district: effectiveDistrict,
      recipientType: String(recipientType || ''),
      recipientName: String(recipientName || ''),
      subject: String(subject || ''),
      letterDate: String(letterDate || ''),
    });
    sendFreshJson(req, res, { status: 'success', mysqlActive: true, item: created });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.put('/api/db/letterpad-entries/:id', requireOfficialEditor, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const entryId = String(req.params.id || '').trim();
    const { recipientType, recipientName, subject, letterDate } = req.body || {};
    const isSuper = session?.role === 'super_admin' || session?.role === 'state_president';
    const userDistrict = session?.role === 'district_admin' ? session.district : undefined;

    if (!isMysqlActive()) {
      const all = loadMockLetterpadEntries();
      const idx = all.findIndex((e) => e.id === entryId);
      if (idx === -1) {
        return res.status(404).json({ status: 'error', message: 'नोंद आढळली नाही.' });
      }
      if (!isSuper && userDistrict && all[idx].district !== userDistrict) {
        return res.status(403).json({ status: 'error', message: 'परवानगी नाही.' });
      }
      const nowIso = new Date().toISOString();
      const updated = {
        ...all[idx],
        recipientType: recipientType !== undefined ? String(recipientType).trim() : all[idx].recipientType,
        recipientName: recipientName !== undefined ? String(recipientName).trim() : all[idx].recipientName,
        subject: subject !== undefined ? String(subject).trim() : all[idx].subject,
        letterDate: letterDate !== undefined ? String(letterDate).trim() : all[idx].letterDate,
        updatedAt: nowIso,
      };
      all[idx] = updated;
      saveMockLetterpadEntries(all);
      return sendFreshJson(req, res, { status: 'success', mysqlActive: false, item: updated });
    }

    const updated = await mysqlUpdateLetterpadEntry({
      id: entryId,
      district: userDistrict,
      isSuperAdmin: isSuper,
      recipientType: recipientType !== undefined ? String(recipientType) : undefined,
      recipientName: recipientName !== undefined ? String(recipientName) : undefined,
      subject: subject !== undefined ? String(subject) : undefined,
      letterDate: letterDate !== undefined ? String(letterDate) : undefined,
    });

    if (!updated) {
      return res.status(404).json({ status: 'error', message: 'नोंद आढळली नाही.' });
    }
    sendFreshJson(req, res, { status: 'success', mysqlActive: true, item: updated });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/applications', async (req, res) => {
  try {
    const onlyApproved = req.query.status === 'approved';
    const isSummary = req.query.summary === '1' || req.query.summary === 'true';
    const isLite = req.query.lite === '1' || req.query.lite === 'true';
    const withPhotos = req.query.withPhotos === '1' || req.query.withPhotos === 'true';
    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';

    if (!(onlyApproved && isSummary)) {
      const session = extractRequestSession(req);
      const isStatePresidentApprovedRead =
        Boolean(session && session.role === 'state_president' && onlyApproved && !withPhotos);
      if (
        !session ||
        (!isStatePresidentApprovedRead &&
          session.role !== 'super_admin' &&
          session.role !== 'sub_admin')
      ) {
        return res.status(401).json({
          status: 'error',
          message: 'प्रवेश नाकारला: अर्जांची संपूर्ण यादी पाहण्यासाठी कृपया आधी ॲडमिन लॉगिन करा.',
        });
      }
      if (
        session.role === 'sub_admin' &&
        !session.permissions?.approveMembers &&
        !session.permissions?.editMembers
      ) {
        return res.status(403).json({
          status: 'error',
          message: 'आपल्या खात्याला सदस्य अर्ज पाहण्याचे अधिकार नाहीत.',
        });
      }
    }

    if (withPhotos) {
      const rawDistricts = typeof req.query.districts === 'string' ? req.query.districts : '';
      const districts = rawDistricts
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);
      const list = await mysqlListApprovedApplicationsWithPhotosByDistricts(districts);
      sendFreshJson(req, res, { items: list });
      return;
    }

    if (onlyApproved && isSummary) {
      const list = await getCachedOrFetch('apps:approved-dir', bypass, () => mysqlListApprovedDirectory());
      sendFreshJson(req, res, { items: list });
      return;
    }

    const cacheKey = isLite
      ? `apps:lite:${onlyApproved ? 'approved' : 'all'}`
      : `apps:full:${onlyApproved ? 'approved' : 'all'}`;

    const list = await getCachedOrFetch(cacheKey, bypass, () =>
      isLite ? mysqlListApplicationsAdminLite(onlyApproved) : mysqlListApplications(onlyApproved)
    );
    sendFreshJson(req, res, { items: list });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/applications/photos-batch', requireAdminOrSubAdmin(['approveMembers', 'editMembers']), async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((v: any) => String(v || '')) : [];
    const photos = await mysqlGetApplicationPhotosByIds(ids);
    sendFreshJson(req, res, { photos });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// Helper: canonical Maharashtra district comparison (handles Ahilyanagar/Ahmednagar, Chh. Sambhajinagar/Aurangabad, Dharashiv/Osmanabad)
function normalizeCanonicalDistrictForMatch(name: string): string {
  const n = String(name || '').trim().replace(/\s+/g, ' ');
  if (n === 'अहमदनगर' || n === 'अहिल्यानगर') return 'अहिल्यानगर';
  if (n === 'औरंगाबाद' || n === 'छत्रपती संभाजीनगर' || n === 'संभाजीनगर') return 'छत्रपती संभाजीनगर';
  if (n === 'उस्मानाबाद' || n === 'धाराशिव') return 'धाराशिव';
  return n;
}

// District President / State President / Authorized Sub-Admin / Super Admin: fetch approved members strictly for one district (fast, without heavy base64 photos)
app.get('/api/db/applications/district-members', requireContactDirectoryReader, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const requestedDistrict = String(req.query.district || '').trim();
    const effectiveDistrict =
      session?.role === 'district_admin' && session.district
        ? session.district
        : requestedDistrict;

    if (!effectiveDistrict) {
      return res.status(400).json({ status: 'error', message: 'कृपया जिल्हा निवडा.' });
    }

    if (!isMysqlActive()) {
      return sendFreshJson(req, res, { status: 'fallback_local', mysqlActive: false, district: effectiveDistrict, items: [] });
    }

    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
    const allApproved = await getCachedOrFetch('apps:approved-dir', bypass, () => mysqlListApprovedDirectory());
    const targetCanonical = normalizeCanonicalDistrictForMatch(effectiveDistrict);
    const filtered = allApproved.filter(
      (item) => normalizeCanonicalDistrictForMatch(item.district) === targetCanonical
    );

    sendFreshJson(req, res, {
      status: 'success',
      mysqlActive: true,
      district: effectiveDistrict,
      items: filtered,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// District President / State President / Super Admin: fetch a single approved member's passport photo on demand (strictly scoped to logged-in district)
app.get('/api/db/applications/district-member-photo/:id', requireOfficialEditor, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const memberId = String(req.params.id || '').trim();
    if (!memberId) {
      return res.status(400).json({ status: 'error', message: 'Invalid member ID' });
    }

    if (!isMysqlActive()) {
      return sendFreshJson(req, res, { status: 'fallback_local', id: memberId, photo: '' });
    }

    const member = await mysqlGetApplicationById(memberId);
    if (!member) {
      return res.status(404).json({ status: 'error', message: 'सदस्य नोंद आढळली नाही.' });
    }

    const isApproved = Boolean(
      member.status === 'approved' || member.memberNumber || member.approvedAt
    );
    if (!isApproved) {
      return res.status(403).json({ status: 'error', message: 'हा अर्ज अद्याप मंजूर झालेला नाही.' });
    }

    if (session?.role === 'district_admin' && session.district) {
      const allowedDist = normalizeCanonicalDistrictForMatch(session.district);
      const memberDist = normalizeCanonicalDistrictForMatch(member.district || '');
      if (allowedDist !== memberDist) {
        return res.status(403).json({
          status: 'error',
          message: 'आपण केवळ आपल्या जिल्ह्यातील सदस्यांची माहिती पाहू शकता.',
        });
      }
    }

    let photo = String(member.photo || '').trim();
    if (!photo) {
      const batch = await mysqlGetApplicationPhotosByIds([memberId]);
      photo = String(batch[memberId] || '').trim();
    }

    sendFreshJson(req, res, { status: 'success', id: memberId, photo });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/applications', appSubmitLimiter, async (req, res) => {
  try {
    const session = extractRequestSession(req);
    const isPrivilegedAdmin =
      session &&
      (session.role === 'super_admin' ||
        (session.role === 'sub_admin' &&
          (session.permissions?.approveMembers || session.permissions?.editMembers)));

    const payload = { ...(req.body || {}) };
    if (!isPrivilegedAdmin) {
      // Unauthenticated member submissions can NEVER self-approve or overwrite an approved record
      if (payload.id) {
        const existing = await mysqlGetApplicationById(String(payload.id));
        if (existing && (existing.status === 'approved' || existing.paymentConfirmed)) {
          return res.status(403).json({
            status: 'error',
            message: 'मंजूर अर्जात थेट बदल करता येत नाहीत.',
          });
        }
      }
      payload.status = 'pending';
      payload.paymentConfirmed = false;
      payload.memberNumber = '';
      payload.approvedAt = '';
      payload.approvedBy = '';
      payload.rejectReason = '';
      payload.idCardEmailSent = false;
      payload.welcomeEmailSent = false;
    }

    await mysqlUpsertApplication(payload);
    invalidateReadCache('apps:');
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/applications/track', async (req, res) => {
  try {
    const q = String(req.query.q || '');
    const result = await mysqlTrackApplication(q);
    sendFreshJson(req, res, result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/applications/:id', requireAdminOrSubAdmin(['approveMembers', 'editMembers']), async (req, res) => {
  try {
    const application = await mysqlGetApplicationById(req.params.id);
    if (!application) {
      return res.status(404).json({ status: 'error', message: 'अर्ज सापडला नाही.' });
    }
    sendFreshJson(req, res, { status: 'success', application });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.put('/api/db/applications/:id', requireAdminOrSubAdmin(['approveMembers', 'editMembers']), async (req, res) => {
  try {
    if (!isMysqlActive()) {
      return sendFreshJson(req, res, { status: 'success', application: { ...(req.body || {}), id: req.params.id } });
    }
    const application = await mysqlUpdateApplication(req.params.id, req.body || {});
    invalidateReadCache('apps:');
    invalidateReadCache('officials:');
    sendFreshJson(req, res, { status: 'success', application });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/applications/find-existing', async (req, res) => {
  try {
    const result = await mysqlFindExistingApplication(req.body || {});
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/applications/approve-atomic', async (req, res) => {
  try {
    const session = extractRequestSession(req);
    const isPrivilegedAdmin =
      session &&
      (session.role === 'super_admin' ||
        (session.role === 'sub_admin' && session.permissions?.approveMembers));

    const body = req.body || {};
    const paymentProofToken = String(body.paymentProofToken || '').trim();
    const expectedPaymentId = String(
      body.extraUpdates?.razorpayPaymentId || body.extraUpdates?.paymentRef || ''
    ).trim();

    if (
      !isPrivilegedAdmin &&
      !verifyPaymentProof(paymentProofToken, String(body.appId || body.applicationId || ''), expectedPaymentId)
    ) {
      return res.status(401).json({
        status: 'error',
        message: 'प्रवेश नाकारला: सदस्यत्व मंजुरीसाठी अधिकृत ॲडमिन लॉगिन किंवा वैध पेमेंट पडताळणी आवश्यक आहे.',
      });
    }

    const result = await mysqlApproveApplicationAtomic(body);
    invalidateReadCache('apps:');
    if (result && result.application && !result.application.welcomeEmailSent) {
      sendApprovalCongratulatoryEmail(result.application, req).catch((err) => {
        console.warn('Auto approval congratulatory email notice:', err?.message || err);
      });
    }
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/applications/:id/reject', requireAdminOrSubAdmin('approveMembers'), async (req, res) => {
  try {
    await mysqlRejectApplication(req.params.id, String(req.body?.reason || ''));
    invalidateReadCache('apps:');
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.delete('/api/db/applications/:id', requireAdminOrSubAdmin(['approveMembers', 'editMembers']), async (req, res) => {
  try {
    const result = await mysqlDeleteApplication(req.params.id, req.body || {});
    invalidateReadCache('apps:');
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/applications/resequence', requireAdminOrSubAdmin(['approveMembers', 'editMembers']), async (_req, res) => {
  try {
    const out = await mysqlResequenceApproved();
    invalidateReadCache('apps:');
    res.json(out);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/applications/reset-counter', requireAdminOrSubAdmin(['approveMembers', 'editMembers']), async (_req, res) => {
  try {
    const out = await mysqlResetMemberCounter();
    invalidateReadCache('apps:');
    res.json(out);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/applications/purge-ghosts', requireAdminOrSubAdmin(['approveMembers', 'editMembers']), async (_req, res) => {
  try {
    const out = await mysqlPurgeGhostApplications();
    invalidateReadCache('apps:');
    res.json(out);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/member-counter', async (_req, res) => {
  try {
    res.json(await mysqlGetMemberCounter());
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/member-counter/allocate', requireAdminOrSubAdmin(['approveMembers', 'editMembers']), async (req, res) => {
  try {
    res.json(await mysqlAllocateNextMemberNumber(req.body?.district));
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/member-counter/sync', requireAdminOrSubAdmin(['approveMembers', 'editMembers']), async (req, res) => {
  try {
    await mysqlSyncMemberCounter(Number(req.body?.highestKnownCount || 0));
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/news', async (req, res) => {
  try {
    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
    const items = await getCachedOrFetch('news:list', bypass, () => mysqlListNews());
    sendFreshJson(req, res, { items });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/news', requireAdminOrSubAdmin('manageNews'), async (req, res) => {
  try {
    await mysqlSaveNews(req.body);
    invalidateReadCache('news:');
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.delete('/api/db/news/:id', requireAdminOrSubAdmin('manageNews'), async (req, res) => {
  try {
    await mysqlDeleteNews(req.params.id);
    invalidateReadCache('news:');
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/latest-banners', async (req, res) => {
  try {
    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
    const items = await getCachedOrFetch('banners:list', bypass, () => mysqlListLatestBanners());
    sendFreshJson(req, res, { items });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/latest-banners', requireAdminOrSubAdmin('manageLatestBanners'), async (req, res) => {
  try {
    await mysqlSaveLatestBanner(req.body);
    invalidateReadCache('banners:');
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.delete('/api/db/latest-banners/:id', requireAdminOrSubAdmin('manageLatestBanners'), async (req, res) => {
  try {
    await mysqlDeleteLatestBanner(req.params.id);
    invalidateReadCache('banners:');
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/gov-orders', async (req, res) => {
  try {
    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
    const items = await getCachedOrFetch('gov:list', bypass, () => mysqlListGovOrders());
    sendFreshJson(req, res, { items });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/gov-orders', requireAdminOrSubAdmin('manageGovOrders'), async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const title = String(body.title || '').trim();
    if (!title || title.length > 500) {
      return res.status(400).json({ status: 'error', message: 'कृपया शासन निर्णयाचे वैध शीर्षक टाका.' });
    }
    const checkUrl = (val: unknown): string => {
      const s = String(val || '').trim();
      if (!s) return '';
      if (s.startsWith('/') && !s.startsWith('//')) return s;
      try {
        const u = new URL(s);
        return u.protocol === 'http:' || u.protocol === 'https:' ? s : '';
      } catch {
        return '';
      }
    };
    const fileUrl = checkUrl(body.fileUrl);
    const driveUrl = checkUrl(body.driveUrl);
    if (body.driveUrl && !driveUrl) {
      return res.status(400).json({ status: 'error', message: 'कृपया वैध Google Drive / HTTP लिंक टाका.' });
    }
    await mysqlSaveGovOrder({
      ...body,
      id: String(body.id || `go-${Date.now()}`).slice(0, 120),
      title,
      section: String(body.section || '').replace(/\s+/g, ' ').trim().slice(0, 120),
      fileUrl: fileUrl || undefined,
      driveUrl: driveUrl || undefined,
    });
    invalidateReadCache('gov:');
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.delete('/api/db/gov-orders/:id', requireAdminOrSubAdmin('manageGovOrders'), async (req, res) => {
  try {
    await mysqlDeleteGovOrder(req.params.id);
    invalidateReadCache('gov:');
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/gov-order-sections', async (req, res) => {
  try {
    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getCachedOrFetch('gov:sections', bypass, () => mysqlGetGovOrderSections());
    sendFreshJson(req, res, data);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/gov-order-sections', requireAdminOrSubAdmin('manageGovOrders'), async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (!Array.isArray(body.sections)) {
      return res.status(400).json({ status: 'error', message: 'सेक्शनची यादी अवैध आहे.' });
    }
    const saved = await mysqlSaveGovOrderSections(body.sections, {
      renameFrom: typeof body.renameFrom === 'string' ? body.renameFrom : undefined,
      renameTo: typeof body.renameTo === 'string' ? body.renameTo : undefined,
      removedSection: typeof body.removedSection === 'string' ? body.removedSection : undefined,
    });
    invalidateReadCache('gov:');
    res.json({ status: 'success', sections: saved });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/contacts', requireAdminOrSubAdmin('manageContactMessages'), async (req, res) => {
  try {
    sendFreshJson(req, res, { items: await mysqlListContacts() });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/contacts', contactMailLimiter, async (req, res) => {
  try {
    await mysqlSaveContact(req.body);
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.patch('/api/db/contacts/:id/read', requireAdminOrSubAdmin('manageContactMessages'), async (req, res) => {
  try {
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      return res.status(400).json({ status: 'error', message: 'Invalid contact ID' });
    }
    const isRead = Boolean(req.body?.isRead);
    if (isMysqlActive()) {
      await mysqlUpdateContactReadStatus(targetId, isRead);
    }
    res.json({ status: 'success', id: targetId, isRead });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/contacts/mark-all-read', requireAdminOrSubAdmin('manageContactMessages'), async (_req, res) => {
  try {
    if (isMysqlActive()) {
      await mysqlMarkAllContactsRead();
    }
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.delete('/api/db/contacts/:id', requireAdminOrSubAdmin('manageContactMessages'), async (req, res) => {
  try {
    await mysqlDeleteContact(req.params.id);
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// Website Poll & Feedback Popup API (Public GET config + POST with rate limit; Super Admin config update; Admin view/delete)
const memoryWebsiteFeedbackStore: WebsiteFeedbackRecord[] = [];
let cachedPollPopupConfig: PollPopupConfig | null = null;

async function getPollPopupConfigUnified(): Promise<PollPopupConfig> {
  if (cachedPollPopupConfig) {
    return cachedPollPopupConfig;
  }
  if (isMysqlActive()) {
    try {
      const saved = await mysqlGetSystemSetting<Partial<PollPopupConfig>>(POLL_CONFIG_SETTING_KEY);
      if (saved && typeof saved === 'object') {
        cachedPollPopupConfig = sanitizePollPopupConfig(saved);
        return cachedPollPopupConfig;
      }
    } catch (err) {
      console.warn('[PollConfig] Failed reading MySQL poll config, using defaults:', err);
    }
  }
  cachedPollPopupConfig = createDefaultPollPopupConfig();
  return cachedPollPopupConfig;
}

async function savePollPopupConfigUnified(nextConfig: PollPopupConfig): Promise<PollPopupConfig> {
  const clean = sanitizePollPopupConfig({
    ...nextConfig,
    updatedAt: new Date().toISOString(),
  });
  if (isMysqlActive()) {
    await mysqlSaveSystemSetting(POLL_CONFIG_SETTING_KEY, clean);
  }
  cachedPollPopupConfig = clean;
  return clean;
}

app.get('/api/db/poll-config', async (req, res) => {
  try {
    const config = await getPollPopupConfigUnified();
    sendFreshJson(req, res, { status: 'success', config });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Failed to load poll config' });
  }
});

app.put('/api/admin/poll-config', requireSuperAdmin, async (req, res) => {
  try {
    const existing = await getPollPopupConfigUnified();
    const raw = req.body?.config && typeof req.body.config === 'object' ? req.body.config : (req.body || {});
    const bumpVersion = Boolean(req.body?.launchAsNewPoll);
    const merged = sanitizePollPopupConfig({
      ...raw,
      pollVersion: bumpVersion
        ? Math.max(existing.pollVersion + 1, Number(raw?.pollVersion || 0) || existing.pollVersion + 1)
        : Number(raw?.pollVersion || existing.pollVersion) || existing.pollVersion,
    });
    const saved = await savePollPopupConfigUnified(merged);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ status: 'success', config: saved });
  } catch (err: any) {
    return res.status(500).json({ status: 'error', message: err?.message || 'Failed to save poll config' });
  }
});

app.get('/api/db/feedback', requireAdminOrSubAdmin('manageContactMessages'), async (req, res) => {
  try {
    const [items, pollConfig] = await Promise.all([
      isMysqlActive() ? mysqlListWebsiteFeedback() : Promise.resolve([...memoryWebsiteFeedbackStore]),
      getPollPopupConfigUnified(),
    ]);
    sendFreshJson(req, res, {
      items,
      pollConfig,
      summary: computeFeedbackSummary(items, pollConfig.criteria),
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Failed to load website feedback' });
  }
});

app.post('/api/db/feedback', contactMailLimiter, async (req, res) => {
  try {
    const pollConfig = await getPollPopupConfigUnified();
    if (!pollConfig.enabled) {
      return res.status(403).json({
        status: 'error',
        message: 'सध्या पोल / अभिप्राय पॉप-अप तात्पुरते बंद आहे.',
      });
    }

    const validation = validateAndNormalizeFeedbackInput({
      ...(req.body || {}),
      pollVersion: pollConfig.pollVersion,
      pollTitle: pollConfig.title,
    });
    if (!validation.valid || !validation.record) {
      return res.status(400).json({
        status: 'error',
        message: validation.error || 'कृपया किमान एका निकषाला तरी स्टार रेटिंग द्या.',
      });
    }

    const record = validation.record;
    if (isMysqlActive()) {
      await mysqlSaveWebsiteFeedback(record);
    } else {
      memoryWebsiteFeedbackStore.unshift(record);
      if (memoryWebsiteFeedbackStore.length > 500) {
        memoryWebsiteFeedbackStore.length = 500;
      }
    }

    return res.status(201).json({ status: 'success', item: record });
  } catch (err: any) {
    return res.status(500).json({ status: 'error', message: err?.message || 'Failed to save feedback' });
  }
});

app.delete('/api/db/feedback/:id', requireAdminOrSubAdmin('manageContactMessages'), async (req, res) => {
  try {
    const targetId = String(req.params.id || '').trim();
    if (!targetId) {
      return res.status(400).json({ status: 'error', message: 'Invalid feedback ID' });
    }
    if (isMysqlActive()) {
      await mysqlDeleteWebsiteFeedback(targetId);
    } else {
      const idx = memoryWebsiteFeedbackStore.findIndex((item) => item.id === targetId);
      if (idx !== -1) memoryWebsiteFeedbackStore.splice(idx, 1);
    }
    return res.json({ status: 'success' });
  } catch (err: any) {
    return res.status(500).json({ status: 'error', message: err?.message || 'Failed to delete feedback' });
  }
});

app.get('/api/db/sub-admins', requireAdminOrSubAdmin(['manageAdmins', 'approveMembers', 'editMembers', 'manageLeadership', 'manageNews', 'manageGovOrders', 'manageLatestBanners', 'viewIdCardPreview', 'viewContactSystem', 'manageContactMessages', 'manageRazorpay', 'manageCloudinary']), async (_req, res) => {
  try {
    const items = await mysqlListSubAdmins();
    res.json({ items: items.map(sanitizeSubAdminForResponse) });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/sub-admins', requireAdminOrSubAdmin('manageAdmins'), async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const body = { ...(req.body || {}) };
    if (session?.role !== 'super_admin') {
      body.isSuperAdmin = false;
    }
    await mysqlSaveSubAdmin(body);
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.delete('/api/db/sub-admins/:id', requireAdminOrSubAdmin('manageAdmins'), async (req, res) => {
  try {
    await mysqlDeleteSubAdmin(req.params.id);
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/sub-admins/change-password', async (req, res) => {
  try {
    const targetEmail = String(req.body?.email || '').trim().toLowerCase();
    const newPassword = String(req.body?.newPassword || '').trim();
    if (!targetEmail || !newPassword || newPassword.length < 4) {
      return res.status(400).json({ status: 'error', message: 'ई-मेल व किमान 4 अक्षरांचा नवीन पासवर्ड आवश्यक आहे.' });
    }

    const session = extractRequestSession(req);
    const isAdminAllowed =
      session &&
      (session.role === 'super_admin' ||
        (session.role === 'sub_admin' &&
          (Boolean(session.permissions?.manageAdmins) ||
            String(session.email || '').trim().toLowerCase() === targetEmail)));

    if (!isAdminAllowed) {
      const subAdmins = await getServerSubAdminsUnified();
      const matching = subAdmins.find(
        (a) => String(a.email || '').trim().toLowerCase() === targetEmail
      );
      if (!matching || (!matching.isFirstLogin && Boolean(matching.password))) {
        return res.status(403).json({
          status: 'error',
          message: 'पासवर्ड बदलण्यासाठी आवश्यक परवानगी नाही.',
        });
      }
    }

    if (isMysqlActive()) {
      const updatedUser = await mysqlUpdateSubAdminPassword(targetEmail, newPassword);
      if (!updatedUser) {
        return res.status(404).json({ status: 'error', message: 'सब-ॲडमिन खाते सापडले नाही.' });
      }
      return res.json({ status: 'success', user: updatedUser });
    }

    return res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/admin-auth', requireSuperAdmin, async (_req, res) => {
  try {
    const auth = await mysqlGetAdminAuth();
    res.json({ email: auth.email, password: '', configured: true });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/admin-auth', requireSuperAdmin, async (req, res) => {
  try {
    await mysqlUpdateAdminAuth(String(req.body?.password || ''), req.body?.email);
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

let mockVisitorState = { total: 5155, today: 0, lastDate: '' };

app.post('/api/db/site-stats/visit', async (req, res) => {
  try {
    const increment = Boolean(req.body?.increment);
    if (isMysqlActive()) {
      return res.json(await mysqlRecordOrReadVisit(increment));
    }
    const istDateStr = new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const next = computeNextVisitorStats({
      currentTotal: mockVisitorState.total,
      currentToday: mockVisitorState.today,
      lastDate: mockVisitorState.lastDate,
      todayDateStr: istDateStr,
      incrementVisit: increment,
      minBaseline: 5155,
    });
    if (next.shouldPersist) {
      mockVisitorState = { total: next.total, today: next.today, lastDate: istDateStr };
    }
    return res.json({ today: next.today, total: next.total });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/rk/leaders', async (req, res) => {
  try {
    const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
    const data = await getCachedOrFetch('leaders:list', bypass, async () => {
      const [items, version] = await Promise.all([mysqlListLeaders(), mysqlGetLeadershipVersion()]);
      return { items, version };
    });
    sendFreshJson(req, res, data);
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/rk/leaders', requireAdminOrSubAdmin('manageLeadership'), async (req, res) => {
  try {
    const version = await mysqlSaveLeaders(Array.isArray(req.body?.leaders) ? req.body.leaders : []);
    invalidateReadCache('leaders:');
    res.json({ status: 'success', version });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/rk/officials', async (req, res) => {
  try {
    if (isMysqlActive()) {
      const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
      const items = await getCachedOrFetch('officials:list', bypass, () => mysqlListOfficials());
      sendFreshJson(req, res, { items });
      return;
    }
    sendFreshJson(req, res, { items: [...mockOfficials] });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/rk/officials', requireOfficialEditor, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const member = req.body || {};
    if (session?.role === 'district_admin' && session.district) {
      const targetDist = String(member.district || '').trim();
      const allowedAliases =
        session.district === 'अहिल्यानगर'
          ? ['अहिल्यानगर', 'अहमदनगर']
          : [session.district];
      if (!allowedAliases.includes(targetDist)) {
        return res.status(403).json({
          status: 'error',
          message: `आपण फक्त '${session.district}' जिल्ह्याची माहिती संपादित करू शकता.`,
        });
      }
    }
    if (isMysqlActive()) {
      await mysqlSaveOfficial(member);
      invalidateReadCache('officials:');
    } else {
      const idx = mockOfficials.findIndex((o) => String(o.id) === String(member.id));
      if (idx >= 0) {
        mockOfficials[idx] = { ...member };
      } else {
        mockOfficials.unshift({ ...member });
      }
    }
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.delete('/api/db/rk/officials/:id', requireOfficialEditor, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    if (session?.role === 'district_admin' && session.district) {
      const officials = isMysqlActive() ? await mysqlListOfficials() : mockOfficials;
      const target = officials.find((o) => String(o.id) === String(req.params.id));
      const allowedAliases =
        session.district === 'अहिल्यानगर'
          ? ['अहिल्यानगर', 'अहमदनगर']
          : [session.district];
      if (target && !allowedAliases.includes(String(target.district || '').trim())) {
        return res.status(403).json({
          status: 'error',
          message: `आपण फक्त '${session.district}' जिल्ह्यातील पदाधिकारी हटवू शकता.`,
        });
      }
    }
    if (isMysqlActive()) {
      await mysqlDeleteOfficial(req.params.id);
      invalidateReadCache('officials:');
    } else {
      const idx = mockOfficials.findIndex((o) => String(o.id) === String(req.params.id));
      if (idx >= 0) mockOfficials.splice(idx, 1);
    }
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// =========================================================================
// Unified Appointment Letter Studio & District Email Dispatch APIs
// =========================================================================
let mockAppointmentLetterTemplate: AppointmentLetterTemplateConfig = {
  ...DEFAULT_APPOINTMENT_LETTER_TEMPLATE,
};
let mockAppointmentEmailOverrides: Record<
  string,
  { email: string; updatedAt: string; updatedBy?: string }
> = {};
let mockAppointmentEmailLogs: Record<
  string,
  {
    sentAt: string;
    email: string;
    sendCount: number;
    lastStatus: 'sent' | 'failed';
    lastReason?: string;
    lastError?: string;
    serialNo?: number;
    portalUrl?: string;
    history?: Array<{
      sentAt: string;
      email: string;
      status: 'sent' | 'failed';
      reason?: string;
      error?: string;
    }>;
  }
> = {};

function normalizePhoneLast10(raw: unknown): string {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function normalizeNameLookupKey(raw: unknown): string {
  return String(raw || '')
    .replace(/^(श्री\.|सौ\.|श्रीमती|कु\.|डॉ\.|प्रा\.|मा\.)\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeDistrictCanonical(raw: unknown): string {
  const trimmed = String(raw || '').trim();
  if (trimmed === 'अहमदनगर') return 'अहिल्यानगर';
  if (trimmed === 'औरंगाबाद') return 'छत्रपती संभाजीनगर';
  if (trimmed === 'उस्मानाबाद') return 'धाराशिव';
  return trimmed;
}

function createAppointmentPortalToken(officialId: string): string {
  const cleanId = String(officialId || '').trim();
  const payloadB64 = Buffer.from(JSON.stringify({ id: cleanId, v: 1 }), 'utf-8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const sig = crypto
    .createHmac('sha256', `${getSessionSecret()}:appointment-letter-portal-v1`)
    .update(payloadB64)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${payloadB64}.${sig}`;
}

function verifyAppointmentPortalToken(token: string): string | null {
  const clean = String(token || '').trim();
  const parts = clean.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', `${getSessionSecret()}:appointment-letter-portal-v1`)
    .update(payloadB64)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const bufA = Buffer.from(providedSig, 'utf-8');
  const bufB = Buffer.from(expectedSig, 'utf-8');
  if (bufA.length !== bufB.length) return null;
  if (!crypto.timingSafeEqual(bufA, bufB)) return null;

  try {
    const padded = payloadB64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((payloadB64.length + 3) % 4);
    const parsed = JSON.parse(Buffer.from(padded, 'base64').toString('utf-8'));
    if (parsed && typeof parsed.id === 'string' && parsed.id.trim()) {
      return parsed.id.trim();
    }
    return null;
  } catch {
    return null;
  }
}

async function loadAppointmentLetterTemplateUnified(): Promise<AppointmentLetterTemplateConfig> {
  if (isMysqlActive()) {
    const saved = await mysqlGetSystemSetting<Partial<AppointmentLetterTemplateConfig>>(
      APPOINTMENT_LETTER_TEMPLATE_SETTING_KEY
    );
    return sanitizeAppointmentLetterTemplate(saved || DEFAULT_APPOINTMENT_LETTER_TEMPLATE);
  }
  return sanitizeAppointmentLetterTemplate(mockAppointmentLetterTemplate);
}

async function saveAppointmentLetterTemplateUnified(
  template: AppointmentLetterTemplateConfig
): Promise<AppointmentLetterTemplateConfig> {
  const clean = sanitizeAppointmentLetterTemplate(template);
  if (isMysqlActive()) {
    await mysqlSaveSystemSetting(APPOINTMENT_LETTER_TEMPLATE_SETTING_KEY, clean);
  } else {
    mockAppointmentLetterTemplate = clean;
  }
  return clean;
}

async function loadAppointmentEmailOverridesUnified(): Promise<
  Record<string, { email: string; updatedAt: string; updatedBy?: string }>
> {
  if (isMysqlActive()) {
    const saved = await mysqlGetSystemSetting<
      Record<string, { email: string; updatedAt: string; updatedBy?: string }>
    >(APPOINTMENT_LETTER_EMAIL_OVERRIDES_KEY);
    return saved && typeof saved === 'object' ? saved : {};
  }
  return { ...mockAppointmentEmailOverrides };
}

async function saveAppointmentEmailOverridesUnified(
  overrides: Record<string, { email: string; updatedAt: string; updatedBy?: string }>
): Promise<void> {
  if (isMysqlActive()) {
    await mysqlSaveSystemSetting(APPOINTMENT_LETTER_EMAIL_OVERRIDES_KEY, overrides);
  } else {
    mockAppointmentEmailOverrides = { ...overrides };
  }
}

async function loadAppointmentEmailLogsUnified(): Promise<typeof mockAppointmentEmailLogs> {
  if (isMysqlActive()) {
    const saved = await mysqlGetSystemSetting<typeof mockAppointmentEmailLogs>(
      APPOINTMENT_LETTER_EMAIL_LOGS_KEY
    );
    return saved && typeof saved === 'object' ? saved : {};
  }
  return { ...mockAppointmentEmailLogs };
}

async function saveAppointmentEmailLogsUnified(
  logs: typeof mockAppointmentEmailLogs
): Promise<void> {
  if (isMysqlActive()) {
    await mysqlSaveSystemSetting(APPOINTMENT_LETTER_EMAIL_LOGS_KEY, logs);
  } else {
    mockAppointmentEmailLogs = { ...logs };
  }
}

function buildStatewideSerialMap(officials: Record<string, any>[]): Map<string, number> {
  const ordered = [...officials].sort((a, b) => {
    const tA = new Date(a.appointedDate || a.updatedAt || 0).getTime() || 0;
    const tB = new Date(b.appointedDate || b.updatedAt || 0).getTime() || 0;
    if (tA !== tB) return tA - tB;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
  const map = new Map<string, number>();
  ordered.forEach((o, idx) => {
    map.set(String(o.id), idx + 1);
  });
  return map;
}

function resolvePublicBaseOrigin(req: express.Request): string {
  const envOrigin = String(process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (envOrigin && /^https?:\/\//i.test(envOrigin)) return envOrigin;
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'mahasangh.in')
    .split(',')[0]
    .trim();
  if (!hostHeader || /localhost|127\.0\.0\.1/i.test(hostHeader)) {
    return `${protoHeader || 'http'}://${hostHeader || 'localhost:3000'}`;
  }
  return `${protoHeader || 'https'}://${hostHeader}`;
}

app.get('/api/appointment-letter/template', async (req, res) => {
  try {
    const template = await loadAppointmentLetterTemplateUnified();
    sendFreshJson(req, res, { status: 'success', template });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'टेम्पलेट लोड करताना त्रुटी आली.' });
  }
});

let publicAppointmentSnapshotCache: {
  expiresAt: number;
  officialsById: Map<string, OfficialMember>;
  serialMap: Map<string, number>;
  template: any;
} | null = null;

function invalidatePublicAppointmentSnapshotCache(): void {
  publicAppointmentSnapshotCache = null;
}

app.post('/api/appointment-letter/template', requireSuperAdmin, async (req, res) => {
  try {
    const saved = await saveAppointmentLetterTemplateUnified(req.body || {});
    invalidatePublicAppointmentSnapshotCache();
    res.json({ status: 'success', template: saved });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'टेम्पलेट जतन करताना त्रुटी आली.' });
  }
});

app.get('/api/appointment-letter/dispatch-list', requireSuperAdmin, async (req, res) => {
  try {
    const officials = isMysqlActive() ? await mysqlListOfficials() : [...mockOfficials];
    const applications = isMysqlActive()
      ? await mysqlListApplicationsAdminLite(false).catch(() => [])
      : [];
    const [overrides, logs] = await Promise.all([
      loadAppointmentEmailOverridesUnified(),
      loadAppointmentEmailLogsUnified(),
    ]);

    const serialMap = buildStatewideSerialMap(officials);

    // Index member registration emails by 10-digit mobile and by normalized name+district
    const emailByMobile = new Map<string, string>();
    const emailByNameDistrict = new Map<string, string>();
    const invalidEmailByMobile = new Map<string, string>();
    const invalidEmailByNameDistrict = new Map<string, string>();

    const isInternalPlaceholderEmail = (val: string) =>
      !val || /@(?:noemail|example|placeholder|invalid|mahasangh\.local)\b/i.test(val);

    for (const appRow of applications) {
      const candidateEmail = String((appRow as any).email || '').trim();
      if (!candidateEmail) continue;

      const phone10 = normalizePhoneLast10((appRow as any).phone || (appRow as any).mobile);
      const normName = normalizeNameLookupKey((appRow as any).fullName);
      const normDist = normalizeDistrictCanonical((appRow as any).district);

      if (isRealMemberEmail(candidateEmail)) {
        if (phone10.length === 10 && !emailByMobile.has(phone10)) {
          emailByMobile.set(phone10, candidateEmail);
        }
        if (normName && normDist) {
          const key = `${normDist}::${normName}`;
          if (!emailByNameDistrict.has(key)) {
            emailByNameDistrict.set(key, candidateEmail);
          }
        }
      } else if (!isInternalPlaceholderEmail(candidateEmail)) {
        if (phone10.length === 10 && !invalidEmailByMobile.has(phone10)) {
          invalidEmailByMobile.set(phone10, candidateEmail);
        }
        if (normName && normDist) {
          const key = `${normDist}::${normName}`;
          if (!invalidEmailByNameDistrict.has(key)) {
            invalidEmailByNameDistrict.set(key, candidateEmail);
          }
        }
      }
    }

    const districtCountsMap = new Map<
      string,
      { district: string; total: number; withEmail: number; sentCount: number; pendingCount: number }
    >();

    const items = officials.map((o) => {
      const id = String(o.id || '');
      const canonicalDistrict = normalizeDistrictCanonical(o.district || 'इतर');
      const mobile10 = normalizePhoneLast10(o.mobile);
      const fullName = formatOfficialFullName(o as any);
      const normName = normalizeNameLookupKey(fullName);

      const overrideEntry = overrides[id];
      const directOfficialEmail = String((o as any).email || '').trim();
      let resolvedEmail = '';
      let rawInvalidEmail = '';
      let emailSource: 'override' | 'member_mobile' | 'member_name' | 'missing' = 'missing';

      if (overrideEntry && isRealMemberEmail(overrideEntry.email)) {
        resolvedEmail = overrideEntry.email.trim();
        emailSource = 'override';
      } else if (mobile10.length === 10 && emailByMobile.has(mobile10)) {
        resolvedEmail = emailByMobile.get(mobile10)!;
        emailSource = 'member_mobile';
      } else if (normName && canonicalDistrict && emailByNameDistrict.has(`${canonicalDistrict}::${normName}`)) {
        resolvedEmail = emailByNameDistrict.get(`${canonicalDistrict}::${normName}`)!;
        emailSource = 'member_name';
      } else if (isRealMemberEmail(directOfficialEmail)) {
        resolvedEmail = directOfficialEmail;
        emailSource = 'member_mobile';
      } else {
        // Capture malformed email if present so super admin can see & correct typos directly
        if (overrideEntry?.email && !isInternalPlaceholderEmail(overrideEntry.email)) {
          rawInvalidEmail = overrideEntry.email.trim();
        } else if (mobile10.length === 10 && invalidEmailByMobile.has(mobile10)) {
          rawInvalidEmail = invalidEmailByMobile.get(mobile10)!;
        } else if (
          normName &&
          canonicalDistrict &&
          invalidEmailByNameDistrict.has(`${canonicalDistrict}::${normName}`)
        ) {
          rawInvalidEmail = invalidEmailByNameDistrict.get(`${canonicalDistrict}::${normName}`)!;
        } else if (directOfficialEmail && !isInternalPlaceholderEmail(directOfficialEmail)) {
          rawInvalidEmail = directOfficialEmail;
        }
      }

      const logEntry = logs[id] || null;
      const isSent = Boolean(logEntry && logEntry.lastStatus === 'sent' && logEntry.sendCount > 0);
      const serialNo = serialMap.get(id) || 1;
      const portalToken = createAppointmentPortalToken(id);

      const distStat = districtCountsMap.get(canonicalDistrict) || {
        district: canonicalDistrict,
        total: 0,
        withEmail: 0,
        sentCount: 0,
        pendingCount: 0,
      };
      distStat.total += 1;
      if (resolvedEmail) distStat.withEmail += 1;
      if (isSent) distStat.sentCount += 1;
      else distStat.pendingCount += 1;
      districtCountsMap.set(canonicalDistrict, distStat);

      return {
        ...o,
        district: canonicalDistrict,
        serialNo,
        resolvedEmail,
        rawInvalidEmail,
        emailSource,
        dispatchLog: logEntry,
        portalToken,
      };
    });

    const districts = Array.from(districtCountsMap.values()).sort((a, b) =>
      a.district.localeCompare(b.district, 'mr')
    );

    const summary = {
      totalOfficials: items.length,
      totalDistricts: districts.length,
      withEmail: items.filter((i) => Boolean(i.resolvedEmail)).length,
      missingEmail: items.filter((i) => !i.resolvedEmail).length,
      sentCount: items.filter((i) => i.dispatchLog?.lastStatus === 'sent').length,
    };

    sendFreshJson(req, res, { status: 'success', items, districts, summary });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'पदाधिकारी वितरण यादी लोड करताना त्रुटी आली.' });
  }
});

app.post('/api/appointment-letter/update-email', requireSuperAdmin, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const officialId = String(req.body?.officialId || '').trim();
    const rawEmail = String(req.body?.email || '').trim();

    if (!officialId || officialId.length > 128) {
      return res.status(400).json({ status: 'error', message: 'अवैध पदाधिकारी क्रमांक (ID).' });
    }
    if (rawEmail && (rawEmail.length > 254 || !isRealMemberEmail(rawEmail))) {
      return res.status(400).json({ status: 'error', message: 'कृपया वैध ईमेल पत्ता प्रविष्ट करा.' });
    }

    const overrides = await loadAppointmentEmailOverridesUnified();
    if (!rawEmail) {
      delete overrides[officialId];
    } else {
      overrides[officialId] = {
        email: rawEmail,
        updatedAt: new Date().toISOString(),
        updatedBy: session?.email || 'super_admin',
      };
    }
    await saveAppointmentEmailOverridesUnified(overrides);

    res.json({
      status: 'success',
      officialId,
      email: rawEmail,
      emailSource: rawEmail ? 'override' : 'missing',
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'ईमेल अद्ययावत करताना त्रुटी आली.' });
  }
});

function buildGeneralBroadcastEmailPayload(params: {
  official: OfficialMember;
  customSubject: string;
  customMessage: string;
}) {
  const { official, customSubject, customMessage } = params;
  const fullName = formatOfficialFullName(official as any);
  const displayPost = formatAppointedPostWithTaluka(official.appointedPost, official.taluka);
  const districtName = normalizeDistrictCanonical(official.district || '');

  const subject = customSubject.trim();
  const safeSubject = escapeEmailHtml(subject);
  const safeMessage = escapeEmailHtml(customMessage.trim());

  const html = `
      <div style="font-family: 'Noto Sans Devanagari', Arial, sans-serif; max-width: 640px; margin: 0 auto; background: #f8fafc; padding: 20px;">
        <div style="background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden;">
          <div style="background: #193568; color: #ffffff; padding: 20px 24px; border-bottom: 3px solid #b8860b; text-align: center;">
            <div style="font-size: 12px; letter-spacing: 0.5px; color: #fde68a; font-weight: 700;">महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ</div>
            <h1 style="margin: 6px 0 0 0; font-size: 19px; font-weight: 700; color: #ffffff;">${safeSubject}</h1>
          </div>

          <div style="padding: 24px; color: #0f172a; font-size: 14px; line-height: 1.8;">
            <p style="margin: 0 0 10px 0; font-weight: 700; color: #193568; font-size: 15px;">
              मा. ${escapeEmailHtml(fullName)}, सप्रेम नमस्कार!
            </p>
            <div style="margin: 0 0 16px 0; font-size: 12px; color: #475569;">
              ${escapeEmailHtml(displayPost)}${districtName ? ` • जिल्हा ${escapeEmailHtml(districtName)}` : ''}
            </div>

            <div style="margin: 14px 0; padding: 16px 18px; background: #fffdf7; border: 1px solid #e2e8f0; border-left: 4px solid #193568; border-radius: 6px; font-size: 14px; line-height: 1.85; color: #0f172a; white-space: pre-line;">${safeMessage}</div>

            <div style="margin-top: 22px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-size: 13px; color: #334155;">
              आपला नम्र,<br />
              <strong style="color: #851216;">श्री. राजेंद्र शिवाजी खैरनार</strong><br />
              संस्थापक राज्याध्यक्ष, महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ<br />
              <span style="font-size: 12px; color: #64748b;">अधिकृत पोर्टल: https://mahasangh.in</span>
            </div>
          </div>
        </div>
      </div>
    `;

  const plainText = [
    `महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ`,
    `विषय: ${subject}`,
    `मा. ${fullName} (${displayPost}${districtName ? `, जिल्हा ${districtName}` : ''}), सप्रेम नमस्कार!`,
    customMessage.trim(),
    `—\nश्री. राजेंद्र शिवाजी खैरनार\nसंस्थापक राज्याध्यक्ष, महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ\nhttps://mahasangh.in`,
  ].join('\n\n');

  return { subject, html, plainText };
}

// General custom-matter email to a single official from contact@mahasangh.in (unlinked from appointment letters)
app.post('/api/appointment-letter/send-email', requireSuperAdmin, async (req, res) => {
  try {
    const officialId = String(req.body?.officialId || '').trim();
    const recipientEmail = String(req.body?.recipientEmail || '').trim();
    const customSubject = String(req.body?.subject || '').trim().slice(0, 240);
    const customMessage = String(req.body?.customMessage || '').trim().slice(0, 6000);
    const resendReason = String(req.body?.resendReason || '').trim().slice(0, 300);

    if (!officialId || officialId.length > 128) {
      return res.status(400).json({ status: 'error', message: 'पदाधिकारी आयडी आवश्यक आहे.' });
    }
    if (!isRealMemberEmail(recipientEmail)) {
      return res.status(400).json({ status: 'error', message: 'प्राप्तकर्त्याचा ईमेल पत्ता वैध नाही.' });
    }
    if (!customSubject) {
      return res.status(400).json({ status: 'error', message: 'कृपया ईमेलचा विषय (Subject) प्रविष्ट करा.' });
    }
    if (!customMessage) {
      return res.status(400).json({ status: 'error', message: 'कृपया पाठवायचा मजकूर (Message) प्रविष्ट करा.' });
    }

    const officials = isMysqlActive() ? await mysqlListOfficials() : [...mockOfficials];
    const official = officials.find((o) => String(o.id) === officialId);
    if (!official) {
      return res.status(404).json({ status: 'error', message: 'संबंधित पदाधिकारी डेटाबेसमध्ये आढळला नाही.' });
    }

    const serialMap = buildStatewideSerialMap(officials);
    const serialNo = serialMap.get(officialId) || 1;

    const { subject, html, plainText } = buildGeneralBroadcastEmailPayload({
      official,
      customSubject,
      customMessage,
    });

    const logs = await loadAppointmentEmailLogsUnified();
    const existingLog = logs[officialId];
    const nowIso = new Date().toISOString();
    const logLabel = resendReason || customSubject.slice(0, 120);

    try {
      const sendRes = await sendMembershipEmail({
        to: recipientEmail,
        subject,
        html,
        text: plainText,
      });

      if (!sendRes.sent) {
        const failReason = sendRes.reason || 'SMTP सेटिंग्ज सक्रिय नाहीत.';
        const updatedFail = {
          sentAt: existingLog?.sentAt || nowIso,
          email: recipientEmail,
          sendCount: existingLog?.sendCount || 0,
          lastStatus: 'failed' as const,
          lastReason: logLabel || existingLog?.lastReason,
          lastError: failReason,
          serialNo,
          history: [
            ...(existingLog?.history || []).slice(-9),
            { sentAt: nowIso, email: recipientEmail, status: 'failed' as const, reason: logLabel || undefined, error: failReason },
          ],
        };
        logs[officialId] = updatedFail;
        await saveAppointmentEmailLogsUnified(logs);
        return res.status(503).json({ status: 'error', message: failReason, log: updatedFail });
      }

      const updatedSuccess = {
        sentAt: nowIso,
        email: recipientEmail,
        sendCount: (existingLog?.sendCount || 0) + 1,
        lastStatus: 'sent' as const,
        lastReason: logLabel || existingLog?.lastReason,
        lastError: undefined,
        serialNo,
        history: [
          ...(existingLog?.history || []).slice(-9),
          { sentAt: nowIso, email: recipientEmail, status: 'sent' as const, reason: logLabel || undefined },
        ],
      };
      logs[officialId] = updatedSuccess;
      await saveAppointmentEmailLogsUnified(logs);

      res.json({
        status: 'success',
        log: updatedSuccess,
        transport: sendRes.transport || 'smtp_pool',
      });
    } catch (smtpErr: any) {
      const errMsg = smtpErr?.message || 'SMTP ईमेल प्रेषण अयशस्वी झाले.';
      const updatedFail = {
        sentAt: existingLog?.sentAt || nowIso,
        email: recipientEmail,
        sendCount: existingLog?.sendCount || 0,
        lastStatus: 'failed' as const,
        lastReason: logLabel || existingLog?.lastReason,
        lastError: errMsg,
        serialNo,
        history: [
          ...(existingLog?.history || []).slice(-9),
          { sentAt: nowIso, email: recipientEmail, status: 'failed' as const, reason: logLabel || undefined, error: errMsg },
        ],
      };
      logs[officialId] = updatedFail;
      await saveAppointmentEmailLogsUnified(logs);
      res.status(502).json({ status: 'error', message: errMsg, log: updatedFail });
    }
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'ईमेल पाठवताना सर्व्हर त्रुटी आली.' });
  }
});

// Fast chunked general broadcast email endpoint: 1 DB read + pooled SMTP/API + 1 DB write per batch (no appointment letters)
app.post('/api/appointment-letter/send-bulk', requireSuperAdmin, async (req, res) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      return res.status(400).json({ status: 'error', message: 'पाठवण्यासाठी किमान एक पदाधिकारी आवश्यक आहे.' });
    }
    const items = rawItems.slice(0, 25); // Safe bounded chunk size to avoid HostKarle proxy timeout
    const sharedSubject = String(req.body?.subject || '').trim().slice(0, 240);
    const sharedMessage = String(req.body?.customMessage || '').trim().slice(0, 6000);
    const sharedResendReason = String(req.body?.resendReason || '').trim().slice(0, 300);

    if (!sharedSubject && !items.some((entry: any) => String(entry?.subject || '').trim())) {
      return res.status(400).json({ status: 'error', message: 'कृपया ईमेलचा विषय (Subject) प्रविष्ट करा.' });
    }
    if (!sharedMessage && !items.some((entry: any) => String(entry?.customMessage || '').trim())) {
      return res.status(400).json({ status: 'error', message: 'कृपया पाठवायचा मजकूर (Message) प्रविष्ट करा.' });
    }

    // Single DB read for officials + email logs for the whole batch
    const [officials, logs] = await Promise.all([
      isMysqlActive() ? mysqlListOfficials() : Promise.resolve([...mockOfficials]),
      loadAppointmentEmailLogsUnified(),
    ]);

    const officialById = new Map<string, OfficialMember>();
    for (const o of officials) {
      if (o && o.id) officialById.set(String(o.id), o);
    }
    const serialMap = buildStatewideSerialMap(officials);

    const results: Array<{ officialId: string; ok: boolean; error?: string; log?: any }> = [];
    let succeeded = 0;
    let failed = 0;
    let transportUsed: string = 'smtp_pool';
    let logsDirty = false;

    for (let i = 0; i < items.length; i++) {
      const entry = items[i] || {};
      const officialId = String(entry.officialId || '').trim();
      const recipientEmail = String(entry.recipientEmail || '').trim();
      const itemSubject = String(entry.subject ?? sharedSubject).trim().slice(0, 240);
      const itemMessage = String(entry.customMessage ?? sharedMessage).trim().slice(0, 6000);
      const itemResendReason = String(entry.resendReason ?? sharedResendReason).trim().slice(0, 300);

      if (!officialId || !isRealMemberEmail(recipientEmail)) {
        failed += 1;
        results.push({ officialId, ok: false, error: 'प्राप्तकर्त्याचा ईमेल पत्ता वैध नाही.' });
        continue;
      }
      if (!itemSubject || !itemMessage) {
        failed += 1;
        results.push({ officialId, ok: false, error: 'ईमेलचा विषय व मजकूर आवश्यक आहे.' });
        continue;
      }

      const official = officialById.get(officialId);
      if (!official) {
        failed += 1;
        results.push({ officialId, ok: false, error: 'संबंधित पदाधिकारी डेटाबेसमध्ये आढळला नाही.' });
        continue;
      }

      const serialNo = serialMap.get(officialId) || 1;
      const { subject, html, plainText } = buildGeneralBroadcastEmailPayload({
        official,
        customSubject: itemSubject,
        customMessage: itemMessage,
      });

      const existingLog = logs[officialId];
      const nowIso = new Date().toISOString();
      const logLabel = itemResendReason || itemSubject.slice(0, 120);

      try {
        const sendRes = await sendMembershipEmail({
          to: recipientEmail,
          subject,
          html,
          text: plainText,
        });

        if (sendRes.transport) transportUsed = sendRes.transport;

        if (!sendRes.sent) {
          const failReason = sendRes.reason || 'SMTP सेटिंग्ज सक्रिय नाहीत.';
          const updatedFail = {
            sentAt: existingLog?.sentAt || nowIso,
            email: recipientEmail,
            sendCount: existingLog?.sendCount || 0,
            lastStatus: 'failed' as const,
            lastReason: logLabel || existingLog?.lastReason,
            lastError: failReason,
            serialNo,
            history: [
              ...(existingLog?.history || []).slice(-9),
              { sentAt: nowIso, email: recipientEmail, status: 'failed' as const, reason: logLabel || undefined, error: failReason },
            ],
          };
          logs[officialId] = updatedFail;
          logsDirty = true;
          failed += 1;
          results.push({ officialId, ok: false, error: failReason, log: updatedFail });
        } else {
          const updatedSuccess = {
            sentAt: nowIso,
            email: recipientEmail,
            sendCount: (existingLog?.sendCount || 0) + 1,
            lastStatus: 'sent' as const,
            lastReason: logLabel || existingLog?.lastReason,
            lastError: undefined,
            serialNo,
            history: [
              ...(existingLog?.history || []).slice(-9),
              { sentAt: nowIso, email: recipientEmail, status: 'sent' as const, reason: logLabel || undefined },
            ],
          };
          logs[officialId] = updatedSuccess;
          logsDirty = true;
          succeeded += 1;
          results.push({ officialId, ok: true, log: updatedSuccess });
        }
      } catch (smtpErr: any) {
        const errMsg = smtpErr?.message || 'SMTP ईमेल प्रेषण अयशस्वी झाले.';
        const updatedFail = {
          sentAt: existingLog?.sentAt || nowIso,
          email: recipientEmail,
          sendCount: existingLog?.sendCount || 0,
          lastStatus: 'failed' as const,
          lastReason: logLabel || existingLog?.lastReason,
          lastError: errMsg,
          serialNo,
          history: [
            ...(existingLog?.history || []).slice(-9),
            { sentAt: nowIso, email: recipientEmail, status: 'failed' as const, reason: logLabel || undefined, error: errMsg },
          ],
        };
        logs[officialId] = updatedFail;
        logsDirty = true;
        failed += 1;
        results.push({ officialId, ok: false, error: errMsg, log: updatedFail });
      }

      // Gentle 120ms spacing inside pooled SMTP connection to protect HostKarle CPU & mail server rate limit
      if (i < items.length - 1) {
        await new Promise((r) => setTimeout(r, 120));
      }
    }

    // Single DB write for the entire batch instead of N separate writes
    if (logsDirty) {
      await saveAppointmentEmailLogsUnified(logs);
    }

    res.json({
      status: 'success',
      succeeded,
      failed,
      transportUsed,
      results,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'बॅच ईमेल प्रेषणात सर्व्हर त्रुटी आली.' });
  }
});

// Rate limiter for public self-service appointment letter email verification (protects against email guessing)
const selfAppointmentDownloadRateMap = new Map<string, { count: number; resetAt: number }>();

function checkSelfAppointmentRateLimit(key: string, maxRequests = 15, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  if (selfAppointmentDownloadRateMap.size > 4000) {
    for (const [k, v] of selfAppointmentDownloadRateMap.entries()) {
      if (v.resetAt <= now) selfAppointmentDownloadRateMap.delete(k);
    }
  }
  const existing = selfAppointmentDownloadRateMap.get(key);
  if (!existing || existing.resetAt <= now) {
    selfAppointmentDownloadRateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

async function resolveOfficialSelfDownloadContext(mobile10: string) {
  const [officials, applications, overrides] = await Promise.all([
    isMysqlActive() ? mysqlListOfficials() : Promise.resolve([...mockOfficials]),
    isMysqlActive() ? mysqlListApplicationsAdminLite(false).catch(() => []) : Promise.resolve([]),
    loadAppointmentEmailOverridesUnified(),
  ]);

  const matchedOfficials = officials.filter((o) => normalizePhoneLast10(o.mobile) === mobile10);
  const serialMap = buildStatewideSerialMap(officials);

  let official: OfficialMember | null = null;
  let serialNo = 1;

  if (matchedOfficials.length > 0) {
    // Prefer most recently updated official record if multiple exist for same mobile
    official = matchedOfficials.sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    )[0];
    serialNo = serialMap.get(String(official.id || '')) || 1;
  } else if (isMysqlActive()) {
    // Fallback: check state / women / divisional / district leaders table so every listed official works seamlessly
    const leaders = await mysqlListLeaders().catch(() => []);
    const leaderIdx = leaders.findIndex((l: any) => normalizePhoneLast10(l?.phone) === mobile10);
    if (leaderIdx >= 0) {
      const leader: any = leaders[leaderIdx];
      const rawName = String(leader.name || '').trim();
      const salMatch = rawName.match(/^(श्री\.|सौ\.|श्रीमती|कु\.|डॉ\.)\s*(.*)$/);
      const salutation = (salMatch ? salMatch[1] : 'श्री.') as OfficialMember['salutation'];
      const strippedName = (salMatch ? salMatch[2] : rawName).trim();
      const parts = strippedName.split(/\s+/).filter(Boolean);
      const firstName = parts[0] || strippedName;
      const lastName = parts.length > 1 ? parts[parts.length - 1] : '';
      const middleName = parts.length > 2 ? parts.slice(1, -1).join(' ') : '';
      official = {
        id: `leader_${String(leader.id || leaderIdx + 1)}`,
        salutation,
        firstName,
        middleName,
        lastName,
        district: normalizeDistrictCanonical(String(leader.district || 'महाराष्ट्र राज्य')),
        taluka: '',
        currentCadre: 'केंद्रप्रमुख',
        workingPlace: '',
        appointedPost: String(leader.role || leader.post || 'पदाधिकारी').trim(),
        mobile: mobile10,
        appointedDate: '',
        updatedAt: '',
      } as OfficialMember;
      serialNo = officials.length + leaderIdx + 1;
    }
  }

  if (!official) {
    return null;
  }

  const officialId = String(official.id || '');
  const canonicalDistrict = normalizeDistrictCanonical(official.district || '');
  const fullName = formatOfficialFullName(official as any);
  const normName = normalizeNameLookupKey(fullName);

  const validEmailsLower = new Set<string>();
  const matchingAppIdsWithoutRealEmail: string[] = [];

  const overrideEntry = overrides[officialId];
  if (overrideEntry && isRealMemberEmail(overrideEntry.email)) {
    validEmailsLower.add(overrideEntry.email.trim().toLowerCase());
  }

  const directOfficialEmail = String((official as any).email || '').trim();
  if (isRealMemberEmail(directOfficialEmail)) {
    validEmailsLower.add(directOfficialEmail.toLowerCase());
  }

  for (const appRow of applications) {
    const appPhone10 = normalizePhoneLast10((appRow as any).phone || (appRow as any).mobile);
    const appNormName = normalizeNameLookupKey((appRow as any).fullName);
    const appNormDist = normalizeDistrictCanonical((appRow as any).district);

    const isMobileMatch = appPhone10.length === 10 && appPhone10 === mobile10;
    const isNameDistrictMatch = Boolean(normName && canonicalDistrict && appNormName === normName && appNormDist === canonicalDistrict);
    if (!isMobileMatch && !isNameDistrictMatch) continue;

    const appEmail = String((appRow as any).email || '').trim();
    if (isRealMemberEmail(appEmail)) {
      validEmailsLower.add(appEmail.toLowerCase());
    } else if (isMobileMatch && (appRow as any).id) {
      matchingAppIdsWithoutRealEmail.push(String((appRow as any).id));
    }
  }

  return {
    official,
    officialId,
    canonicalDistrict,
    fullName,
    serialNo,
    validEmailsLower,
    matchingAppIdsWithoutRealEmail,
    overrides,
  };
}

// Step 1 of self-service download: check if mobile belongs to an official and whether a registered email exists (NEVER exposes the email)
app.post('/api/appointment-letter/self-check', async (req, res) => {
  try {
    const mobile10 = normalizePhoneLast10(String(req.body?.mobile || ''));
    if (mobile10.length !== 10) {
      return res.status(400).json({ status: 'error', message: 'कृपया वैध १० अंकी मोबाईल क्रमांक प्रविष्ट करा.' });
    }

    const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');
    if (!checkSelfAppointmentRateLimit(`check:${clientIp}`, 30, 15 * 60 * 1000)) {
      return res.status(429).json({
        status: 'error',
        message: 'अनेक वेळा प्रयत्न झाल्यामुळे काही मिनिटांनंतर पुन्हा प्रयत्न करा.',
      });
    }

    const ctx = await resolveOfficialSelfDownloadContext(mobile10);
    if (!ctx) {
      return res.status(404).json({
        status: 'error',
        found: false,
        message: 'या मोबाईल क्रमांकावर कोणतीही पदाधिकारी नियुक्ती नोंद आढळली नाही.',
      });
    }

    res.json({
      status: 'success',
      found: true,
      hasRegisteredEmail: ctx.validEmailsLower.size > 0,
      officialName: ctx.fullName,
      appointedPost: formatAppointedPostWithTaluka(ctx.official.appointedPost, ctx.official.taluka),
      district: ctx.canonicalDistrict,
      serialNo: ctx.serialNo,
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'पदाधिकारी तपशील तपासताना त्रुटी आली.' });
  }
});

// Step 2 of self-service download: verify registered email (or save new email if none exists in system) and return appointment letter payload
app.post('/api/appointment-letter/self-download', async (req, res) => {
  try {
    const mobile10 = normalizePhoneLast10(String(req.body?.mobile || ''));
    const rawEmail = String(req.body?.email || '').trim();
    const submittedEmailLower = rawEmail.toLowerCase();

    if (mobile10.length !== 10) {
      return res.status(400).json({ status: 'error', message: 'कृपया वैध १० अंकी मोबाईल क्रमांक प्रविष्ट करा.' });
    }
    if (!rawEmail || rawEmail.length > 254 || !isRealMemberEmail(rawEmail)) {
      return res.status(400).json({
        status: 'error',
        code: 'INVALID_EMAIL',
        message: 'कृपया वैध ईमेल आयडी प्रविष्ट करा (उदा. yourname@gmail.com).',
      });
    }

    const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');
    if (!checkSelfAppointmentRateLimit(`dl:${clientIp}:${mobile10}`, 15, 15 * 60 * 1000)) {
      return res.status(429).json({
        status: 'error',
        code: 'RATE_LIMITED',
        message: 'अनेक चुकीचे प्रयत्न झाल्यामुळे कृपया १५ मिनिटांनंतर पुन्हा प्रयत्न करा.',
      });
    }

    const ctx = await resolveOfficialSelfDownloadContext(mobile10);
    if (!ctx) {
      return res.status(404).json({
        status: 'error',
        code: 'NOT_FOUND',
        message: 'या मोबाईल क्रमांकावर पदाधिकारी नियुक्ती नोंद आढळली नाही.',
      });
    }

    let emailUpdated = false;
    if (ctx.validEmailsLower.size > 0) {
      // Registered email exists -> require exact (case-insensitive) verification
      if (!ctx.validEmailsLower.has(submittedEmailLower)) {
        return res.status(403).json({
          status: 'error',
          code: 'EMAIL_MISMATCH',
          message: 'आपण टाकलेला ईमेल आयडी आपल्या नोंदणीकृत ईमेलशी जुळत नाही. कृपया सदस्यत्व फॉर्म भरताना दिलेला अचूक ईमेल आयडी प्रविष्ट करा.',
        });
      }
    } else {
      // No email in system for this official -> save new email into system (overrides + membership application if email was empty/placeholder)
      const nowIso = new Date().toISOString();
      ctx.overrides[ctx.officialId] = {
        email: rawEmail,
        updatedAt: nowIso,
        updatedBy: 'self_service_official',
      };
      await saveAppointmentEmailOverridesUnified(ctx.overrides);

      if (isMysqlActive() && ctx.matchingAppIdsWithoutRealEmail.length > 0) {
        for (const appId of ctx.matchingAppIdsWithoutRealEmail) {
          try {
            await mysqlUpdateApplication(appId, { email: rawEmail });
          } catch (updateErr) {
            console.warn('[SelfDownload] Failed syncing new email to application:', appId, updateErr);
          }
        }
      }
      emailUpdated = true;
    }

    const template = await loadAppointmentLetterTemplateUnified();
    const { official, serialNo } = ctx;

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: 'success',
      emailUpdated,
      serialNo,
      template,
      official: {
        id: official.id,
        salutation: official.salutation || 'श्री.',
        firstName: official.firstName || '',
        middleName: official.middleName || '',
        lastName: official.lastName || '',
        district: normalizeDistrictCanonical(official.district || ''),
        taluka: official.taluka || '',
        currentCadre: official.currentCadre || 'केंद्रप्रमुख',
        workingPlace: official.workingPlace || '',
        appointedPost: official.appointedPost || '',
        appointedDate: official.appointedDate || '',
        updatedAt: official.updatedAt || '',
      },
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'नियुक्तीपत्र तयार करताना सर्व्हर त्रुटी आली.' });
  }
});

// =========================================================================
// Mahasangh Member Portal Authentication (/api/member-auth/*)
// Lightweight cached mobile lookup + scrypt 4-digit PIN + Email OTP Reset
// =========================================================================
const MEMBER_AUTH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MEMBER_AUTH_COOKIE_SECONDS = 30 * 24 * 60 * 60;
const MEMBER_SUMMARY_CACHE_TTL_MS = 60 * 1000;
const MEMBER_PIN_MAX_FAILS = 5;
const MEMBER_PIN_LOCKOUT_MS = 15 * 60 * 1000;
const MEMBER_OTP_EXPIRY_MS = 15 * 60 * 1000;

const memberAuthRateMap = new Map<string, { count: number; resetAt: number }>();
const memberAuthSummaryCache = new Map<string, { value: ApprovedMemberAuthSummary; expiresAt: number }>();
const mockMemberPinStore = new Map<string, MemberPinRecord>();
const mockMemberEmailUpdates = new Map<string, string>();
const mockKendraSetupStore = new Map<string, Record<string, any>>();
const mockKendraDiaryStore = new Map<string, Record<string, any>>();

const PREVIEW_MOCK_APPROVED_MEMBERS: ApprovedMemberAuthSummary[] = [
  {
    id: 'mock-member-president',
    memberNumber: 'MS/2026/00001',
    salutation: 'श्री.',
    fullName: 'राजेंद्र शिवाजी खैरनार',
    phone: '9860704098',
    email: 'contact@mahasangh.in',
    district: 'नाशिक',
    taluka: 'मालेगाव',
    centerName: 'पाटणे',
    officialPost: 'केंद्रप्रमुख',
  },
  {
    id: 'mock-member-dev',
    memberNumber: 'MS/2026/00002',
    salutation: 'श्री.',
    fullName: 'पद्माकर यशवंत शिंदे',
    phone: '7219123699',
    email: 'padmakarshinde043@gmail.com',
    district: 'जळगाव',
    taluka: 'अमळनेर',
    centerName: 'डांगरी',
    officialPost: 'केंद्रप्रमुख',
  },
];

function checkMemberAuthRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  if (memberAuthRateMap.size > 5000) {
    for (const [k, v] of memberAuthRateMap.entries()) {
      if (v.resetAt <= now) memberAuthRateMap.delete(k);
    }
  }
  const existing = memberAuthRateMap.get(key);
  if (!existing || existing.resetAt <= now) {
    memberAuthRateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

function hashMemberOtpCode(phone10: string, otp6: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`member-otp:${phone10}:${otp6}`)
    .digest('hex');
}

function verifyMemberOtpCode(phone10: string, otp6: string, storedHash: string): boolean {
  if (!otp6 || !storedHash || !/^[a-f0-9]{64}$/i.test(storedHash)) return false;
  const computed = Buffer.from(hashMemberOtpCode(phone10, otp6), 'utf-8');
  const expected = Buffer.from(storedHash, 'utf-8');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

async function findApprovedMemberForAuth(phone10: string): Promise<ApprovedMemberAuthSummary | null> {
  const clean10 = normalizeMemberPhone10(phone10);
  if (clean10.length !== 10) return null;

  const now = Date.now();
  const cached = memberAuthSummaryCache.get(clean10);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  let found: ApprovedMemberAuthSummary | null = null;
  if (isMysqlActive()) {
    found = await mysqlFindApprovedMemberSummaryByPhone(clean10);
  } else {
    const previewMatch = PREVIEW_MOCK_APPROVED_MEMBERS.find((m) => m.phone === clean10);
    if (previewMatch) {
      found = {
        ...previewMatch,
        email: mockMemberEmailUpdates.get(clean10) || previewMatch.email,
      };
    } else {
      const official = mockOfficials.find((o) => normalizeMemberPhone10(o.mobile) === clean10);
      if (official) {
        found = {
          id: String(official.id || `mock-${clean10}`),
          memberNumber: String(official.memberNumber || ''),
          salutation: String(official.salutation || 'श्री.'),
          fullName: [official.firstName, official.middleName, official.lastName].filter(Boolean).join(' ').trim(),
          phone: clean10,
          email: mockMemberEmailUpdates.get(clean10) || String(official.email || '').trim(),
          district: String(official.district || '').trim(),
          taluka: String(official.taluka || '').trim(),
          centerName: String(official.workingPlace || '').trim(),
          officialPost: String(official.currentCadre || 'केंद्रप्रमुख').trim(),
        };
      }
    }
  }

  if (found) {
    if (memberAuthSummaryCache.size > 4000) {
      memberAuthSummaryCache.clear();
    }
    memberAuthSummaryCache.set(clean10, {
      value: found,
      expiresAt: now + MEMBER_SUMMARY_CACHE_TTL_MS,
    });
  }
  return found;
}

async function getMemberPinUnified(phone10: string): Promise<MemberPinRecord | null> {
  if (isMysqlActive()) {
    return mysqlGetMemberPinRecord(phone10);
  }
  return mockMemberPinStore.get(phone10) || null;
}

async function saveMemberPinUnified(phone10: string, pinHash: string): Promise<void> {
  if (isMysqlActive()) {
    await mysqlSaveMemberPin(phone10, pinHash);
    return;
  }
  const nowIso = new Date().toISOString();
  const existing = mockMemberPinStore.get(phone10);
  mockMemberPinStore.set(phone10, {
    phone: phone10,
    pinHash,
    failedAttempts: 0,
    lockedUntil: '',
    resetOtpHash: '',
    resetOtpExpiresAt: '',
    pinCreatedAt: existing?.pinCreatedAt || nowIso,
    lastLoginAt: nowIso,
    loginCount: Math.max(1, (existing?.loginCount || 0) + 1),
    updatedAt: nowIso,
  });
}

async function recordMemberLoginSuccessUnified(phone10: string): Promise<void> {
  if (isMysqlActive()) {
    await mysqlRecordMemberLoginSuccess(phone10);
    return;
  }
  const existing = mockMemberPinStore.get(phone10);
  if (existing) {
    const nowIso = new Date().toISOString();
    existing.failedAttempts = 0;
    existing.lockedUntil = '';
    existing.pinCreatedAt = existing.pinCreatedAt || existing.updatedAt || nowIso;
    existing.lastLoginAt = nowIso;
    existing.loginCount = Math.max(1, (existing.loginCount || 0) + 1);
    existing.updatedAt = nowIso;
  }
}

async function recordMemberPinAttemptUnified(
  phone10: string,
  failedAttempts: number,
  lockedUntil: string
): Promise<void> {
  if (isMysqlActive()) {
    await mysqlRecordMemberPinAttempt(phone10, failedAttempts, lockedUntil);
    return;
  }
  const existing = mockMemberPinStore.get(phone10);
  if (existing) {
    existing.failedAttempts = failedAttempts;
    existing.lockedUntil = lockedUntil;
    existing.updatedAt = new Date().toISOString();
  }
}

async function saveMemberResetOtpUnified(
  phone10: string,
  otpHash: string,
  expiresAtIso: string
): Promise<void> {
  if (isMysqlActive()) {
    await mysqlSaveMemberResetOtp(phone10, otpHash, expiresAtIso);
    return;
  }
  const existing = mockMemberPinStore.get(phone10);
  mockMemberPinStore.set(phone10, {
    phone: phone10,
    pinHash: existing?.pinHash || '',
    failedAttempts: existing?.failedAttempts || 0,
    lockedUntil: existing?.lockedUntil || '',
    resetOtpHash: otpHash,
    resetOtpExpiresAt: expiresAtIso,
    updatedAt: new Date().toISOString(),
  });
}

function toSafeMemberPortalProfile(member: ApprovedMemberAuthSummary): MemberPortalProfile {
  return {
    id: member.id,
    memberNumber: member.memberNumber,
    salutation: member.salutation || 'श्री.',
    fullName: member.fullName,
    phone: member.phone,
    district: member.district,
    taluka: member.taluka,
    centerName: member.centerName,
    officialPost: member.officialPost || 'केंद्रप्रमुख',
  };
}

function issueMemberSessionResponse(
  req: express.Request,
  res: express.Response,
  member: ApprovedMemberAuthSummary,
  extra: Record<string, unknown> = {}
): void {
  const fullTitle = [member.salutation, member.fullName].filter(Boolean).join(' ').trim();
  const token = signSessionToken(
    {
      role: 'member',
      phone: member.phone,
      memberNumber: member.memberNumber,
      name: fullTitle,
      district: member.district,
    },
    MEMBER_AUTH_TOKEN_TTL_MS
  );
  setSessionCookie(res, token, req, MEMBER_AUTH_COOKIE_SECONDS);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    status: 'success',
    token,
    profile: toSafeMemberPortalProfile(member),
    ...extra,
  });
}

function buildMemberPinResetEmailHtml(params: {
  fullName: string;
  memberNumber: string;
  otp: string;
}): string {
  return `
  <div style="font-family: 'Noto Sans Devanagari', Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #f8fafc; padding: 18px 10px; color: #0f172a;">
    <div style="background: #ffffff; border: 2px solid #193568; border-radius: 14px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #0b1e33 0%, #193568 100%); padding: 18px; text-align: center; border-bottom: 4px solid #df6b16; color: #ffffff;">
        <div style="font-size: 12px; font-weight: 700; color: #fde047;">महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ</div>
        <div style="font-size: 19px; font-weight: 800; margin-top: 4px;">सदस्य लॉगिन पिन रिसेट OTP</div>
      </div>
      <div style="padding: 22px 20px; line-height: 1.7; font-size: 14.5px;">
        <p style="margin: 0 0 12px 0; font-weight: 700; color: #193568;">सप्रेम नमस्कार ${escapeEmailHtml(params.fullName)},</p>
        <p style="margin: 0 0 16px 0; color: #334155;">
          केंद्रप्रमुख सुविधा केंद्र लॉगिनसाठी नवीन 4 अंकी पिन सेट करण्याकरिता आपला 6 अंकी सुरक्षित OTP खालीलप्रमाणे आहे:
        </p>
        <div style="background: #eff6ff; border: 2px dashed #0284c7; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 16px;">
          <div style="font-size: 12px; font-weight: 700; color: #0369a1; margin-bottom: 4px;">ओटीपी कोड (OTP)</div>
          <div style="font-size: 32px; font-weight: 900; letter-spacing: 8px; font-family: monospace; color: #0b1e36;">${escapeEmailHtml(params.otp)}</div>
          <div style="font-size: 12px; color: #475569; margin-top: 6px;">हा OTP पुढील 15 मिनिटांपर्यंत वैध आहे.</div>
        </div>
        ${params.memberNumber ? `<p style="margin: 0 0 8px 0; font-size: 13px; color: #475569;">सदस्य क्रमांक: <strong>${escapeEmailHtml(params.memberNumber)}</strong></p>` : ''}
        <p style="margin: 0; font-size: 12.5px; color: #64748b;">हा OTP कोणाशीही शेअर करू नका. आपण विनंती केली नसल्यास हा ईमेल दुर्लक्षित करा.</p>
      </div>
    </div>
  </div>`;
}

app.post('/api/member-auth/check', async (req, res) => {
  try {
    const phone10 = normalizeMemberPhone10(req.body?.phone);
    if (phone10.length !== 10) {
      return res.status(400).json({
        status: 'error',
        message: 'कृपया वैध 10 अंकी मोबाईल क्रमांक प्रविष्ट करा.',
      });
    }

    const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');
    if (!checkMemberAuthRateLimit(`m-check:${clientIp}`, 40, 15 * 60 * 1000)) {
      return res.status(429).json({
        status: 'error',
        message: 'अनेक वेळा प्रयत्न झाल्यामुळे कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.',
      });
    }

    const member = await findApprovedMemberForAuth(phone10);
    if (!member) {
      res.setHeader('Cache-Control', 'no-store');
      return res.json({
        status: 'success',
        mode: 'not_member',
        isMember: false,
        message: 'हा मोबाईल क्रमांक महासंघाच्या मंजूर सदस्य यादीत आढळला नाही.',
      });
    }

    const pinRecord = await getMemberPinUnified(phone10);
    const hasPin = Boolean(pinRecord?.pinHash);
    const hasRegisteredEmail = isRealMemberAuthEmail(member.email);

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      status: 'success',
      mode: hasPin ? 'needs_pin_login' : 'needs_pin_setup',
      isMember: true,
      hasRegisteredEmail,
      maskedEmail: hasRegisteredEmail ? maskEmailForDisplay(member.email) : '',
      hasMemberNumber: Boolean(member.memberNumber),
      profile: toSafeMemberPortalProfile(member),
    });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'सदस्य पडताळणी करताना सर्व्हर त्रुटी आली.',
    });
  }
});

app.post('/api/member-auth/setup-pin', async (req, res) => {
  try {
    const phone10 = normalizeMemberPhone10(req.body?.phone);
    const pin = normalizeFourDigitPin(req.body?.pin);
    const confirmPin = normalizeFourDigitPin(req.body?.confirmPin);

    if (phone10.length !== 10) {
      return res.status(400).json({ status: 'error', message: 'कृपया वैध 10 अंकी मोबाईल क्रमांक प्रविष्ट करा.' });
    }
    if (!isValidFourDigitPinFormat(pin) || pin !== confirmPin) {
      return res.status(400).json({ status: 'error', message: 'दोन्ही ठिकाणी सारखा 4 अंकी पिन प्रविष्ट करा.' });
    }

    const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');
    if (!checkMemberAuthRateLimit(`m-setup:${clientIp}:${phone10}`, 15, 15 * 60 * 1000)) {
      return res.status(429).json({ status: 'error', message: 'अनेक वेळा प्रयत्न झाले आहेत. कृपया 15 मिनिटांनंतर प्रयत्न करा.' });
    }

    const member = await findApprovedMemberForAuth(phone10);
    if (!member) {
      return res.status(403).json({
        status: 'error',
        code: 'NOT_MEMBER',
        message: 'हा मोबाईल क्रमांक महासंघाच्या मंजूर सदस्य यादीत नाही.',
      });
    }

    const existingPin = await getMemberPinUnified(phone10);
    if (existingPin?.pinHash) {
      return res.status(409).json({
        status: 'error',
        code: 'PIN_ALREADY_SET',
        message: 'या क्रमांकासाठी 4 अंकी पिन आधीच तयार केलेला आहे. कृपया लॉगिन करा किंवा पिन रिसेट करा.',
      });
    }

    const pinHash = hashPassword(pin);
    await saveMemberPinUnified(phone10, pinHash);
    issueMemberSessionResponse(req, res, member, { pinCreated: true });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'पिन तयार करताना सर्व्हर त्रुटी आली.',
    });
  }
});

app.post('/api/member-auth/login', async (req, res) => {
  try {
    const phone10 = normalizeMemberPhone10(req.body?.phone);
    const pin = normalizeFourDigitPin(req.body?.pin);

    if (phone10.length !== 10 || !isValidFourDigitPinFormat(pin)) {
      return res.status(400).json({ status: 'error', message: 'कृपया 10 अंकी मोबाईल क्रमांक व 4 अंकी पिन टाका.' });
    }

    const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');
    if (!checkMemberAuthRateLimit(`m-login:${clientIp}:${phone10}`, 25, 15 * 60 * 1000)) {
      return res.status(429).json({ status: 'error', message: 'अनेक प्रयत्न झाल्यामुळे 15 मिनिटांनंतर पुन्हा प्रयत्न करा.' });
    }

    const member = await findApprovedMemberForAuth(phone10);
    if (!member) {
      return res.status(403).json({ status: 'error', code: 'NOT_MEMBER', message: 'हा मोबाईल क्रमांक महासंघाच्या मंजूर सदस्य यादीत नाही.' });
    }

    const pinRecord = await getMemberPinUnified(phone10);
    if (!pinRecord || !pinRecord.pinHash) {
      return res.status(409).json({
        status: 'error',
        code: 'NEEDS_PIN_SETUP',
        message: 'प्रथम आपला नवीन 4 अंकी पिन तयार करा.',
      });
    }

    const lockedUntilMs = pinRecord.lockedUntil ? Date.parse(pinRecord.lockedUntil) : 0;
    if (Number.isFinite(lockedUntilMs) && lockedUntilMs > Date.now()) {
      const minsLeft = Math.max(1, Math.ceil((lockedUntilMs - Date.now()) / 60000));
      return res.status(429).json({
        status: 'error',
        code: 'PIN_LOCKED',
        message: `चुकीच्या पिनमुळे खाते तात्पुरते लॉक आहे. कृपया ${minsLeft} मिनिटांनी पुन्हा प्रयत्न करा किंवा पिन रिसेट करा.`,
      });
    }

    const isValid = verifyPassword(pin, pinRecord.pinHash);
    if (!isValid) {
      const nextFails = (pinRecord.failedAttempts || 0) + 1;
      const shouldLock = nextFails >= MEMBER_PIN_MAX_FAILS;
      const nextLockUntil = shouldLock ? new Date(Date.now() + MEMBER_PIN_LOCKOUT_MS).toISOString() : '';
      await recordMemberPinAttemptUnified(phone10, shouldLock ? 0 : nextFails, nextLockUntil);
      return res.status(401).json({
        status: 'error',
        message: shouldLock
          ? '5 वेळा चुकीचा पिन टाकल्यामुळे खाते 15 मिनिटांसाठी लॉक केले आहे. पिन विसरल्यास ईमेलद्वारे रिसेट करा.'
          : `चुकीचा 4 अंकी पिन! (उर्वरित प्रयत्न: ${MEMBER_PIN_MAX_FAILS - nextFails})`,
      });
    }

    await recordMemberLoginSuccessUnified(phone10);

    issueMemberSessionResponse(req, res, member);
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'लॉगिन करताना सर्व्हर त्रुटी आली.',
    });
  }
});

app.post('/api/member-auth/forgot-pin/send-otp', async (req, res) => {
  try {
    const phone10 = normalizeMemberPhone10(req.body?.phone);
    const rawEmail = String(req.body?.email || '').trim();
    const submittedMemberNumber = String(req.body?.memberNumber || '').trim().toUpperCase();

    if (phone10.length !== 10) {
      return res.status(400).json({ status: 'error', message: 'कृपया वैध 10 अंकी मोबाईल क्रमांक प्रविष्ट करा.' });
    }
    if (!isRealMemberAuthEmail(rawEmail)) {
      return res.status(400).json({ status: 'error', message: 'कृपया वैध ईमेल आयडी प्रविष्ट करा (उदा. name@gmail.com).' });
    }

    const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');
    if (!checkMemberAuthRateLimit(`m-otp:${clientIp}:${phone10}`, 5, 15 * 60 * 1000)) {
      return res.status(429).json({
        status: 'error',
        message: 'अनेक वेळा OTP विनंती केल्यामुळे कृपया 15 मिनिटांनंतर पुन्हा प्रयत्न करा.',
      });
    }

    const member = await findApprovedMemberForAuth(phone10);
    if (!member) {
      return res.status(404).json({ status: 'error', message: 'या मोबाईल क्रमांकावर अधिकृत सदस्य नोंद आढळली नाही.' });
    }

    const hasRealRegisteredEmail = isRealMemberAuthEmail(member.email);
    if (hasRealRegisteredEmail) {
      if (rawEmail.toLowerCase() !== String(member.email || '').trim().toLowerCase()) {
        return res.status(403).json({
          status: 'error',
          message: 'आपण प्रविष्ट केलेला ईमेल आयडी आपल्या नोंदणीकृत सदस्य ईमेलशी जुळत नाही.',
        });
      }
    } else if (member.memberNumber) {
      if (!submittedMemberNumber || submittedMemberNumber !== member.memberNumber.trim().toUpperCase()) {
        return res.status(403).json({
          status: 'error',
          code: 'MEMBER_NUMBER_REQUIRED',
          message: 'नोंदणीत ईमेल नसल्यामुळे कृपया आपला अधिकृत सदस्य क्रमांक (उदा. MS/2026/...) बरोबर प्रविष्ट करा.',
        });
      }
    }

    const otp6 = String(crypto.randomInt(100000, 1000000));
    const otpHash = hashMemberOtpCode(phone10, otp6);
    const expiresAtIso = new Date(Date.now() + MEMBER_OTP_EXPIRY_MS).toISOString();
    await saveMemberResetOtpUnified(phone10, otpHash, expiresAtIso);

    const fullTitle = [member.salutation, member.fullName].filter(Boolean).join(' ').trim();
    const emailHtml = buildMemberPinResetEmailHtml({
      fullName: fullTitle,
      memberNumber: member.memberNumber,
      otp: otp6,
    });

    let emailRes: { sent: boolean; reason?: string } = { sent: false };
    try {
      emailRes = await sendMembershipEmail({
        to: rawEmail,
        subject: 'महासंघ सदस्य लॉगिन पिन रिसेट OTP',
        html: emailHtml,
      });
    } catch (mailErr: any) {
      emailRes = { sent: false, reason: mailErr?.message || 'Email delivery failed' };
    }

    const isPreviewNonProd = !isMysqlActive() && process.env.NODE_ENV !== 'production';
    if (!emailRes.sent && !isPreviewNonProd) {
      return res.status(502).json({
        status: 'error',
        message: 'ईमेलवर OTP पाठवताना तांत्रिक अडचण आली. कृपया काही वेळाने प्रयत्न करा किंवा महासंघ कार्यालयाशी संपर्क साधा.',
      });
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      status: 'success',
      sentViaEmail: emailRes.sent,
      message: emailRes.sent
        ? `${maskEmailForDisplay(rawEmail)} या ईमेलवर 6 अंकी OTP पाठवला आहे.`
        : `प्रीव्ह्यू मोड: ईमेल सर्व्हर बंद असल्यामुळे चाचणी OTP तयार केला आहे (${otp6}).`,
      ...(isPreviewNonProd && !emailRes.sent ? { previewOtp: otp6 } : {}),
    });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'OTP पाठवताना सर्व्हर त्रुटी आली.',
    });
  }
});

app.post('/api/member-auth/forgot-pin/verify-reset', async (req, res) => {
  try {
    const phone10 = normalizeMemberPhone10(req.body?.phone);
    const rawEmail = String(req.body?.email || '').trim();
    const otp6 = normalizeSixDigitOtp(req.body?.otp);
    const newPin = normalizeFourDigitPin(req.body?.newPin);
    const confirmPin = normalizeFourDigitPin(req.body?.confirmPin);

    if (phone10.length !== 10 || !isRealMemberAuthEmail(rawEmail)) {
      return res.status(400).json({ status: 'error', message: 'कृपया वैध मोबाईल क्रमांक व ईमेल प्रविष्ट करा.' });
    }
    if (!/^\d{6}$/.test(otp6)) {
      return res.status(400).json({ status: 'error', message: 'कृपया ईमेलवर आलेला 6 अंकी OTP टाका.' });
    }
    if (!isValidFourDigitPinFormat(newPin) || newPin !== confirmPin) {
      return res.status(400).json({ status: 'error', message: 'दोन्ही ठिकाणी सारखा 4 अंकी नवीन पिन टाका.' });
    }

    const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');
    if (!checkMemberAuthRateLimit(`m-reset:${clientIp}:${phone10}`, 10, 15 * 60 * 1000)) {
      return res.status(429).json({ status: 'error', message: 'अनेक वेळा प्रयत्न झाल्यामुळे 15 मिनिटांनंतर पुन्हा प्रयत्न करा.' });
    }

    const member = await findApprovedMemberForAuth(phone10);
    if (!member) {
      return res.status(404).json({ status: 'error', message: 'अधिकृत सदस्य नोंद आढळली नाही.' });
    }

    const hasRealRegisteredEmail = isRealMemberAuthEmail(member.email);
    if (hasRealRegisteredEmail && rawEmail.toLowerCase() !== String(member.email || '').trim().toLowerCase()) {
      return res.status(403).json({ status: 'error', message: 'नोंदणीकृत ईमेल आयडी जुळत नाही.' });
    }

    const pinRecord = await getMemberPinUnified(phone10);
    if (!pinRecord || !pinRecord.resetOtpHash || !pinRecord.resetOtpExpiresAt) {
      return res.status(400).json({ status: 'error', message: 'कृपया प्रथम ईमेलवर OTP मागवा.' });
    }

    const expiresMs = Date.parse(pinRecord.resetOtpExpiresAt);
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      return res.status(400).json({ status: 'error', message: 'हा OTP कालबाह्य झाला आहे. कृपया नवीन OTP मागवा.' });
    }

    if (!verifyMemberOtpCode(phone10, otp6, pinRecord.resetOtpHash)) {
      return res.status(401).json({ status: 'error', message: 'चुकीचा OTP! कृपया ईमेलमधील अचूक 6 अंकी कोड टाका.' });
    }

    const nextHash = hashPassword(newPin);
    await saveMemberPinUnified(phone10, nextHash);

    if (!hasRealRegisteredEmail) {
      if (isMysqlActive() && member.id) {
        try {
          await mysqlUpdateApplication(member.id, { email: rawEmail });
        } catch (updateErr) {
          console.warn('[MemberAuth] Failed syncing verified email to application:', member.id, updateErr);
        }
      } else {
        mockMemberEmailUpdates.set(phone10, rawEmail);
      }
      memberAuthSummaryCache.delete(phone10);
    }

    issueMemberSessionResponse(req, res, member, { pinReset: true });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'पिन रिसेट करताना सर्व्हर त्रुटी आली.',
    });
  }
});

app.get('/api/member-auth/me', async (req, res) => {
  try {
    const session = extractRequestSession(req);
    if (!session || session.role !== 'member' || !session.phone) {
      return res.json({ authenticated: false, profile: null });
    }
    const member = await findApprovedMemberForAuth(session.phone);
    if (!member) {
      clearSessionCookie(res, req);
      return res.json({ authenticated: false, profile: null });
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      authenticated: true,
      profile: toSafeMemberPortalProfile(member),
    });
  } catch (err: any) {
    return res.status(500).json({ authenticated: false, message: err?.message || 'Session error' });
  }
});

app.post('/api/member-auth/logout', (req, res) => {
  clearSessionCookie(res, req);
  res.json({ status: 'success' });
});

// =========================================================================
// Kendra Portal Cross-Device Sync API (Setup & Monthly Diary)
// =========================================================================

function sanitizeShortText(raw: unknown, maxLen = 160): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeServerKendraSetup(raw: any): Record<string, any> | null {
  if (!raw || typeof raw !== 'object') return null;
  const kendraName = sanitizeShortText(raw.kendraName, 160);
  if (!kendraName) return null;

  const seenSchools = new Set<string>();
  const schools: string[] = [];
  if (Array.isArray(raw.schools)) {
    for (const s of raw.schools) {
      const clean = sanitizeShortText(s, 140);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seenSchools.has(key)) continue;
      seenSchools.add(key);
      schools.push(clean);
      if (schools.length >= 100) break;
    }
  }

  return {
    kendraPramukhName: sanitizeShortText(raw.kendraPramukhName, 160),
    mobile: normalizeMemberPhone10(raw.mobile) || sanitizeShortText(raw.mobile, 20),
    kendraName,
    taluka: sanitizeShortText(raw.taluka, 120),
    district: sanitizeShortText(raw.district, 120),
    panchayatSamiti: sanitizeShortText(raw.panchayatSamiti, 160),
    zillaParishad: sanitizeShortText(raw.zillaParishad, 160),
    schools,
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt.trim().slice(0, 64)
        : new Date().toISOString(),
  };
}

function sanitizeServerSessionEntry(raw: any): Record<string, any> {
  return {
    school: sanitizeShortText(raw?.school, 160),
    text: String(raw?.text ?? '').trim().slice(0, 400),
    workType: sanitizeShortText(raw?.workType, 160),
    workText: String(raw?.workText ?? '').trim().slice(0, 400),
  };
}

function sanitizeServerDiaryPayload(
  raw: any,
  year: number,
  monthIndex: number
): Record<string, any> | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.records)) return null;
  const maxDays = new Date(year, monthIndex + 1, 0).getDate();
  if (raw.records.length === 0 || raw.records.length > 31) return null;

  const records = raw.records.slice(0, maxDays).map((rec: any, idx: number) => ({
    daynum: Number.isInteger(rec?.daynum) ? rec.daynum : idx + 1,
    dateLabel: sanitizeShortText(rec?.dateLabel, 48),
    dayName: sanitizeShortText(rec?.dayName, 32),
    isSunday: Boolean(rec?.isSunday),
    isHoliday: Boolean(rec?.isHoliday),
    holidayReason: sanitizeShortText(rec?.holidayReason, 200),
    isSplit: Boolean(rec?.isSplit),
    plannedMorning: sanitizeServerSessionEntry(rec?.plannedMorning),
    plannedAfternoon: sanitizeServerSessionEntry(rec?.plannedAfternoon),
    actualOverridden: Boolean(rec?.actualOverridden),
    ...(rec?.actualIsHoliday !== undefined ? { actualIsHoliday: Boolean(rec.actualIsHoliday) } : {}),
    ...(rec?.actualHolidayReason !== undefined
      ? { actualHolidayReason: sanitizeShortText(rec.actualHolidayReason, 200) }
      : {}),
    ...(rec?.actualIsSplit !== undefined ? { actualIsSplit: Boolean(rec.actualIsSplit) } : {}),
    actualMorning: sanitizeServerSessionEntry(rec?.actualMorning),
    actualAfternoon: sanitizeServerSessionEntry(rec?.actualAfternoon),
  }));

  return {
    year,
    monthIndex,
    monthName: sanitizeShortText(raw.monthName, 40),
    updatedAt:
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt.trim().slice(0, 64)
        : new Date().toISOString(),
    records,
  };
}

function requireMemberSyncSession(
  req: express.Request,
  res: express.Response,
  isMutation = false
): string | null {
  const session = extractRequestSession(req);
  if (!session || session.role !== 'member' || !session.phone) {
    res.status(401).json({
      status: 'error',
      message: 'सत्र समाप्त झाले आहे. कृपया पुन्हा लॉगिन करा.',
    });
    return null;
  }
  const phone10 = normalizeMemberPhone10(session.phone);
  if (phone10.length !== 10) {
    res.status(401).json({
      status: 'error',
      message: 'अवैध सदस्य सत्र.',
    });
    return null;
  }
  // CSRF guard for cookie-based mutations when Bearer token header is absent
  if (isMutation) {
    const authHeader = String(req.headers.authorization || '').trim();
    if (!authHeader.toLowerCase().startsWith('bearer ')) {
      const hasXrw = String(req.headers['x-requested-with'] || '').trim().length > 0;
      const origin = String(req.headers.origin || '').trim();
      const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      let originHostMatches = false;
      if (origin && expectedHost) {
        try {
          originHostMatches = new URL(origin).host === expectedHost;
        } catch {
          originHostMatches = false;
        }
      }
      if (!hasXrw && !originHostMatches) {
        res.status(403).json({
          status: 'error',
          message: 'सुरक्षा पडताळणी अयशस्वी.',
        });
        return null;
      }
    }
  }
  return phone10;
}

app.get('/api/kendra/state', async (req, res) => {
  const phone10 = requireMemberSyncSession(req, res, false);
  if (!phone10) return;

  try {
    let setup: Record<string, any> | null = null;
    let diaries: Array<Record<string, any>> = [];

    if (isMysqlActive()) {
      [setup, diaries] = await Promise.all([
        mysqlGetKendraSetup(phone10),
        mysqlListKendraDiaries(phone10),
      ]);
    } else {
      setup = mockKendraSetupStore.get(phone10) || null;
      const prefix = `${phone10}_`;
      for (const [key, val] of mockKendraDiaryStore.entries()) {
        if (key.startsWith(prefix)) diaries.push(val);
      }
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.json({ status: 'success', setup, diaries });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'डेटा लोड करताना त्रुटी आली.',
    });
  }
});

app.put('/api/kendra/setup', async (req, res) => {
  const phone10 = requireMemberSyncSession(req, res, true);
  if (!phone10) return;

  const cleanSetup = sanitizeServerKendraSetup(req.body?.setup ?? req.body);
  if (!cleanSetup) {
    return res.status(400).json({
      status: 'error',
      message: 'कृपया केंद्राचे नाव आणि वैध माहिती प्रविष्ट करा.',
    });
  }

  try {
    if (isMysqlActive()) {
      await mysqlSaveKendraSetup(phone10, cleanSetup);
    } else {
      mockKendraSetupStore.set(phone10, cleanSetup);
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ status: 'success', setup: cleanSetup });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'केंद्र माहिती सर्व्हरवर जतन करताना त्रुटी आली.',
    });
  }
});

app.get('/api/kendra/diary/:year/:monthIndex', async (req, res) => {
  const phone10 = requireMemberSyncSession(req, res, false);
  if (!phone10) return;

  const year = Number(req.params.year);
  const monthIndex = Number(req.params.monthIndex);
  if (!Number.isInteger(year) || year < 2020 || year > 2040 || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    return res.status(400).json({ status: 'error', message: 'अवैध महिना किंवा वर्ष.' });
  }

  try {
    const diary = isMysqlActive()
      ? await mysqlGetKendraDiary(phone10, year, monthIndex)
      : mockKendraDiaryStore.get(`${phone10}_${year}_${monthIndex}`) || null;

    res.setHeader('Cache-Control', 'no-store');
    return res.json({ status: 'success', diary });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'दैनंदिनी लोड करताना त्रुटी आली.',
    });
  }
});

app.put('/api/kendra/diary/:year/:monthIndex', async (req, res) => {
  const phone10 = requireMemberSyncSession(req, res, true);
  if (!phone10) return;

  const year = Number(req.params.year);
  const monthIndex = Number(req.params.monthIndex);
  if (!Number.isInteger(year) || year < 2020 || year > 2040 || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    return res.status(400).json({ status: 'error', message: 'अवैध महिना किंवा वर्ष.' });
  }

  const cleanDiary = sanitizeServerDiaryPayload(req.body?.diary ?? req.body, year, monthIndex);
  if (!cleanDiary) {
    return res.status(400).json({ status: 'error', message: 'अवैध दैनंदिनी माहिती.' });
  }

  try {
    if (isMysqlActive()) {
      await mysqlSaveKendraDiary(phone10, year, monthIndex, cleanDiary);
    } else {
      mockKendraDiaryStore.set(`${phone10}_${year}_${monthIndex}`, cleanDiary);
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ status: 'success', diary: cleanDiary });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'दैनंदिनी सर्व्हरवर जतन करताना त्रुटी आली.',
    });
  }
});

app.get('/api/admin/member-pin-stats', requireSuperAdmin, async (req, res) => {
  try {
    let stats;
    if (isMysqlActive()) {
      stats = await mysqlGetDistrictPinLoginStats();
    } else {
      const mockApprovedMembers = [
        ...PREVIEW_MOCK_APPROVED_MEMBERS.map((m) => ({
          phone: m.phone,
          salutation: m.salutation,
          fullName: m.fullName,
          memberNumber: m.memberNumber,
          district: m.district,
          taluka: m.taluka,
          centerName: m.centerName,
          officialPost: m.officialPost,
        })),
        ...mockOfficials.map((o) => ({
          phone: String(o.mobile || ''),
          salutation: String(o.salutation || 'श्री.'),
          fullName: [o.firstName, o.middleName, o.lastName].filter(Boolean).join(' ').trim(),
          memberNumber: String(o.memberNumber || ''),
          district: String(o.district || ''),
          taluka: String(o.taluka || ''),
          centerName: String(o.workingPlace || ''),
          officialPost: String(o.currentCadre || 'केंद्रप्रमुख'),
        })),
      ];
      stats = computeDistrictPinLoginStats({
        approvedMembers: mockApprovedMembers,
        pinRecords: Array.from(mockMemberPinStore.values()),
        kendraSetupPhones: Array.from(mockKendraSetupStore.keys()),
      });
    }

    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      status: 'success',
      backend: isMysqlActive() ? 'mysql' : 'mock',
      ...stats,
    });
  } catch (err: any) {
    return res.status(500).json({
      status: 'error',
      message: err?.message || 'जिल्हानिहाय पिन लॉगिन माहिती लोड करताना त्रुटी आली.',
    });
  }
});

app.get('/api/appointment-letter/public', async (req, res) => {
  try {
    const token = String(req.query.token || '').trim();
    const officialId = verifyAppointmentPortalToken(token);
    if (!officialId) {
      return res.status(403).json({
        status: 'error',
        message: 'ही नियुक्तीपत्र लिंक अवैध किंवा कालबाह्य आहे.',
      });
    }

    // 60-second lightweight memory cache prevents MySQL spikes when an entire district opens links simultaneously
    const now = Date.now();
    if (!publicAppointmentSnapshotCache || publicAppointmentSnapshotCache.expiresAt <= now) {
      const [officials, template] = await Promise.all([
        isMysqlActive() ? mysqlListOfficials() : Promise.resolve([...mockOfficials]),
        loadAppointmentLetterTemplateUnified(),
      ]);
      const officialsById = new Map<string, OfficialMember>();
      for (const o of officials) {
        if (o && o.id) officialsById.set(String(o.id), o);
      }
      publicAppointmentSnapshotCache = {
        expiresAt: now + 60_000,
        officialsById,
        serialMap: buildStatewideSerialMap(officials),
        template,
      };
    }

    let official = publicAppointmentSnapshotCache.officialsById.get(officialId);
    if (!official) {
      // Cache miss for a newly added official -> refresh once immediately
      const [officials, template] = await Promise.all([
        isMysqlActive() ? mysqlListOfficials() : Promise.resolve([...mockOfficials]),
        loadAppointmentLetterTemplateUnified(),
      ]);
      const officialsById = new Map<string, OfficialMember>();
      for (const o of officials) {
        if (o && o.id) officialsById.set(String(o.id), o);
      }
      publicAppointmentSnapshotCache = {
        expiresAt: Date.now() + 60_000,
        officialsById,
        serialMap: buildStatewideSerialMap(officials),
        template,
      };
      official = officialsById.get(officialId);
    }

    if (!official) {
      return res.status(404).json({
        status: 'error',
        message: 'संबंधित पदाधिकाऱ्याची नोंद आढळली नाही.',
      });
    }

    const serialNo = publicAppointmentSnapshotCache.serialMap.get(officialId) || 1;
    const template = publicAppointmentSnapshotCache.template;

    // Return only the non-sensitive fields required to render the official appointment letter
    res.setHeader('Cache-Control', 'private, max-age=30');
    res.json({
      status: 'success',
      serialNo,
      template,
      official: {
        id: official.id,
        salutation: official.salutation || 'श्री.',
        firstName: official.firstName || '',
        middleName: official.middleName || '',
        lastName: official.lastName || '',
        district: normalizeDistrictCanonical(official.district || ''),
        taluka: official.taluka || '',
        currentCadre: official.currentCadre || 'केंद्रप्रमुख',
        workingPlace: official.workingPlace || '',
        appointedPost: official.appointedPost || '',
        appointedDate: official.appointedDate || '',
        updatedAt: official.updatedAt || '',
      },
    });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'नियुक्तीपत्र लोड करताना त्रुटी आली.' });
  }
});

app.get('/api/db/rk/district-passwords', requirePresidentOrSuperAdmin, async (req, res) => {
  try {
    if (isMysqlActive()) {
      sendFreshJson(req, res, { map: await mysqlListDistrictPasswordStatuses() });
      return;
    }
    const statusMap: Record<string, string> = {};
    for (const [k, v] of Object.entries(mockDistrictPasswords)) {
      statusMap[k] = !v || verifyPassword(DEFAULT_DISTRICT_PASSWORD, v) ? 'AD2026' : '__CUSTOM__';
    }
    sendFreshJson(req, res, { map: statusMap });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/rk/district-passwords', requireOfficialEditor, async (req, res) => {
  try {
    const session = (req as express.Request & { authSession?: SessionPayload }).authSession;
    const district = String(req.body?.district || '').trim();
    const password = String(req.body?.password || '').trim();
    if (!district || !password) {
      return res.status(400).json({ status: 'error', message: 'जिल्हा व पासवर्ड आवश्यक आहे.' });
    }
    if (session?.role === 'district_admin' && session.district !== district) {
      return res.status(403).json({
        status: 'error',
        message: 'आपण फक्त स्वतःच्या जिल्ह्याचाच पासवर्ड बदलू शकता.',
      });
    }
    if (isMysqlActive()) {
      await mysqlSetDistrictPassword(district, password);
    } else {
      mockDistrictPasswords[district] = hashPassword(password);
    }
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/rk/appointed-posts', async (req, res) => {
  try {
    if (isMysqlActive()) {
      const bypass = req.query.refresh === '1' || req.query.refresh === 'true';
      const items = await getCachedOrFetch('posts:list', bypass, () => mysqlListAppointedPosts());
      sendFreshJson(req, res, { items, backend: 'mysql' });
      return;
    }
    sendFreshJson(req, res, { items: mockAppointedPosts ?? [], backend: 'mock' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/rk/appointed-posts', requirePresidentOrSuperAdmin, async (req, res) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const items: AppointedPostItem[] = rawItems
      .filter((p: any) => p && typeof p.name === 'string' && p.name.trim())
      .map((p: any) => {
        const level =
          p.level === 'mahila' ||
          p.level === 'state' ||
          p.level === 'division' ||
          p.level === 'district' ||
          p.level === 'taluka'
            ? p.level
            : undefined;
        return {
          name: String(p.name).trim(),
          isTaluka: level ? level === 'taluka' : Boolean(p.isTaluka),
          ...(level ? { level } : {}),
        };
      });

    if (items.length === 0) {
      return res.status(400).json({ status: 'error', message: 'किमान एक वैध पद आवश्यक आहे.' });
    }

    if (isMysqlActive()) {
      await mysqlSetAppointedPosts(items);
      invalidateReadCache('posts:');
    } else {
      mockAppointedPosts = items;
    }
    res.json({ status: 'success', items });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.get('/api/db/rk/president-password', requirePresidentOrSuperAdmin, async (req, res) => {
  try {
    if (isMysqlActive()) {
      const isDefault = await mysqlIsPresidentPasswordDefault();
      sendFreshJson(req, res, { isDefault, configured: true });
      return;
    }
    const isDefault = !mockPresidentPassword || verifyPassword(SUPER_ADMIN_PASSWORD, mockPresidentPassword);
    sendFreshJson(req, res, { isDefault, configured: true });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

app.post('/api/db/rk/president-password', requirePresidentOrSuperAdmin, async (req, res) => {
  try {
    const pass = String(req.body?.password || '').trim();
    if (isMysqlActive()) {
      await mysqlSetPresidentPassword(pass);
    } else {
      mockPresidentPassword = hashPassword(pass);
    }
    res.json({ status: 'success' });
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'Error' });
  }
});

// =========================================================================
// Razorpay API Routes
// =========================================================================

// 1. Get Public Razorpay Config
app.get('/api/razorpay/public-config', (_req, res) => {
  const config = loadRazorpayConfig();
  res.json({
    keyId: config.keyId,
    enabled: config.enabled && Boolean(config.keyId && config.keySecret)
  });
});

// 2. Admin: Get Full Razorpay Config (masked)
app.get('/api/razorpay/admin-config', requireAdminOrSubAdmin('manageRazorpay'), (req, res) => {
  const config = loadRazorpayConfig();
  res.json({
    keyId: config.keyId,
    keySecret: config.keySecret ? '••••••••' + config.keySecret.slice(-4) : '',
    webhookSecret: config.webhookSecret ? '••••••••' + config.webhookSecret.slice(-4) : '',
    enabled: config.enabled,
    hasSecret: Boolean(config.keySecret),
    hasWebhookSecret: Boolean(config.webhookSecret),
    webhookUrl: `${req.protocol}://${req.get('host')}/api/razorpay/webhook`
  });
});

// 3. Admin: Update Razorpay Config
app.post('/api/razorpay/admin-config', requireAdminOrSubAdmin('manageRazorpay'), (req, res) => {
  const { keyId, keySecret, webhookSecret, enabled } = req.body;
  const current = loadRazorpayConfig();

  const updated: RazorpayConfig = {
    keyId: typeof keyId === 'string' && keyId.trim() ? keyId.trim() : current.keyId,
    keySecret:
      typeof keySecret === 'string' && keySecret.trim() && !keySecret.includes('••••')
        ? keySecret.trim()
        : current.keySecret,
    webhookSecret:
      typeof webhookSecret === 'string' && webhookSecret.trim() && !webhookSecret.includes('••••')
        ? webhookSecret.trim()
        : current.webhookSecret,
    enabled: typeof enabled === 'boolean' ? enabled : true
  };

  saveRazorpayConfig(updated);
  res.json({
    status: 'success',
    message: 'Razorpay सेटिंग्ज यशस्वीरीत्या सेव्ह करण्यात आल्या.',
    keyId: updated.keyId,
    enabled: updated.enabled && Boolean(updated.keyId && updated.keySecret)
  });
});

// 4. Create Razorpay Order (Lifetime ₹100 + Annual ₹120 + Payment Gateway Charge ₹6.00 = ₹226.00)
const MEMBERSHIP_FEE_PAISE = 22600;

app.post('/api/razorpay/create-order', appSubmitLimiter, async (req, res) => {
  try {
    const { applicationId, fullName, phone, email, district } = req.body;
    const { instance, config } = getRazorpayInstance();

    if (!instance) {
      return res.status(400).json({
        status: 'error',
        message: 'Razorpay गेटवे अद्याप कॉन्फिगर केलेला नाही. कृपया ॲडमिन पॅनेलमध्ये Key ID व Key Secret प्रविष्ट करा.'
      });
    }

    const amountInPaise = MEMBERSHIP_FEE_PAISE;
    const receipt = `rcpt_${applicationId || Date.now()}`.substring(0, 40);

    const options = {
      amount: amountInPaise,
      currency: 'INR',
      receipt,
      notes: {
        applicationId: String(applicationId || ''),
        fullName: String(fullName || ''),
        phone: String(phone || ''),
        email: String(email || ''),
        district: String(district || '')
      }
    };

    const order = await instance.orders.create(options);

    res.json({
      status: 'success',
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: config.keyId
    });
  } catch (err: any) {
    console.error('Error creating Razorpay order:', err);
    res.status(500).json({
      status: 'error',
      message: 'Razorpay ऑर्डर आयडी तयार करताना त्रुटी आली: ' + (err.message || 'Error')
    });
  }
});

// 5. Verify Razorpay Payment Signature & Approve Application in Firestore
app.post('/api/razorpay/verify-payment', async (req, res) => {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, applicationId } = req.body;
    const config = loadRazorpayConfig();

    if (!config.keySecret) {
      return res.status(400).json({
        status: 'error',
        verified: false,
        message: 'Razorpay Key Secret अनुपलब्ध आहे.'
      });
    }

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        status: 'error',
        verified: false,
        message: 'पेमेंट तपशील अपूर्ण आहेत.'
      });
    }

    const text = `${razorpay_order_id}|${razorpay_payment_id}`;
    const generatedSignature = crypto
      .createHmac('sha256', config.keySecret)
      .update(text)
      .digest('hex');

    if (generatedSignature !== razorpay_signature) {
      return res.status(400).json({
        status: 'error',
        verified: false,
        message: 'पेमेंट स्वाक्षरी अमान्य (Invalid Signature). फसवणूक रोखली.'
      });
    }

    // Approve application directly on server after cryptographic verification
    let approvedApplication: Record<string, any> | null = null;
    try {
      approvedApplication = await approveApplicationOnServer({
        applicationId,
        paymentId: razorpay_payment_id,
        orderId: razorpay_order_id,
        source: 'razorpay_checkout'
      });
      invalidateReadCache('apps:');
      if (approvedApplication && !approvedApplication.welcomeEmailSent) {
        sendApprovalCongratulatoryEmail(approvedApplication, req).catch((e) => {
          console.warn('Verify-payment auto congratulatory email error:', e);
        });
      }
    } catch (approveErr) {
      console.error('Server approval after verify-payment warning:', approveErr);
    }

    const paymentProofToken = signPaymentProof(
      String(approvedApplication?.id || applicationId || ''),
      String(razorpay_payment_id)
    );

    res.json({
      status: 'success',
      verified: true,
      message: 'पेमेंट यशस्वीरीत्या पडताळले गेले (Signature Verified).',
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
      paymentProofToken,
      application: approvedApplication
    });
  } catch (err: any) {
    console.error('Error verifying Razorpay payment:', err);
    res.status(500).json({
      status: 'error',
      verified: false,
      message: 'पेमेंट पडताळणीमध्ये त्रुटी: ' + (err.message || 'Error')
    });
  }
});

// 6. Razorpay Webhook Listener (Automatic Approval on Confirmed Payment)
app.post('/api/razorpay/webhook', async (req, res) => {
  try {
    const config = loadRazorpayConfig();
    const webhookSecret = config.webhookSecret;
    const signature = req.headers['x-razorpay-signature'] as string | undefined;

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString('utf-8')
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body);

    if (webhookSecret) {
      if (!signature) {
        return res.status(400).json({ status: 'error', message: 'Missing x-razorpay-signature header' });
      }
      const expectedSignature = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawBody)
        .digest('hex');

      if (expectedSignature !== signature) {
        console.warn('Razorpay Webhook signature mismatch!');
        return res.status(400).json({ status: 'error', message: 'अमान्य वेबहूक स्वाक्षरी' });
      }
    }

    const event = JSON.parse(rawBody);
    console.log('Razorpay Webhook Event Received:', event.event);

    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const payment = event.payload?.payment?.entity;
      if (payment && (payment.status === 'captured' || event.event === 'order.paid')) {
        const paymentId = payment.id;
        const orderId = payment.order_id;
        const amountPaise = Number(payment.amount || 0);
        const phone = payment.contact || payment.notes?.phone;
        const email = payment.email || payment.notes?.email;
        const applicationId = payment.notes?.applicationId;

        console.log(
          `✓ Webhook Payment Captured! Payment ID: ${paymentId}, Amount: ₹${(amountPaise / 100).toFixed(2)}, Phone: ${phone}`
        );

        // Accepts current ₹226.00 (22600 paise) as well as legacy ₹225.20 / ₹220 payments in transit
        if (amountPaise >= 22000) {
          const updated = await approveApplicationOnServer({
            applicationId,
            phone,
            email,
            paymentId,
            orderId,
            source: 'razorpay_webhook'
          });
          invalidateReadCache('apps:');
          if (updated) {
            console.log(`✓ Application ${updated.id} approved via Webhook -> ${updated.memberNumber}`);
            if (!updated.welcomeEmailSent) {
              sendApprovalCongratulatoryEmail(updated, req).catch((e) => {
                console.warn('Webhook auto approval congratulatory email error:', e);
              });
            }
          }
        } else {
          console.warn(`Webhook payment ignored because amount (${amountPaise}) < 22000 paise.`);
        }
      }
    }

    res.json({ status: 'ok', received: true });
  } catch (err: any) {
    console.error('Razorpay Webhook Processing Error:', err);
    res.status(500).json({ status: 'error', message: err.message });
  }
});

// 7. Admin: Direct Live Sync of Captured Razorpay Payments vs Pending Applications
app.post('/api/razorpay/sync-pending-payments', requireAdminOrSubAdmin(['approveMembers', 'manageRazorpay']), async (req, res) => {
  try {
    const { instance } = getRazorpayInstance();
    if (!instance) {
      return res.status(400).json({
        status: 'error',
        message: 'Razorpay API Key ID व Key Secret अद्याप कॉन्फिगर केलेले नाहीत. कृपया आधी "बँक / Razorpay सेटिंग्ज" मधून सेट करा.',
      });
    }

    const daysRaw = Number(req.body?.daysBack || 30);
    const daysBack = Number.isFinite(daysRaw) ? Math.min(Math.max(Math.round(daysRaw), 1), 180) : 30;
    const toEpoch = Math.floor(Date.now() / 1000);
    const fromEpoch = toEpoch - daysBack * 86400;

    const allPayments: RazorpayApiPaymentLike[] = [];
    const pageSize = 100;
    const maxPages = 15; // Up to 1,500 most recent payments inside selected window

    for (let page = 0; page < maxPages; page++) {
      const batch = (await instance.payments.all({
        from: fromEpoch,
        to: toEpoch,
        count: pageSize,
        skip: page * pageSize,
      })) as unknown as { items?: RazorpayApiPaymentLike[]; count?: number };

      const items = Array.isArray(batch?.items) ? batch.items : [];
      allPayments.push(...items);
      if (items.length < pageSize) break;
    }

    const applications = isMysqlActive()
      ? await mysqlListApplications(false)
      : Array.isArray(req.body?.applications)
        ? req.body.applications
        : [];

    const matchResult = matchRazorpayPaymentsWithPendingApps({
      payments: allPayments,
      applications,
      minAmountPaise: 22000,
    });

    sendFreshJson(req, res, {
      status: 'success',
      daysBack,
      ...matchResult,
    });
  } catch (err: any) {
    console.error('Error syncing Razorpay payments:', err);
    const rawDesc =
      err?.error?.description ||
      err?.message ||
      'Razorpay सर्व्हरशी संपर्क साधताना तांत्रिक अडचण आली.';
    const statusCode = Number(err?.statusCode) === 401 ? 401 : 500;
    const message =
      statusCode === 401
        ? 'Razorpay Key ID किंवा Key Secret अवैध आहे. कृपया "बँक / Razorpay सेटिंग्ज" मधून तपासा.'
        : `Razorpay पेमेंट तपासताना त्रुटी आली: ${rawDesc}`;
    res.status(statusCode).json({ status: 'error', message });
  }
});

// =========================================================================
// Unified Contact Mailbox API (IMAP + SMTP for contact@mahasangh.in)
// =========================================================================
app.get('/api/mailbox/messages', requireAdminOrSubAdmin('manageContactMessages'), async (req, res) => {
  const cfg = loadContactMailboxConfig();
  const folder = String(req.query.folder || 'INBOX').trim() || 'INBOX';
  const limitRaw = Number(req.query.limit || 40);
  const limitCount = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 80) : 40;

  if (!cfg.host || !cfg.user || !cfg.pass) {
    return res.json({
      status: 'error',
      account: cfg.user,
      host: cfg.host,
      imapPort: cfg.imapPort,
      smtpPort: cfg.smtpPort,
      items: [],
      message: 'ईमेल खाते तपशील उपलब्ध नाहीत.',
    });
  }

  let client: ImapFlow | null = null;
  let activeHost = cfg.host;
  try {
    const connected = await connectContactImapWithFallback(cfg);
    client = connected.client;
    activeHost = connected.activeHost;
    const lock = await client.getMailboxLock(folder);
    try {
      const mbox = client.mailbox;
      const totalExists = mbox && typeof mbox !== 'boolean' ? Number(mbox.exists || 0) : 0;
      if (totalExists === 0) {
        return res.json({
          status: 'success',
          account: cfg.user,
          host: activeHost,
          imapPort: cfg.imapPort,
          smtpPort: cfg.smtpPort,
          totalCount: 0,
          items: [],
        });
      }

      const startSeq = Math.max(1, totalExists - limitCount + 1);
      const range = `${startSeq}:*`;
      const parsedEmails: Array<{
        uid: number;
        messageId: string;
        folder: string;
        fromName: string;
        fromEmail: string;
        toEmail: string;
        subject: string;
        textBody: string;
        snippet: string;
        date: string;
        isRead: boolean;
        hasAttachments: boolean;
        attachmentNames: string[];
      }> = [];

      for await (const msg of client.fetch(range, {
        uid: true,
        flags: true,
        envelope: true,
        internalDate: true,
        source: true,
      })) {
        let fromName = '';
        let fromEmail = '';
        let toEmail = cfg.user;
        let subject = '(विषय नाही)';
        let messageId = '';
        let textBody = '';
        let attachmentNames: string[] = [];
        let dateIso = msg.internalDate ? new Date(msg.internalDate).toISOString() : new Date().toISOString();

        if (msg.source) {
          const parsed = await simpleParser(msg.source);
          const fromFirst = parsed.from?.value?.[0];
          fromName = String(fromFirst?.name || '').trim();
          fromEmail = String(fromFirst?.address || '').trim();
          const toObj = parsed.to;
          if (toObj && !Array.isArray(toObj) && toObj.value?.[0]?.address) {
            toEmail = String(toObj.value[0].address).trim();
          } else if (Array.isArray(toObj) && toObj[0]?.value?.[0]?.address) {
            toEmail = String(toObj[0].value[0].address).trim();
          }
          subject = String(parsed.subject || '(विषय नाही)').trim();
          messageId = String(parsed.messageId || '').trim();
          if (parsed.date) dateIso = parsed.date.toISOString();
          textBody = String(parsed.text || '').trim();
          const htmlBody = typeof parsed.html === 'string' ? parsed.html : '';
          if (!textBody && htmlBody) {
            textBody = htmlBody
              .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
          }
          if (Array.isArray(parsed.attachments)) {
            attachmentNames = parsed.attachments
              .map((a) => String(a.filename || '').trim())
              .filter(Boolean);
          }
        } else if (msg.envelope) {
          const fromFirst = msg.envelope.from?.[0];
          fromName = String(fromFirst?.name || '').trim();
          fromEmail = String(fromFirst?.address || '').trim();
          subject = String(msg.envelope.subject || '(विषय नाही)').trim();
          messageId = String(msg.envelope.messageId || '').trim();
          if (msg.envelope.date) dateIso = new Date(msg.envelope.date).toISOString();
        }

        parsedEmails.push({
          uid: msg.uid,
          messageId,
          folder,
          fromName: fromName || fromEmail || 'अज्ञात प्रेषक',
          fromEmail,
          toEmail,
          subject,
          textBody,
          snippet: textBody.slice(0, 220),
          date: dateIso,
          isRead: Boolean(
            msg.flags &&
              Array.from(msg.flags).some((f) => String(f).toLowerCase() === '\\seen')
          ),
          hasAttachments: attachmentNames.length > 0,
          attachmentNames,
        });
      }

      parsedEmails.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime() || b.uid - a.uid);

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        status: 'success',
        account: cfg.user,
        host: activeHost,
        imapPort: cfg.imapPort,
        smtpPort: cfg.smtpPort,
        totalCount: totalExists,
        items: parsedEmails,
      });
    } finally {
      lock.release();
    }
  } catch (err: any) {
    console.warn('IMAP mailbox fetch error:', err?.message || err);
    res.json({
      status: 'error',
      account: cfg.user,
      host: activeHost,
      imapPort: cfg.imapPort,
      smtpPort: cfg.smtpPort,
      totalCount: 0,
      items: [],
      message: 'ईमेल सर्व्हरशी संपर्क साधताना अडचण आली: ' + (err?.message || 'IMAP Error'),
    });
  } finally {
    if (client) {
      await client.logout().catch(() => {});
    }
  }
});

app.post('/api/mailbox/send', requireAdminOrSubAdmin('manageContactMessages'), async (req, res) => {
  try {
    const cfg = loadContactMailboxConfig();
    const to = String(req.body?.to || '').trim();
    const subject = String(req.body?.subject || '').trim();
    const text = String(req.body?.text || '').trim();
    const replyToMessageId = String(req.body?.replyToMessageId || '').trim();

    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return res.status(400).json({ status: 'error', message: 'कृपया वैध प्राप्तकर्ता ई-मेल पत्ता (To Email) प्रविष्ट करा.' });
    }
    if (!subject) {
      return res.status(400).json({ status: 'error', message: 'कृपया ई-मेलचा विषय (Subject) प्रविष्ट करा.' });
    }
    if (!text) {
      return res.status(400).json({ status: 'error', message: 'कृपया ई-मेलचा संदेश (Message) प्रविष्ट करा.' });
    }

    const htmlBody = `
      <div style="font-family: 'Noto Sans Devanagari', Arial, sans-serif; max-width: 620px; margin: 0 auto; background: #f8fafc; padding: 18px; color: #0f172a;">
        <div style="background: #ffffff; border: 1.5px solid #cbd5e1; border-radius: 10px; overflow: hidden;">
          <div style="background: #193568; color: #ffffff; padding: 14px 18px; border-bottom: 3px solid #efb24b;">
            <div style="font-size: 11px; color: #fde047; font-weight: 700;">महाराष्ट्र राज्य</div>
            <div style="font-size: 16px; font-weight: 800;">केंद्रप्रमुख व अधिकारी महासंघ</div>
          </div>
          <div style="padding: 18px; font-size: 14px; line-height: 1.7; white-space: pre-wrap; color: #1e293b;">${escapeEmailHtml(text)}</div>
          <div style="background: #f1f5f9; border-top: 1px solid #e2e8f0; padding: 12px 18px; font-size: 12px; color: #475569;">
            सादर,<br>
            <strong>महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ</strong><br>
            अधिकृत संपर्क ई-मेल: ${escapeEmailHtml(cfg.user)} | वेबसाईट: <a href="https://mahasangh.in" style="color: #193568;">mahasangh.in</a>
          </div>
        </div>
      </div>
    `;

    const mailOptions = {
      from: `"महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ" <${cfg.user}>`,
      replyTo: cfg.user,
      to,
      subject,
      text,
      html: htmlBody,
      ...(replyToMessageId
        ? {
            inReplyTo: replyToMessageId,
            references: replyToMessageId,
          }
        : {}),
    };

    let info: any = null;
    let lastSmtpErr: any = null;
    for (const hostCandidate of getContactMailHostCandidates(cfg.host)) {
      const transporter = nodemailer.createTransport({
        host: hostCandidate,
        port: cfg.smtpPort,
        secure: cfg.smtpPort === 465,
        auth: {
          user: cfg.user,
          pass: cfg.pass,
        },
        tls: {
          rejectUnauthorized: false,
        },
      });
      try {
        info = await transporter.sendMail(mailOptions);
        break;
      } catch (smtpErr: any) {
        lastSmtpErr = smtpErr;
        const code = String(smtpErr?.code || '').toUpperCase();
        const msg = String(smtpErr?.message || '');
        if (!(code === 'ENOTFOUND' || code === 'EAI_AGAIN' || /ENOTFOUND|getaddrinfo/i.test(msg))) {
          throw smtpErr;
        }
      }
    }
    if (!info) {
      throw lastSmtpErr || new Error('SMTP send failed');
    }

    // Best-effort sync to IMAP Sent folder so Roundcube & mobile Gmail/Outlook stay in sync
    try {
      const streamTransporter = nodemailer.createTransport({
        streamTransport: true,
        buffer: true,
        newline: 'windows',
      });
      const built = await streamTransporter.sendMail(mailOptions);
      const rawBuffer = built.message as Buffer;
      if (Buffer.isBuffer(rawBuffer)) {
        const { client: imapClient } = await connectContactImapWithFallback(cfg);
        try {
          const mailboxes = await imapClient.list();
          const sentBox = mailboxes.find(
            (b) =>
              b.specialUse === '\\Sent' ||
              /^sent$/i.test(b.name) ||
              /^inbox\.sent$/i.test(b.path)
          );
          if (sentBox) {
            await imapClient.append(sentBox.path, rawBuffer, ['\\Seen']);
          }
        } finally {
          await imapClient.logout().catch(() => {});
        }
      }
    } catch (appendErr) {
      console.warn('Sent-folder IMAP sync skipped:', appendErr);
    }

    res.json({
      status: 'success',
      sent: true,
      from: cfg.user,
      to,
      messageId: info.messageId || '',
    });
  } catch (err: any) {
    console.error('SMTP mailbox send error:', err);
    res.status(500).json({
      status: 'error',
      sent: false,
      message: 'ई-मेल पाठवताना त्रुटी आली: ' + (err?.message || 'SMTP Error'),
    });
  }
});

app.post('/api/mailbox/mark-read', requireAdminOrSubAdmin('manageContactMessages'), async (req, res) => {
  const cfg = loadContactMailboxConfig();
  const uid = Number(req.body?.uid);
  const isRead = Boolean(req.body?.isRead);
  const folder = String(req.body?.folder || 'INBOX').trim() || 'INBOX';

  if (!Number.isFinite(uid) || uid <= 0) {
    return res.status(400).json({ status: 'error', message: 'Invalid email UID' });
  }

  let client: ImapFlow | null = null;
  try {
    const connected = await connectContactImapWithFallback(cfg);
    client = connected.client;
    const lock = await client.getMailboxLock(folder);
    try {
      const uidRange = String(uid);
      const updated = isRead
        ? await client.messageFlagsAdd(uidRange, ['\\Seen'], { uid: true })
        : await client.messageFlagsRemove(uidRange, ['\\Seen'], { uid: true });
      if (!updated) {
        return res.status(500).json({ status: 'error', message: 'Could not update email read flag on IMAP server' });
      }
      res.json({ status: 'success', uid, isRead });
    } finally {
      lock.release();
    }
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'IMAP Error' });
  } finally {
    if (client) {
      await client.logout().catch(() => {});
    }
  }
});

app.delete('/api/mailbox/message/:uid', requireAdminOrSubAdmin('manageContactMessages'), async (req, res) => {
  const cfg = loadContactMailboxConfig();
  const uid = Number(req.params.uid);
  const folder = String(req.query.folder || 'INBOX').trim() || 'INBOX';

  if (!Number.isFinite(uid) || uid <= 0) {
    return res.status(400).json({ status: 'error', message: 'Invalid email UID' });
  }

  let client: ImapFlow | null = null;
  try {
    const connected = await connectContactImapWithFallback(cfg);
    client = connected.client;
    const lock = await client.getMailboxLock(folder);
    try {
      await client.messageDelete(String(uid), { uid: true });
      res.json({ status: 'success', uid });
    } finally {
      lock.release();
    }
  } catch (err: any) {
    res.status(500).json({ status: 'error', message: err?.message || 'IMAP Error' });
  } finally {
    if (client) {
      await client.logout().catch(() => {});
    }
  }
});

// =========================================================================
// Vite Dev Server / Static Production Mounting
// =========================================================================
async function startServer() {
  const hasDist = fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));
  let useViteDev = process.env.NODE_ENV !== 'production';

  // Explicit SEO crawler endpoints (never let SPA fallback serve HTML for robots.txt or sitemap.xml)
  app.get('/robots.txt', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', 'robots.txt'),
      path.resolve(process.cwd(), 'public', 'robots.txt'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.sendFile(p);
      }
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.send(
      'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /center-update\nDisallow: /api/\n\nSitemap: https://mahasangh.in/sitemap.xml\n'
    );
  });

  app.get('/sitemap.xml', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', 'sitemap.xml'),
      path.resolve(process.cwd(), 'public', 'sitemap.xml'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        res.setHeader('Content-Type', 'application/xml; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.sendFile(p);
      }
    }
    return res.status(404).type('text/plain').send('Sitemap not found');
  });

  // Serve PWABuilder-compliant Web App Manifest (browser install popups remain suppressed client-side)
  app.get(['/manifest.webmanifest', '/manifest.json', '/site.webmanifest'], (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', 'manifest.webmanifest'),
      path.resolve(process.cwd(), 'public', 'manifest.webmanifest'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        return res.sendFile(p);
      }
    }
    return res.status(404).type('text/plain').send('Manifest not found');
  });

  // Serve lightweight Mahasangh offline fallback page
  app.get('/offline.html', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', 'offline.html'),
      path.resolve(process.cwd(), 'public', 'offline.html'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache');
        return res.sendFile(p);
      }
    }
    return res.status(404).type('text/plain').send('Offline page not found');
  });

  // Serve the real Service Worker (public/sw.js or dist/sw.js) for Web Push Notifications & offline caching
  app.get('/sw.js', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', 'sw.js'),
      path.resolve(process.cwd(), 'public', 'sw.js'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Service-Worker-Allowed', '/');
        return res.sendFile(p);
      }
    }
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.status(404).send('// Service worker not found');
  });
  app.get('/registerSW.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.status(200).send('');
  });

  // Prevent directory listing probes (return 403 Forbidden for static directory paths)
  const BLOCKED_DIR_PATHS = new Set([
    '/assets',
    '/assets/',
    '/assets/aistudio',
    '/assets/aistudio/',
    '/.well-known',
    '/.well-known/',
    '/uploads',
    '/uploads/',
    '/public',
    '/public/',
    '/dist',
    '/dist/',
    '/src',
    '/src/',
  ]);
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const reqPath = req.path || '/';
    if (reqPath === '/' || reqPath.startsWith('/api')) return next();

    const lowerPath = reqPath.toLowerCase();
    if (BLOCKED_DIR_PATHS.has(lowerPath)) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.status(403).send('403 Forbidden');
    }

    // Also block direct requests to any existing static subdirectory inside dist/, public/, or uploads/
    const relPath = reqPath.replace(/^\/+/, '');
    if (relPath && !relPath.includes('..')) {
      const staticDirsToCheck: Array<{ base: string; subPath: string }> = [
        { base: path.resolve(process.cwd(), 'dist'), subPath: relPath },
        { base: path.resolve(process.cwd(), 'public'), subPath: relPath },
      ];
      if (lowerPath.startsWith('/uploads/')) {
        staticDirsToCheck.push({
          base: UPLOADS_ROOT_DIR,
          subPath: relPath.replace(/^uploads\/+/i, ''),
        });
      }
      for (const item of staticDirsToCheck) {
        if (!item.subPath) continue;
        const resolved = path.resolve(item.base, item.subPath);
        if (resolved.startsWith(item.base + path.sep) && fs.existsSync(resolved)) {
          try {
            if (fs.statSync(resolved).isDirectory()) {
              res.setHeader('Content-Type', 'text/plain; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store');
              return res.status(403).send('403 Forbidden');
            }
          } catch {
            // ignore stat error
          }
        }
      }
    }

    if (lowerPath === '/admin' || lowerPath.startsWith('/admin/') || lowerPath === '/center-update') {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    return next();
  });

  // Serve compressed banners, news photos, videos & GR PDFs from server disk with 1-year immutable caching
  app.use(
    '/uploads',
    express.static(UPLOADS_ROOT_DIR, {
      dotfiles: 'deny',
      index: false,
      redirect: false,
      fallthrough: false,
      setHeaders: (res, filePath) => {
        const normalized = filePath.replace(/\\/g, '/').toLowerCase();
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (normalized.includes('/whatsapp/')) {
          res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        } else {
          res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
        }
        if (normalized.endsWith('.pdf')) {
          res.setHeader('Content-Disposition', 'inline');
        } else {
          res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; media-src 'self'; sandbox");
        }
      },
    }),
    (_err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).send('Not Found');
    }
  );

  // Digital Asset Links for Android TWA / Google Play Deep Links verification
  // IMPORTANT: Express res.sendFile() rejects dot-directories like `.well-known` with 404 NotFoundError unless dotfiles:'allow' or fs.readFileSync is used!
  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const candidates = [
      path.resolve(process.cwd(), 'dist', '.well-known', 'assetlinks.json'),
      path.resolve(process.cwd(), 'public', '.well-known', 'assetlinks.json'),
    ];
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        try {
          const jsonText = fs.readFileSync(p, 'utf8');
          res.status(200);
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          return res.send(jsonText);
        } catch {
          // try next candidate
        }
      }
    }
    res.status(200);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.send('[]');
  });

  if (useViteDev) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false },
        appType: 'spa'
      });
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) return next();
          const patchedCode = result.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR WebSocket disabled */'
            )
            .replace(
              'throw new Error("send was called before connect");',
              'return;'
            )
            .replace(
              'throw new Error("invoke was called before connect");',
              'return;'
            );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-cache');
          return res.send(patchedCode);
        } catch {
          return next();
        }
      });
      // Route-specific SEO HTML transform in dev mode for founder profile URLs (e.g. /rajendra-khairnar)
      app.use(async (req, res, next) => {
        if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.includes('.')) {
          return next();
        }
        const normalizedReqPath = (req.path || '/').toLowerCase().replace(/\/+$/, '') || '/';
        if (!FOUNDER_PROFILE_ALIASES.has(normalizedReqPath)) {
          return next();
        }
        try {
          const rawHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
          const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
          const seoHtml = applyRouteSeoToHtml(transformed, req.path);
          res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.send(seoHtml);
        } catch {
          return next();
        }
      });
      app.use(vite.middlewares);
    } catch (viteErr) {
      if (hasDist) {
        console.warn('Vite not installed; serving built dist/ directory.');
        useViteDev = false;
      } else {
        throw viteErr;
      }
    }
  }

  if (!useViteDev) {
    const distIndexPath = path.resolve(process.cwd(), 'dist', 'index.html');
    let cachedDistIndexHtml: string | null = null;
    let cachedDistIndexMtime = 0;

    const readFreshDistIndexHtml = (): string | null => {
      try {
        if (!fs.existsSync(distIndexPath)) return null;
        const stat = fs.statSync(distIndexPath);
        if (!cachedDistIndexHtml || stat.mtimeMs !== cachedDistIndexMtime) {
          cachedDistIndexHtml = fs.readFileSync(distIndexPath, 'utf8');
          cachedDistIndexMtime = stat.mtimeMs;
        }
        return cachedDistIndexHtml;
      } catch {
        return cachedDistIndexHtml;
      }
    };

    app.use(
      express.static(path.resolve(process.cwd(), 'dist'), {
        redirect: false,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/registerSW.js')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (/\.(?:webp|png|jpe?g|svg|ico|woff2?|avif)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=2592000');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=86400');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api')) {
        // Never serve index.html for missing hashed Vite JS/CSS asset chunks (causes MIME/dynamic import errors)
        if (
          req.path.startsWith('/assets/') ||
          /\.(?:js|mjs|css|map|wasm)$/i.test(req.path)
        ) {
          res.setHeader('Cache-Control', 'no-store');
          return res.status(404).type('text/plain').send('Asset not found');
        }
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        const baseHtml = readFreshDistIndexHtml();
        if (baseHtml) {
          const seoHtml = applyRouteSeoToHtml(baseHtml, req.path);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          return res.send(seoHtml);
        }
        return res.sendFile(distIndexPath);
      } else {
        next();
      }
    });
  }

  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    if (isMysqlActive()) {
      ensureMysqlSchema().catch((err) => {
        console.warn('Startup MySQL schema auto-heal notice:', err?.message || err);
      });
    }
  });
}

startServer();
