import {
  OfficialMember,
  formatAppointedPostWithTaluka,
  getAppointmentCommitteeInfo,
} from '../data/rkMaharashtraData';
import { normalizeOfficialCadre } from '../data/mahasanghData';
import { formatDateWithEnglishDigits } from './formatters';
import { A4_MM_HEIGHT, A4_MM_WIDTH, A4_PX_HEIGHT, A4_PX_WIDTH, escapePdfHtml } from './pdfReportLayout';

export const APPOINTMENT_LETTER_TEMPLATE_SETTING_KEY = 'appointment_letter_template';
export const APPOINTMENT_LETTER_EMAIL_OVERRIDES_KEY = 'appointment_letter_email_overrides';
export const APPOINTMENT_LETTER_EMAIL_LOGS_KEY = 'appointment_letter_email_logs';

export interface AppointmentLetterTemplateConfig {
  // Visibility toggles
  showHeaderBanner: boolean;
  showOutward: boolean;
  showTitle: boolean;
  showRecipient: boolean;
  showSubject: boolean;
  showBody: boolean;
  showCallout: boolean;
  showPara3: boolean;
  showSign1: boolean;
  showSign2: boolean;

  // Images
  headerImageUrl: string;
  bgImageUrl: string;
  customImageUrl: string;
  sign1ImageUrl: string;
  sign2ImageUrl: string;

  // Typography & Full-A4 Layout tuning
  fontFamily: string;
  bodyFontSize: number;
  lineHeight: number;
  textColor: string;
  primaryColor: string;
  accentColor: string;
  goldColor: string;
  contentTopOffset: number;
  headerMaxHeight: number;

  // Editable official Marathi text
  titleText: string;
  useDynamicSubject: boolean;
  customSubjectText: string;
  greetingText: string;
  para1Text: string;
  para2Text: string;
  calloutPrefixText: string;
  calloutSuffixText: string;
  para3Text: string;

  // Dual signatures
  sign1Name: string;
  sign1Role: string;
  sign2Name: string;
  sign2Role: string;
}

export const LETTER_FONT_OPTIONS: Array<{ value: string; label: string }> = [
  {
    value: "'Noto Sans Devanagari', sans-serif",
    label: 'Noto Sans Devanagari (अधिकृत)',
  },
  {
    value: "'Mukta', 'Noto Sans Devanagari', sans-serif",
    label: 'Mukta (सुस्पष्ट)',
  },
  {
    value: "'Tiro Devanagari Marathi', Georgia, serif",
    label: 'Tiro Devanagari (पारंपरिक सेरिफ)',
  },
];

