import React from 'react';
import {
  OfficialMember,
  formatAppointedPostWithTaluka,
  getAppointmentCommitteeInfo,
} from '../data/rkMaharashtraData';
import { normalizeOfficialCadre } from '../data/mahasanghData';
import { formatDateWithEnglishDigits } from '../utils/formatters';
import { A4_PX_HEIGHT, A4_PX_WIDTH } from '../utils/pdfReportLayout';
import {
  AppointmentLetterTemplateConfig,
  formatOfficialFullName,
  sanitizeAppointmentLetterTemplate,
} from '../utils/appointmentLetterTemplate';

interface AppointmentLetterA4SheetProps {
  member: OfficialMember;
  serialNo: number;
  template: AppointmentLetterTemplateConfig;
  todayStr?: string;
  scale?: number;
}

/**
 * Pure React A4 Appointment Letter Sheet (794 x 1123px) matching the unified PDF renderer pixel-for-pixel.
 * Uses safe React JSX text rendering with zero raw HTML injection.
 */
export const AppointmentLetterA4Sheet: React.FC<AppointmentLetterA4SheetProps> = ({
  member,
  serialNo,
  template,
  todayStr,
  scale = 1,
}) => {
  const cfg = sanitizeAppointmentLetterTemplate(template);
  const serialPadded = String(Math.max(1, serialNo || 1)).padStart(2, '0');
  const displayDate = todayStr || formatDateWithEnglishDigits(new Date());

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

  const bothSigs = cfg.showSign1 && cfg.showSign2;
  const safeScale = Math.max(0.3, Math.min(1.25, scale));

  return (
    <div
      style={{
        width: `${Math.round(A4_PX_WIDTH * safeScale)}px`,
        height: `${Math.round(A4_PX_HEIGHT * safeScale)}px`,
        position: 'relative',
        overflow: 'hidden',
      }}
      className="mx-auto shadow-lg border border-slate-300 bg-white shrink-0"
    >
      <div
        style={{
          width: `${A4_PX_WIDTH}px`,
          height: `${A4_PX_HEIGHT}px`,
          transform: `scale(${safeScale})`,
          transformOrigin: 'top left',
          padding: '24px 36px 26px 36px',
          backgroundColor: '#ffffff',
          backgroundImage: cfg.bgImageUrl ? `url(${cfg.bgImageUrl})` : undefined,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          color: cfg.textColor,
          fontFamily: cfg.fontFamily,
          fontVariantNumeric: 'tabular-nums',
          boxSizing: 'border-box',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            height: '100%',
            width: '100%',
            border: `1.5px solid ${cfg.goldColor}`,
            backgroundColor: cfg.bgImageUrl ? 'rgba(255,255,255,0.92)' : '#ffffff',
            padding: '18px 26px 20px 26px',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ paddingTop: `${cfg.contentTopOffset}px` }}>
            {cfg.showHeaderBanner && cfg.headerImageUrl && (
              <div
                style={{
                  borderBottom: `2px solid ${cfg.goldColor}`,
                  paddingBottom: '8px',
                  marginBottom: '11px',
                  textAlign: 'center',
                }}
              >
                <img
                  src={cfg.headerImageUrl}
                  alt="महासंघ लेटरपॅड"
                  style={{
                    width: '100%',
                    height: 'auto',
                    maxHeight: `${cfg.headerMaxHeight}px`,
                    objectFit: 'contain',
                    display: 'block',
                    margin: '0 auto',
                  }}
                />
              </div>
            )}

            {cfg.showOutward && (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: `${subTextPx}px`,
                  fontWeight: 700,
                  color: '#1e293b',
                  borderBottom: '1px solid #cbd5e1',
                  paddingBottom: '6px',
                  marginBottom: '12px',
                }}
              >
                <div>
                  नियुक्ती पत्र क्र.:{' '}
                  <span style={{ color: cfg.accentColor, fontSize: `${subTextPx + 1}px` }}>
                    MS/2026/{serialPadded}
                  </span>
                </div>
                <div>
                  दिनांक: <span style={{ color: '#0f172a' }}>{displayDate}</span>
                </div>
              </div>
            )}

            {cfg.showTitle && (
              <div style={{ textAlign: 'center', margin: '10px 0 12px 0' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: cfg.accentColor,
                    color: '#ffffff',
                    fontSize: `${titleBadgePx}px`,
                    fontWeight: 700,
                    padding: '7px 38px',
                    borderRadius: '4px',
                    border: `1.5px solid ${cfg.goldColor}`,
                    lineHeight: 1.2,
                  }}
                >
                  {cfg.titleText}
                </span>
              </div>
            )}

            {cfg.showRecipient && (
              <div
                style={{
                  backgroundColor: '#f8fafc',
                  borderLeft: `4px solid ${cfg.primaryColor}`,
                  padding: '10px 14px',
                  marginBottom: '12px',
                }}
              >
                <div
                  style={{
                    fontSize: `${subTextPx}px`,
                    fontWeight: 700,
                    color: '#475569',
                    lineHeight: 1.4,
                  }}
                >
                  प्रति,
                </div>
                <div
                  style={{
                    fontSize: `${recipientTitlePx}px`,
                    fontWeight: 800,
                    color: cfg.primaryColor,
                    marginTop: '2px',
                    lineHeight: 1.35,
                  }}
                >
                  मा. {fullName}
                </div>
                <div
                  style={{
                    fontSize: `${subTextPx}px`,
                    color: '#334155',
                    marginTop: '2px',
                    lineHeight: 1.4,
                  }}
                >
                  ({cadre}
                  {wpDetails ? `, ${wpDetails}` : ''}, जिल्हा - {member.district})
                </div>
              </div>
            )}

            {cfg.showSubject && (
              <div
                style={{
                  fontSize: `${bodyPx}px`,
                  fontWeight: 700,
                  color: '#0f172a',
                  marginBottom: '10px',
                  lineHeight: 1.45,
                }}
              >
                {subjectText}
              </div>
            )}

            {cfg.showBody && (
              <div
                style={{
                  fontSize: `${bodyPx}px`,
                  lineHeight: cfg.lineHeight,
                  textAlign: 'justify',
                  color: cfg.textColor,
                }}
              >
                <p style={{ fontWeight: 700, margin: '0 0 6px 0' }}>{cfg.greetingText}</p>
                <p style={{ margin: '0 0 9px 0', textIndent: '24px' }}>{cfg.para1Text}</p>
                <p style={{ margin: '0 0 8px 0', textIndent: '24px' }}>{cfg.para2Text}</p>
              </div>
            )}

            {cfg.showCallout && (
              <div
                style={{
                  margin: '14px 0',
                  padding: '13px 16px',
                  borderRadius: '6px',
                  border: `1.5px solid ${cfg.goldColor}`,
                  backgroundColor: '#fffdf7',
                  textAlign: 'center',
                }}
              >
                <div
                  style={{
                    fontSize: `${bodyPx}px`,
                    color: '#334155',
                    fontWeight: 600,
                    lineHeight: 1.45,
                  }}
                >
                  {cfg.calloutPrefixText}{' '}
                  <strong style={{ color: '#0f172a' }}>
                    {committeeInfo.subjectCommitteeText} आपली निवड
                  </strong>
                </div>
                <div
                  style={{
                    margin: '7px 0',
                    fontSize: `${postBannerPx}px`,
                    fontWeight: 800,
                    color: cfg.accentColor,
                    lineHeight: 1.35,
                  }}
                >
                  « {displayPost} »
                </div>
                <div
                  style={{
                    fontSize: `${subTextPx + 0.5}px`,
                    fontWeight: 700,
                    color: cfg.accentColor,
                    lineHeight: 1.4,
                  }}
                >
                  {cfg.calloutSuffixText}
                </div>
              </div>
            )}

            {cfg.showPara3 && (
              <div
                style={{
                  fontSize: `${bodyPx}px`,
                  lineHeight: cfg.lineHeight,
                  textAlign: 'justify',
                  color: cfg.textColor,
                  marginBottom: '8px',
                }}
              >
                <p style={{ margin: 0, textIndent: '24px' }}>{cfg.para3Text}</p>
              </div>
            )}

            {cfg.customImageUrl && (
              <div style={{ margin: '6px 0', textAlign: 'center' }}>
                <img
                  src={cfg.customImageUrl}
                  alt="विशेष चिन्ह"
                  style={{
                    maxHeight: '68px',
                    maxWidth: '180px',
                    objectFit: 'contain',
                    display: 'inline-block',
                  }}
                />
              </div>
            )}
          </div>

          {(cfg.showSign1 || cfg.showSign2) && (
            <div
              style={{
                paddingTop: '10px',
                borderTop: '1px solid #e2e8f0',
                marginTop: '8px',
                ...(bothSigs
                  ? {
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: '28px',
                      alignItems: 'end',
                      textAlign: 'center',
                    }
                  : {
                      display: 'flex',
                      justifyContent: 'flex-end',
                      alignItems: 'flex-end',
                      textAlign: 'center',
                    }),
              }}
            >
              {cfg.showSign1 && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                  }}
                >
                  <div
                    style={{
                      height: '50px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {cfg.sign1ImageUrl && (
                      <img
                        src={cfg.sign1ImageUrl}
                        alt="स्वाक्षरी १"
                        style={{
                          maxHeight: '48px',
                          maxWidth: '170px',
                          objectFit: 'contain',
                          display: 'block',
                        }}
                      />
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: `${subTextPx + 1.5}px`,
                      fontWeight: 700,
                      color: '#0f172a',
                      lineHeight: 1.35,
                    }}
                  >
                    {cfg.sign1Name}
                  </div>
                  <div
                    style={{
                      fontSize: `${Math.max(11, subTextPx - 1)}px`,
                      color: '#475569',
                      fontWeight: 500,
                      lineHeight: 1.35,
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {cfg.sign1Role}
                  </div>
                </div>
              )}

              {cfg.showSign2 && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    minWidth: '220px',
                  }}
                >
                  <div
                    style={{
                      height: '50px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {cfg.sign2ImageUrl && (
                      <img
                        src={cfg.sign2ImageUrl}
                        alt="राज्याध्यक्ष स्वाक्षरी"
                        style={{
                          maxHeight: '48px',
                          maxWidth: '175px',
                          objectFit: 'contain',
                          display: 'block',
                        }}
                      />
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: `${subTextPx + 1.5}px`,
                      fontWeight: 700,
                      color: cfg.accentColor,
                      lineHeight: 1.35,
                    }}
                  >
                    {cfg.sign2Name}
                  </div>
                  <div
                    style={{
                      fontSize: `${Math.max(11, subTextPx - 1)}px`,
                      color: '#475569',
                      fontWeight: 500,
                      lineHeight: 1.35,
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {cfg.sign2Role}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