export const DEFAULT_APPOINTMENT_LETTER_TEMPLATE: AppointmentLetterTemplateConfig = {
  showHeaderBanner: true,
  showOutward: true,
  showTitle: true,
  showRecipient: true,
  showSubject: true,
  showBody: true,
  showCallout: true,
  showPara3: true,
  showSign1: true,
  showSign2: true,

  headerImageUrl: '/heding.jpg',
  bgImageUrl: '',
  customImageUrl: '',
  sign1ImageUrl: '',
  sign2ImageUrl: '/sign.jpg',

  fontFamily: "'Noto Sans Devanagari', sans-serif",
  bodyFontSize: 15.5,
  lineHeight: 1.72,
  textColor: '#0f172a',
  primaryColor: '#193568',
  accentColor: '#851216',
  goldColor: '#b8860b',
  contentTopOffset: 0,
  headerMaxHeight: 175,

  titleText: '॥ नियुक्तीपत्र ॥',
  useDynamicSubject: true,
  customSubjectText: 'विषय: महासंघाच्या जिल्हा कार्यकारिणीवर नियुक्तीबाबत...',
  greetingText: 'सस्नेह नमस्कार,',
  para1Text:
    'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ हा राज्यातील शिक्षण क्षेत्राच्या रुपांतरणासाठी झटणाऱ्या केंद्रप्रमुख व विस्तार अधिकारी संघटनांच्या हक्कासाठी, व्यावसायिक स्वाभिमानासाठी आणि गुणवत्तापूर्ण शिक्षणासाठी कटिबद्ध असलेली अग्रगण्य संघटना आहे. महासंघाच्या सर्व सदस्यांच्या उत्स्फूर्त प्रतिसादानुसार आणि जिल्हा सभेत निवड प्रक्रियेत लोकशाहीच्या मूल्यांचा आदर करत सर्वानुमते हा निर्णय घेण्यात आला आहे.',
  para2Text:
    'आपला प्रदीर्घ आणि निष्कलंक सेवाप्रवास, शाळा-शिक्षणाविषयी असलेली तळमळ, उत्कृष्ट प्रशासकीय समन्वय आणि संघटनकौशल्यावरील आपली अढळ निष्ठा आम्ही अत्यंत जवळून अनुभवली आहे. सहकाऱ्यांच्या अडीअडचणीत धावून जाण्याची आपली वृत्ती आणि नेतृत्वगुणांची सार्थ दखल घेत, सर्व सदस्यांच्या बहुमताने व राज्य कार्यकारिणीच्या निर्णयानुसार आपणास—',
  calloutPrefixText: 'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाच्या',
  calloutSuffixText:
    'या अत्यंत सन्मानाच्या व जबाबदारीच्या पदावर गौरवपूर्ण नियुक्ती करण्यात येत आहे.',
  para3Text:
    'हे पद केवळ सन्मानाचे प्रतीक नसून महासंघाच्या पवित्र विचारांचे धोरण आहे. केंद्रप्रमुख व विस्तार अधिकारी संवर्गाचे न्याय्य प्रश्न सोडवणे, आत्मसन्मान जपणे आणि सर्व सहकाऱ्यांच्या पाठीशी खंबीरपणे उभे राहणे हीच आपली मुख्य जबाबदारी आहे. सर्व सदस्यांनी आपल्यावर दाखवलेला हा विश्वास आणि आपल्या दूरदर्शी नेतृत्वाखाली संघटनेची पताका निश्चितच अभिमानाने गगनभरारी घेईल, हा ठाम विश्वास आहे. या मानाच्या नियुक्तीबद्दल आपले मनःपूर्वक अभिनंदन व भावी वाटचालीस हार्दिक शुभेच्छा!',

  sign1Name: '( श्री. विजय सावंत )',
  sign1Role: 'राज्य सरचिटणीस\nमहाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ',
  sign2Name: '( श्री. राजेंद्र शिवाजी खैरनार )',
  sign2Role: 'संस्थापक राज्याध्यक्ष\nमहाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ',
};

export const SAMPLE_APPOINTMENT_OFFICIAL: OfficialMember = {
  id: 'sample-official-01',
  salutation: 'श्री.',
  firstName: 'संतोष',
  middleName: 'रमेश',
  lastName: 'पाटील',
  district: 'बीड',
  taluka: 'बीड',
  currentCadre: 'केंद्रप्रमुख',
  workingPlace: 'केंद्र बीड',
  appointedPost: 'जिल्हाध्यक्ष',
  mobile: '9822000000',
  updatedAt: new Date().toISOString(),
};

export function isSafeImageSource(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(trimmed)) return true;
  return false;
}

function isSafeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeText(value: unknown, fallback: string, maxLen = 2500): string {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLen);
}

export function sanitizeAppointmentLetterTemplate(raw: unknown): AppointmentLetterTemplateConfig {
  const base = { ...DEFAULT_APPOINTMENT_LETTER_TEMPLATE };
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Record<string, unknown>;

  const bool = (key: keyof AppointmentLetterTemplateConfig, fallback: boolean) =>
    typeof src[key] === 'boolean' ? (src[key] as boolean) : fallback;

  const allowedFonts = new Set(LETTER_FONT_OPTIONS.map((f) => f.value));
  const rawFont = typeof src.fontFamily === 'string' ? src.fontFamily.trim() : base.fontFamily;
  const fontFamily = allowedFonts.has(rawFont) ? rawFont : base.fontFamily;

  const safeImg = (key: string, fallback: string) => {
    const val = typeof src[key] === 'string' ? (src[key] as string).trim() : fallback;
    if (!val) return '';
    return isSafeImageSource(val) && val.length <= 2_500_000 ? val : fallback;
  };

  return {
    showHeaderBanner: bool('showHeaderBanner', base.showHeaderBanner),
    showOutward: bool('showOutward', base.showOutward),
    showTitle: bool('showTitle', base.showTitle),
    showRecipient: bool('showRecipient', base.showRecipient),
    showSubject: bool('showSubject', base.showSubject),
    showBody: bool('showBody', base.showBody),
    showCallout: bool('showCallout', base.showCallout),
    showPara3: bool('showPara3', base.showPara3),
    showSign1: bool('showSign1', base.showSign1),
    showSign2: bool('showSign2', base.showSign2),

    headerImageUrl: safeImg('headerImageUrl', base.headerImageUrl) || base.headerImageUrl,
    bgImageUrl: safeImg('bgImageUrl', base.bgImageUrl),
    customImageUrl: safeImg('customImageUrl', base.customImageUrl),
    sign1ImageUrl: safeImg('sign1ImageUrl', base.sign1ImageUrl),
    sign2ImageUrl: safeImg('sign2ImageUrl', base.sign2ImageUrl),

    fontFamily,
    bodyFontSize: clampNumber(src.bodyFontSize, 12, 20, base.bodyFontSize),
    lineHeight: clampNumber(src.lineHeight, 1.35, 2.05, base.lineHeight),
    textColor: isSafeHexColor(src.textColor, base.textColor),
    primaryColor: isSafeHexColor(src.primaryColor, base.primaryColor),
    accentColor: isSafeHexColor(src.accentColor, base.accentColor),
    goldColor: isSafeHexColor(src.goldColor, base.goldColor),
    contentTopOffset: clampNumber(src.contentTopOffset, -30, 50, base.contentTopOffset),
    headerMaxHeight: clampNumber(src.headerMaxHeight, 100, 230, base.headerMaxHeight),

    titleText: (() => {
      const cleanedTitle = sanitizeText(src.titleText, base.titleText, 120).trim();
      if (
        !cleanedTitle ||
        cleanedTitle === '॥ अधिकृत नियुक्ती पत्र ॥' ||
        cleanedTitle === 'अधिकृत नियुक्ती पत्र' ||
        cleanedTitle === '॥ अधिकृत नियुक्तीपत्र ॥' ||
        cleanedTitle === 'अधिकृत नियुक्तीपत्र'
      ) {
        return base.titleText;
      }
      return cleanedTitle;
    })(),
    useDynamicSubject: bool('useDynamicSubject', base.useDynamicSubject),
    customSubjectText: sanitizeText(src.customSubjectText, base.customSubjectText, 300),
    greetingText: sanitizeText(src.greetingText, base.greetingText, 120),
    para1Text: sanitizeText(src.para1Text, base.para1Text, 2500),
    para2Text: sanitizeText(src.para2Text, base.para2Text, 2500),
    calloutPrefixText: sanitizeText(src.calloutPrefixText, base.calloutPrefixText, 300),
    calloutSuffixText: sanitizeText(src.calloutSuffixText, base.calloutSuffixText, 300),
    para3Text: sanitizeText(src.para3Text, base.para3Text, 2500),

    sign1Name: sanitizeText(src.sign1Name, base.sign1Name, 140),
    sign1Role: sanitizeText(src.sign1Role, base.sign1Role, 250),
    sign2Name: sanitizeText(src.sign2Name, base.sign2Name, 140),
    sign2Role: sanitizeText(src.sign2Role, base.sign2Role, 250),
  };
}

export function formatOfficialFullName(member: OfficialMember): string {
  return [member.salutation, member.firstName, member.middleName, member.lastName]
    .map((p) => String(p || '').trim())
    .filter(Boolean)
    .join(' ');
}

export function buildUnifiedAppointmentLetterHtml(params: {
  member: OfficialMember;
  serialPadded: string;
  todayStr?: string;
  template?: Partial<AppointmentLetterTemplateConfig>;
  resolvedHeaderUrl?: string;
  resolvedSign1Url?: string;
  resolvedSign2Url?: string;
  resolvedBgUrl?: string;
  resolvedCustomImgUrl?: string;
}): string {
  const cfg = sanitizeAppointmentLetterTemplate(params.template);
  const { member, serialPadded } = params;
  const todayStr = params.todayStr || formatDateWithEnglishDigits(new Date());

  const headerUrl = params.resolvedHeaderUrl ?? cfg.headerImageUrl;
  const sign1Url = params.resolvedSign1Url ?? cfg.sign1ImageUrl;
  const sign2Url = params.resolvedSign2Url ?? cfg.sign2ImageUrl;
  const bgUrl = params.resolvedBgUrl ?? cfg.bgImageUrl;
  const customImgUrl = params.resolvedCustomImgUrl ?? cfg.customImageUrl;

  const fullName = formatOfficialFullName(member);
  const cadre = normalizeOfficialCadre(member.currentCadre, 'केंद्रप्रमुख');
  const wpDetails = String(member.workingPlace || '').trim();
  const displayPost = formatAppointedPostWithTaluka(member.appointedPost, member.taluka);
  const committeeInfo = getAppointmentCommitteeInfo(member.appointedPost, member.taluka);
  const subjectText = cfg.useDynamicSubject ? committeeInfo.subjectText : cfg.customSubjectText;

  const bodyPx = cfg.bodyFontSize;
  const recipientTitlePx = Math.round(bodyPx * 1.48);
  const postBannerPx = Math.round(bodyPx * 1.62);
  const titleBadgePx = Math.round(bodyPx * 1.18);
  const subTextPx = Math.max(12, Math.round(bodyPx * 0.88));

  const formatMultilineRole = (text: string) =>
    escapePdfHtml(text).replace(/\r?\n/g, '<br />');

  const bgStyle = bgUrl
    ? `background-image: url('${escapePdfHtml(bgUrl)}'); background-size: cover; background-position: center;`
    : `background: #ffffff;`;

  const bothSigs = cfg.showSign1 && cfg.showSign2;
  const sigGridStyle = bothSigs
    ? 'display: grid; grid-template-columns: 1fr 1fr; gap: 28px; align-items: end; text-align: center;'
    : 'display: flex; justify-content: flex-end; align-items: flex-end; text-align: center;';

  return `
    <div style="width: ${A4_PX_WIDTH}px; height: ${A4_PX_HEIGHT}px; padding: 24px 36px 26px 36px; ${bgStyle} color: ${cfg.textColor}; box-sizing: border-box; font-family: ${cfg.fontFamily}; font-variant-numeric: tabular-nums; position: relative; overflow: hidden;">
      <div style="height: 100%; width: 100%; border: 1.5px solid ${cfg.goldColor}; background: ${bgUrl ? 'rgba(255,255,255,0.92)' : '#ffffff'}; padding: 18px 26px 20px 26px; box-sizing: border-box; display: flex; flex-direction: column; justify-content: space-between;">
        <div style="padding-top: ${cfg.contentTopOffset}px;">
          ${
            cfg.showHeaderBanner && headerUrl
              ? `<div style="border-bottom: 2px solid ${cfg.goldColor}; padding-bottom: 8px; margin-bottom: 11px; text-align: center;">
                   <img src="${escapePdfHtml(headerUrl)}" alt="महासंघ लेटरपॅड" style="width: 100%; height: auto; max-height: ${cfg.headerMaxHeight}px; object-fit: contain; display: block; margin: 0 auto;" />
                 </div>`
              : ''
          }

          ${
            cfg.showOutward
              ? `<div style="display: flex; justify-content: space-between; align-items: center; font-size: ${subTextPx}px; font-weight: 700; color: #1e293b; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-bottom: 12px;">
                   <div>नियुक्ती पत्र क्र.: <span style="color: ${cfg.accentColor}; font-size: ${subTextPx + 1}px;">MS/2026/${escapePdfHtml(serialPadded)}</span></div>
                   <div>दिनांक: <span style="color: #0f172a;">${escapePdfHtml(todayStr)}</span></div>
                 </div>`
              : ''
          }

          ${
            cfg.showTitle
              ? `<div style="text-align: center; margin: 10px 0 12px 0;">
                   <div style="display: inline-block; background: ${cfg.accentColor}; color: #ffffff; font-size: ${titleBadgePx}px; font-weight: 700; padding: 2px 38px 13px 38px; border-radius: 4px; border: 1.5px solid ${cfg.goldColor}; line-height: 1.15; text-align: center; vertical-align: middle;">
                     ${escapePdfHtml(cfg.titleText)}
                   </div>
                 </div>`
              : ''
          }

          ${
            cfg.showRecipient
              ? `<div style="background: #f8fafc; border-left: 4px solid ${cfg.primaryColor}; padding: 10px 14px; margin-bottom: 12px;">
                   <div style="font-size: ${subTextPx}px; font-weight: 700; color: #475569; line-height: 1.4;">प्रति,</div>
                   <div style="font-size: ${recipientTitlePx}px; font-weight: 800; color: ${cfg.primaryColor}; margin-top: 2px; line-height: 1.35;">मा. ${escapePdfHtml(fullName)}</div>
                   <div style="font-size: ${subTextPx}px; color: #334155; margin-top: 2px; line-height: 1.4;">(${escapePdfHtml(cadre)}${wpDetails ? `, ${escapePdfHtml(wpDetails)}` : ''}, जिल्हा - ${escapePdfHtml(member.district)})</div>
                 </div>`
              : ''
          }

          ${
            cfg.showSubject
              ? `<div style="font-size: ${bodyPx}px; font-weight: 700; color: #0f172a; margin-bottom: 10px; line-height: 1.45;">
                   ${escapePdfHtml(subjectText)}
                 </div>`
              : ''
          }

          ${
            cfg.showBody
              ? `<div style="font-size: ${bodyPx}px; line-height: ${cfg.lineHeight}; text-align: justify; color: ${cfg.textColor};">
                   <p style="font-weight: 700; margin: 0 0 6px 0;">${escapePdfHtml(cfg.greetingText)}</p>
                   <p style="margin: 0 0 9px 0; text-indent: 24px;">${escapePdfHtml(cfg.para1Text)}</p>
                   <p style="margin: 0 0 8px 0; text-indent: 24px;">${escapePdfHtml(cfg.para2Text)}</p>
                 </div>`
              : ''
          }

          ${
            cfg.showCallout
              ? `<div style="margin: 14px 0; padding: 13px 16px; border-radius: 6px; border: 1.5px solid ${cfg.goldColor}; background: #fffdf7; text-align: center;">
                   <div style="font-size: ${bodyPx}px; color: #334155; font-weight: 600; line-height: 1.45;">
                     ${escapePdfHtml(cfg.calloutPrefixText)} <strong style="color: #0f172a;">${escapePdfHtml(committeeInfo.subjectCommitteeText)} आपली निवड</strong>
                   </div>
                   <div style="margin: 7px 0; font-size: ${postBannerPx}px; font-weight: 800; color: ${cfg.accentColor}; line-height: 1.35;">
                     « ${escapePdfHtml(displayPost)} »
                   </div>
                   <div style="font-size: ${subTextPx + 0.5}px; font-weight: 700; color: ${cfg.accentColor}; line-height: 1.4;">
                     ${escapePdfHtml(cfg.calloutSuffixText)}
                   </div>
                 </div>`
              : ''
          }

          ${
            cfg.showPara3
              ? `<div style="font-size: ${bodyPx}px; line-height: ${cfg.lineHeight}; text-align: justify; color: ${cfg.textColor}; margin-bottom: 8px;">
                   <p style="margin: 0; text-indent: 24px;">${escapePdfHtml(cfg.para3Text)}</p>
                 </div>`
              : ''
          }

          ${
            customImgUrl
              ? `<div style="margin: 6px 0; text-align: center;">
                   <img src="${escapePdfHtml(customImgUrl)}" alt="विशेष चिन्ह" style="max-height: 68px; max-width: 180px; object-fit: contain; display: inline-block;" />
                 </div>`
              : ''
          }
        </div>

        ${
          cfg.showSign1 || cfg.showSign2
            ? `<div style="padding-top: 10px; border-top: 1px solid #e2e8f0; margin-top: 8px; ${sigGridStyle}">
                 ${
                   cfg.showSign1
                     ? `<div style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center;">
                          <div style="height: 50px; display: flex; align-items: center; justify-content: center;">
                            ${
                              sign1Url
                                ? `<img src="${escapePdfHtml(sign1Url)}" alt="स्वाक्षरी १" style="max-height: 48px; max-width: 170px; object-fit: contain; display: block;" />`
                                : ''
                            }
                          </div>
                          <div style="font-size: ${subTextPx + 1.5}px; font-weight: 700; color: #0f172a; line-height: 1.35;">${escapePdfHtml(cfg.sign1Name)}</div>
                          <div style="font-size: ${Math.max(11, subTextPx - 1)}px; color: #475569; font-weight: 500; line-height: 1.35;">${formatMultilineRole(cfg.sign1Role)}</div>
                        </div>`
                     : ''
                 }
                 ${
                   cfg.showSign2
                     ? `<div style="display: flex; flex-direction: column; justify-content: flex-end; align-items: center; min-width: 220px;">
                          <div style="height: 50px; display: flex; align-items: center; justify-content: center;">
                            ${
                              sign2Url
                                ? `<img src="${escapePdfHtml(sign2Url)}" alt="राज्याध्यक्ष स्वाक्षरी" style="max-height: 48px; max-width: 175px; object-fit: contain; display: block;" />`
                                : ''
                            }
                          </div>
                          <div style="font-size: ${subTextPx + 1.5}px; font-weight: 700; color: ${cfg.accentColor}; line-height: 1.35;">${escapePdfHtml(cfg.sign2Name)}</div>
                          <div style="font-size: ${Math.max(11, subTextPx - 1)}px; color: #475569; font-weight: 500; line-height: 1.35;">${formatMultilineRole(cfg.sign2Role)}</div>
                        </div>`
                     : ''
                 }
               </div>`
            : ''
        }
      </div>
    </div>
  `;
}

async function resolveAssetToDataUrl(url: string): Promise<string> {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const response = await fetch(trimmed, { credentials: 'same-origin' });
    if (!response.ok) return trimmed;
    const blob = await response.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : trimmed);
      reader.onerror = () => resolve(trimmed);
      reader.readAsDataURL(blob);
    });
  } catch {
    return trimmed;
  }
}

export interface GeneratedAppointmentPdfResult {
  blob: Blob;
  base64: string;
  sizeKb: number;
  fileName: string;
}

/**
 * Generates an exact WYSIWYG A4 PDF (~350KB–950KB) from the unified appointment letter template.
 * Used identically by Sample PDF download, Email Dispatch PDF attachment, and Portal View download.
 */
export async function renderUnifiedAppointmentLetterPdf(params: {
  member: OfficialMember;
  serialNo: number;
  template: AppointmentLetterTemplateConfig;
  todayStr?: string;
  maxSizeKb?: number;
}): Promise<GeneratedAppointmentPdfResult> {
  const { member, serialNo, template, todayStr, maxSizeKb = 390 } = params;
  const serialPadded = String(Math.max(1, serialNo || 1)).padStart(2, '0');
  const cfg = sanitizeAppointmentLetterTemplate(template);

  const [resolvedHeaderUrl, resolvedSign1Url, resolvedSign2Url, resolvedBgUrl, resolvedCustomImgUrl] =
    await Promise.all([
      cfg.showHeaderBanner && cfg.headerImageUrl ? resolveAssetToDataUrl(cfg.headerImageUrl) : Promise.resolve(''),
      cfg.showSign1 && cfg.sign1ImageUrl ? resolveAssetToDataUrl(cfg.sign1ImageUrl) : Promise.resolve(''),
      cfg.showSign2 && cfg.sign2ImageUrl ? resolveAssetToDataUrl(cfg.sign2ImageUrl) : Promise.resolve(''),
      cfg.bgImageUrl ? resolveAssetToDataUrl(cfg.bgImageUrl) : Promise.resolve(''),
      cfg.customImageUrl ? resolveAssetToDataUrl(cfg.customImageUrl) : Promise.resolve(''),
    ]);

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-10000px';
  wrapper.style.top = '0';
  wrapper.style.width = `${A4_PX_WIDTH}px`;
  wrapper.style.height = `${A4_PX_HEIGHT}px`;
  wrapper.style.background = '#ffffff';
  wrapper.style.overflow = 'hidden';
  wrapper.style.zIndex = '-1';

  wrapper.innerHTML = buildUnifiedAppointmentLetterHtml({
    member,
    serialPadded,
    todayStr,
    template: cfg,
    resolvedHeaderUrl,
    resolvedSign1Url,
    resolvedSign2Url,
    resolvedBgUrl,
    resolvedCustomImgUrl,
  });
  document.body.appendChild(wrapper);

  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1500))]);
    }
    const imgs = Array.from(wrapper.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete && img.naturalWidth > 0) {
              resolve();
              return;
            }
            const t = setTimeout(resolve, 2500);
            img.onload = () => {
              clearTimeout(t);
              resolve();
            };
            img.onerror = () => {
              clearTimeout(t);
              resolve();
            };
          })
      )
    );

    let jsPDF: any;
    let html2canvas: any;
    try {
      const [jspdfMod, html2canvasMod] = await Promise.all([
        import('jspdf'),
        import('html2canvas'),
      ]);
      jsPDF = jspdfMod.jsPDF;
      html2canvas = html2canvasMod.default;
    } catch (importErr: any) {
      const errMsg = String(importErr?.message || importErr || '');
      if (
        /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .* failed/i.test(
          errMsg
        )
      ) {
        try {
          const key = 'mahasangh_chunk_reload_ts';
          const lastTs = Number(sessionStorage.getItem(key) || '0');
          if (Date.now() - lastTs >= 15000) {
            sessionStorage.setItem(key, String(Date.now()));
            window.location.reload();
          }
        } catch {}
        throw new Error('वेबसाइट नवीन आवृत्तीसह अपडेट झाली आहे. कृपया पेज एकदा रिफ्रेश करून पुन्हा प्रयत्न करा.');
      }
      throw importErr;
    }

    const canvas = await html2canvas(wrapper.firstElementChild as HTMLElement, {
      scale: 1.65,
      useCORS: true,
      allowTaint: false,
      backgroundColor: '#ffffff',
      scrollX: 0,
      scrollY: 0,
      x: 0,
      y: 0,
      width: A4_PX_WIDTH,
      height: A4_PX_HEIGHT,
      windowWidth: A4_PX_WIDTH,
      windowHeight: A4_PX_HEIGHT,
      logging: false,
    });

    const buildPdfArrayBuffer = (srcCanvas: HTMLCanvasElement, jpegQuality: number): ArrayBuffer => {
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true,
      });
      const imgData = srcCanvas.toDataURL('image/jpeg', jpegQuality);
      pdf.addImage(imgData, 'JPEG', 0, 0, A4_MM_WIDTH, A4_MM_HEIGHT, undefined, 'FAST');
      return pdf.output('arraybuffer');
    };

    // Adaptive quality tuning to guarantee crisp color print within 200-400 KB
    const maxTargetBytes = Math.max(200, maxSizeKb) * 1024;
    const qualitySteps = [0.82, 0.74, 0.66, 0.58, 0.50, 0.44];
    let arrayBuf = buildPdfArrayBuffer(canvas, qualitySteps[0]);
    for (let qIdx = 1; qIdx < qualitySteps.length && arrayBuf.byteLength > maxTargetBytes; qIdx++) {
      arrayBuf = buildPdfArrayBuffer(canvas, qualitySteps[qIdx]);
    }

    // If background photo is unusually heavy and still > maxTargetBytes, downscale slightly once at crisp quality
    if (arrayBuf.byteLength > maxTargetBytes) {
      const scaledCanvas = document.createElement('canvas');
      scaledCanvas.width = Math.round(canvas.width * 0.84);
      scaledCanvas.height = Math.round(canvas.height * 0.84);
      const ctx = scaledCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, scaledCanvas.width, scaledCanvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(canvas, 0, 0, scaledCanvas.width, scaledCanvas.height);
        for (const q of [0.72, 0.62, 0.52]) {
          arrayBuf = buildPdfArrayBuffer(scaledCanvas, q);
          if (arrayBuf.byteLength <= maxTargetBytes) break;
        }
      }
    }

    const blob = new Blob([arrayBuf], { type: 'application/pdf' });
    const bytes = new Uint8Array(arrayBuf);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    const base64 = btoa(binary);
    const sizeKb = Math.round(blob.size / 1024);

    const safeName = `${member.firstName || 'Official'}_${member.lastName || ''}`
      .trim()
      .replace(/[^\w\u0900-\u097F-]+/g, '_');
    const fileName = `Appointment_Letter_MS_2026_${serialPadded}_${safeName || 'Member'}.pdf`;

    return { blob, base64, sizeKb, fileName };
  } finally {
    document.body.removeChild(wrapper);
  }
}

export function triggerPdfBlobDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
