import { toEnglishDigits } from './formatters';
import {
  DiaryDayRecord,
  KendraSetupProfile,
  MARATHI_MONTHS,
  resolveEffectiveActualForDay,
} from './kendraDiary';

export interface GenerateKendraDiaryPdfParams {
  setup: KendraSetupProfile;
  year: number;
  monthIndex: number;
  records: DiaryDayRecord[];
  onProgress?: (label: string) => void;
}

// True 300 DPI A4 Portrait Canvas Dimensions (210mm x 297mm)
const A4_MM_WIDTH = 210;
const A4_MM_HEIGHT = 297;
const CANVAS_W = 2480;
const CANVAS_H = 3508;

// DTP Page Margins (~16.5mm left binding margin, ~8mm right, ~8mm top/bottom)
const MARGIN_LEFT = 195;
const MARGIN_RIGHT = 95;
const MARGIN_TOP = 92;
const MARGIN_BOTTOM = 80;
const CONTENT_W = CANVAS_W - MARGIN_LEFT - MARGIN_RIGHT; // 2190 px

const FONT_FAMILY = "'Noto Sans Devanagari', 'Nirmala UI', 'Mangal', sans-serif";

function cleanText(raw: unknown): string {
  return toEnglishDigits(String(raw ?? '')).replace(/\r\n/g, '\n').trim();
}

function splitGraphemes(token: string): string[] {
  try {
    const Seg = (Intl as any)?.Segmenter;
    if (typeof Seg === 'function') {
      const segmenter = new Seg('mr', { granularity: 'grapheme' });
      return Array.from(segmenter.segment(token), (s: any) => String(s.segment));
    }
  } catch {
    // Fallback to Array.from
  }
  return Array.from(token);
}

interface StyledLine {
  prefix?: string;
  text: string;
}

function wrapTextToLines(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number,
  font: string,
  boldPrefix?: string,
  boldFont?: string
): StyledLine[] {
  const cleaned = cleanText(rawText) || '-';
  const paragraphs = cleaned.split('\n');
  const lines: StyledLine[] = [];

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
    const para = paragraphs[pIdx].replace(/\s+/g, ' ').trim();
    if (!para) {
      if (pIdx === 0 && lines.length === 0) lines.push({ text: '-' });
      continue;
    }

    const words = para.split(' ');
    let currentLine = '';
    const isVeryFirstLine = () => lines.length === 0 && pIdx === 0;

    const getAvailableWidth = () => {
      if (boldPrefix && boldFont && isVeryFirstLine()) {
        ctx.font = boldFont;
        const prefixW = ctx.measureText(boldPrefix + ' ').width;
        ctx.font = font;
        return Math.max(120, maxWidth - prefixW);
      }
      return maxWidth;
    };

    ctx.font = font;
    for (const word of words) {
      const avail = getAvailableWidth();
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= avail) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          lines.push({
            ...(boldPrefix && isVeryFirstLine() ? { prefix: boldPrefix } : {}),
            text: currentLine,
          });
          currentLine = '';
        }

        // If a single token itself is wider than the column, split by grapheme cluster
        const nextAvail = getAvailableWidth();
        if (ctx.measureText(word).width > nextAvail) {
          const graphemes = splitGraphemes(word);
          let chunk = '';
          for (const g of graphemes) {
            if (ctx.measureText(chunk + g).width <= getAvailableWidth()) {
              chunk += g;
            } else {
              if (chunk) {
                lines.push({
                  ...(boldPrefix && isVeryFirstLine() ? { prefix: boldPrefix } : {}),
                  text: chunk,
                });
              }
              chunk = g;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }

    if (currentLine) {
      lines.push({
        ...(boldPrefix && isVeryFirstLine() ? { prefix: boldPrefix } : {}),
        text: currentLine,
      });
    }
  }

  return lines.length > 0 ? lines : [{ ...(boldPrefix ? { prefix: boldPrefix } : {}), text: '-' }];
}

interface MeasuredRowLayout {
  rec: DiaryDayRecord;
  isHoliday: boolean;
  holidayText: string;
  isSplit: boolean;
  schoolMorningLines: StyledLine[];
  schoolAfternoonLines: StyledLine[];
  workMorningLines: StyledLine[];
  workAfternoonLines: StyledLine[];
  minHeight: number;
  renderHeight: number;
}

function drawRoundedOrCrispBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string | null,
  stroke: string | null,
  lineWidth = 2
) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.strokeRect(x, y, w, h);
  }
}

function drawStyledLines(
  ctx: CanvasRenderingContext2D,
  lines: StyledLine[],
  x: number,
  startY: number,
  lineHeight: number,
  regularFont: string,
  boldFont: string
) {
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const y = startY + i * lineHeight;
    let drawX = x;
    if (line.prefix) {
      ctx.font = boldFont;
      const pText = `${line.prefix} `;
      ctx.fillText(pText, drawX, y);
      drawX += ctx.measureText(pText).width;
    }
    ctx.font = regularFont;
    ctx.fillText(line.text, drawX, y);
  }
}

function renderDiaryPageCanvas(params: {
  setup: KendraSetupProfile;
  monthName: string;
  year: number;
  sectionLabel: string;
  pageBadge: string;
  pageNumber: number;
  mode: 'planned' | 'actual';
  rows: DiaryDayRecord[];
  showSignature: boolean;
}): HTMLCanvasElement {
  const {
    setup,
    monthName,
    year,
    sectionLabel,
    pageBadge,
    pageNumber,
    mode,
    rows,
    showSignature,
  } = params;

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d')!;

  // Pure white A4 sheet
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#000000';

  let cursorY = MARGIN_TOP;

  // 1. DTP Top Title Bar + Page Badge
  ctx.font = `800 42px ${FONT_FAMILY}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const mainTitle = cleanText(`समूह साधन केंद्र समन्वयक मासिक दैनंदिनी — ${sectionLabel}`);
  ctx.fillText(mainTitle, MARGIN_LEFT, cursorY + 38);

  const cleanBadge = cleanText(pageBadge);
  ctx.font = `700 28px ${FONT_FAMILY}`;
  const badgeTextW = ctx.measureText(cleanBadge).width;
  const badgeBoxW = badgeTextW + 34;
  const badgeBoxH = 48;
  const badgeBoxX = MARGIN_LEFT + CONTENT_W - badgeBoxW;
  const badgeBoxY = cursorY + 2;
  drawRoundedOrCrispBox(ctx, badgeBoxX, badgeBoxY, badgeBoxW, badgeBoxH, '#ffffff', '#000000', 2.5);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#000000';
  ctx.fillText(cleanBadge, badgeBoxX + badgeBoxW / 2, badgeBoxY + 34);

  cursorY += 58;

  // DTP Double Rule (Thick + Thin)
  ctx.fillStyle = '#000000';
  ctx.fillRect(MARGIN_LEFT, cursorY, CONTENT_W, 4);
  ctx.fillRect(MARGIN_LEFT, cursorY + 9, CONTENT_W, 1.5);
  cursorY += 24;

  // 2. DTP Metadata Header Box
  const metaBoxH = 120;
  drawRoundedOrCrispBox(ctx, MARGIN_LEFT, cursorY, CONTENT_W, metaBoxH, '#f8f8f8', '#000000', 2.5);

  const metaPadX = 24;
  const metaCol1X = MARGIN_LEFT + metaPadX;
  const metaCol2X = MARGIN_LEFT + Math.round(CONTENT_W * 0.50);
  const metaRow1Y = cursorY + 46;
  const metaRow2Y = cursorY + 94;

  const drawLabeledMeta = (
    x: number,
    y: number,
    parts: Array<{ label: string; value: string }>,
    maxRightX: number
  ) => {
    let curX = x;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#000000';
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (i > 0) {
        ctx.font = `400 27px ${FONT_FAMILY}`;
        const sep = '   |   ';
        ctx.fillText(sep, curX, y);
        curX += ctx.measureText(sep).width;
      }
      ctx.font = `700 27px ${FONT_FAMILY}`;
      const lbl = `${part.label} `;
      ctx.fillText(lbl, curX, y);
      curX += ctx.measureText(lbl).width;

      ctx.font = `600 27px ${FONT_FAMILY}`;
      let val = cleanText(part.value);
      const maxValW = Math.max(80, maxRightX - curX);
      while (val.length > 3 && ctx.measureText(val).width > maxValW) {
        val = val.slice(0, -2) + '…';
      }
      ctx.fillText(val, curX, y);
      curX += ctx.measureText(val).width;
    }
  };

  drawLabeledMeta(
    metaCol1X,
    metaRow1Y,
    [
      { label: 'माहे:', value: `${monthName} ${year}` },
      { label: 'केंद्र:', value: setup.kendraName || '-' },
    ],
    metaCol2X - 18
  );
  drawLabeledMeta(
    metaCol1X,
    metaRow2Y,
    [{ label: 'पंचायत समिती:', value: `${setup.panchayatSamiti || '-'} (${setup.taluka || '-'})` }],
    metaCol2X - 18
  );

  // Subtle vertical divider inside meta box
  ctx.fillStyle = '#000000';
  ctx.fillRect(metaCol2X - 16, cursorY + 14, 1.5, metaBoxH - 28);

  drawLabeledMeta(
    metaCol2X + 12,
    metaRow1Y,
    [
      {
        label: 'केंद्रप्रमुख:',
        value: `${setup.kendraPramukhName || '-'}${setup.mobile ? ` (${setup.mobile})` : ''}`,
      },
    ],
    MARGIN_LEFT + CONTENT_W - metaPadX
  );
  drawLabeledMeta(
    metaCol2X + 12,
    metaRow2Y,
    [{ label: 'जिल्हा परिषद:', value: `${setup.zillaParishad || '-'} (${setup.district || '-'})` }],
    MARGIN_LEFT + CONTENT_W - metaPadX
  );

  cursorY += metaBoxH + 22;

  // 3. Table Column Geometry
  const col1W = 340; // दिनांक व वार
  const col2W = 1000; // शाळा भेट
  const col3W = CONTENT_W - col1W - col2W; // कामाचे स्वरूप (850px)

  const col1X = MARGIN_LEFT;
  const col2X = col1X + col1W;
  const col3X = col2X + col2W;

  const footerReservedH = 54;
  const signatureReservedH = showSignature ? 190 : 0;
  const theadH = 68;
  const maxTableBottomY = CANVAS_H - MARGIN_BOTTOM - footerReservedH - signatureReservedH;
  const availableBodyH = Math.max(600, maxTableBottomY - (cursorY + theadH));

  // Fonts & metrics for table cells
  const cellFont = `500 28px ${FONT_FAMILY}`;
  const cellBoldFont = `700 28px ${FONT_FAMILY}`;
  const lineH = 38;
  const cellPadX = 22;
  const cellPadY = 18;
  const splitGap = 22;

  // Measure every row cleanly before drawing
  const measuredRows: MeasuredRowLayout[] = rows.map((rec) => {
    const eff =
      mode === 'planned'
        ? {
            isHoliday: rec.isHoliday,
            holidayReason: rec.holidayReason,
            isSplit: rec.isSplit,
            morning: rec.plannedMorning,
            afternoon: rec.plannedAfternoon,
          }
        : resolveEffectiveActualForDay(rec);

    if (eff.isHoliday) {
      const holidayText = cleanText(`सुट्टी: ${eff.holidayReason || 'सार्वजनिक सुट्टी'}`);
      return {
        rec,
        isHoliday: true,
        holidayText,
        isSplit: false,
        schoolMorningLines: [],
        schoolAfternoonLines: [],
        workMorningLines: [],
        workAfternoonLines: [],
        minHeight: 112,
        renderHeight: 112,
      };
    }

    const morningSchool = eff.morning.text || eff.morning.school || '-';
    const morningWork = eff.morning.workText || eff.morning.workType || '-';
    const afternoonSchool = eff.afternoon.text || eff.afternoon.school || '-';
    const afternoonWork = eff.afternoon.workText || eff.afternoon.workType || '-';

    const col2InnerW = col2W - cellPadX * 2;
    const col3InnerW = col3W - cellPadX * 2;

    if (eff.isSplit) {
      const sm = wrapTextToLines(ctx, morningSchool, col2InnerW, cellFont, 'सकाळ:', cellBoldFont);
      const sa = wrapTextToLines(ctx, afternoonSchool, col2InnerW, cellFont, 'दुपार:', cellBoldFont);
      const wm = wrapTextToLines(ctx, morningWork, col3InnerW, cellFont, 'सकाळ:', cellBoldFont);
      const wa = wrapTextToLines(ctx, afternoonWork, col3InnerW, cellFont, 'दुपार:', cellBoldFont);

      const topLines = Math.max(sm.length, wm.length);
      const botLines = Math.max(sa.length, wa.length);
      const contentH = (topLines + botLines) * lineH + splitGap + cellPadY * 2;
      const minH = Math.max(134, contentH);
      return {
        rec,
        isHoliday: false,
        holidayText: '',
        isSplit: true,
        schoolMorningLines: sm,
        schoolAfternoonLines: sa,
        workMorningLines: wm,
        workAfternoonLines: wa,
        minHeight: minH,
        renderHeight: minH,
      };
    }

    const sm = wrapTextToLines(ctx, morningSchool, col2InnerW, cellFont);
    const wm = wrapTextToLines(ctx, morningWork, col3InnerW, cellFont);
    const maxLines = Math.max(sm.length, wm.length, 2);
    const minH = Math.max(118, maxLines * lineH + cellPadY * 2);

    return {
      rec,
      isHoliday: false,
      holidayText: '',
      isSplit: false,
      schoolMorningLines: sm,
      schoolAfternoonLines: [],
      workMorningLines: wm,
      workAfternoonLines: [],
      minHeight: minH,
      renderHeight: minH,
    };
  });

  // Distribute remaining vertical budget proportionally so the DTP table fills the sheet evenly
  const totalMinH = measuredRows.reduce((sum, r) => sum + r.minHeight, 0);
  if (totalMinH <= availableBodyH) {
    const extraPerRow = (availableBodyH - totalMinH) / Math.max(1, measuredRows.length);
    // Cap extra growth per row at 44px so 12-row Feb Page 2 doesn't look overly stretched
    const clampedExtra = Math.min(44, extraPerRow);
    for (const r of measuredRows) {
      r.renderHeight = Math.round(r.minHeight + clampedExtra);
    }
  } else {
    // Tight fallback if many rows wrapped to 4+ lines
    const scale = availableBodyH / totalMinH;
    for (const r of measuredRows) {
      r.renderHeight = Math.max(92, Math.floor(r.minHeight * scale));
    }
  }

  // Draw Table Header
  drawRoundedOrCrispBox(ctx, col1X, cursorY, CONTENT_W, theadH, '#e5e7eb', '#000000', 2.5);
  ctx.fillStyle = '#000000';
  ctx.fillRect(col2X, cursorY, 2, theadH);
  ctx.fillRect(col3X, cursorY, 2, theadH);

  ctx.font = `800 30px ${FONT_FAMILY}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const theadMidY = cursorY + theadH / 2 + 3;
  ctx.fillText('दिनांक व वार', col1X + col1W / 2, theadMidY);
  ctx.fillText(
    mode === 'planned' ? 'नियोजित शाळा भेट' : 'प्रत्यक्ष शाळा भेट',
    col2X + col2W / 2,
    theadMidY
  );
  ctx.fillText(
    mode === 'planned' ? 'नियोजित कामाचे स्वरूप' : 'प्रत्यक्ष कामाचे स्वरूप',
    col3X + col3W / 2,
    theadMidY
  );

  cursorY += theadH;

  // Draw Table Rows
  for (let i = 0; i < measuredRows.length; i++) {
    const row = measuredRows[i];
    const rowY = cursorY;
    const rowH = row.renderHeight;

    // Row background (subtle shade for holidays, pure white for working days)
    const rowBg = row.isHoliday ? '#ededed' : '#ffffff';
    ctx.fillStyle = rowBg;
    ctx.fillRect(col1X, rowY, CONTENT_W, rowH);

    // Column 1: Date & Day (centered)
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 28px ${FONT_FAMILY}`;
    const dateStr = cleanText(row.rec.dateLabel);
    const dayStr = `(${cleanText(row.rec.dayName)})`;
    const dateBlockCenterY = rowY + rowH / 2;
    ctx.fillText(dateStr, col1X + col1W / 2, dateBlockCenterY - 6);
    ctx.font = `600 24px ${FONT_FAMILY}`;
    ctx.fillText(dayStr, col1X + col1W / 2, dateBlockCenterY + 28);

    if (row.isHoliday) {
      ctx.font = `700 28px ${FONT_FAMILY}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(row.holidayText, col2X + cellPadX, rowY + rowH / 2 + 2);
    } else if (row.isSplit) {
      const topLines = Math.max(row.schoolMorningLines.length, row.workMorningLines.length);
      const botLines = Math.max(row.schoolAfternoonLines.length, row.workAfternoonLines.length);
      const topBlockH = topLines * lineH;
      const botBlockH = botLines * lineH;
      const totalInnerH = topBlockH + splitGap + botBlockH;
      const topStartY = rowY + Math.max(cellPadY, (rowH - totalInnerH) / 2) + 28;
      const dividerY = Math.round(topStartY - 28 + topBlockH + splitGap / 2);
      const botStartY = dividerY + Math.round(splitGap / 2) + 28;

      drawStyledLines(
        ctx,
        row.schoolMorningLines,
        col2X + cellPadX,
        topStartY,
        lineH,
        cellFont,
        cellBoldFont
      );
      drawStyledLines(
        ctx,
        row.workMorningLines,
        col3X + cellPadX,
        topStartY,
        lineH,
        cellFont,
        cellBoldFont
      );

      // Subtle dashed divider between Morning and Afternoon sessions
      ctx.save();
      ctx.strokeStyle = '#52525b';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(col2X + 10, dividerY);
      ctx.lineTo(col3X - 10, dividerY);
      ctx.moveTo(col3X + 10, dividerY);
      ctx.lineTo(MARGIN_LEFT + CONTENT_W - 10, dividerY);
      ctx.stroke();
      ctx.restore();

      drawStyledLines(
        ctx,
        row.schoolAfternoonLines,
        col2X + cellPadX,
        botStartY,
        lineH,
        cellFont,
        cellBoldFont
      );
      drawStyledLines(
        ctx,
        row.workAfternoonLines,
        col3X + cellPadX,
        botStartY,
        lineH,
        cellFont,
        cellBoldFont
      );
    } else {
      const sBlockH = row.schoolMorningLines.length * lineH;
      const wBlockH = row.workMorningLines.length * lineH;
      const sStartY = rowY + (rowH - sBlockH) / 2 + 27;
      const wStartY = rowY + (rowH - wBlockH) / 2 + 27;

      drawStyledLines(
        ctx,
        row.schoolMorningLines,
        col2X + cellPadX,
        sStartY,
        lineH,
        cellFont,
        cellBoldFont
      );
      drawStyledLines(
        ctx,
        row.workMorningLines,
        col3X + cellPadX,
        wStartY,
        lineH,
        cellFont,
        cellBoldFont
      );
    }

    // Crisp Black Borders for Row
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeRect(col1X, rowY, CONTENT_W, rowH);
    ctx.beginPath();
    ctx.moveTo(col2X, rowY);
    ctx.lineTo(col2X, rowY + rowH);
    if (!row.isHoliday) {
      ctx.moveTo(col3X, rowY);
      ctx.lineTo(col3X, rowY + rowH);
    }
    ctx.stroke();

    cursorY += rowH;
  }

  // 4. Signature Block (Pages 2 & 4)
  if (showSignature) {
    const sigBaseY = CANVAS_H - MARGIN_BOTTOM - footerReservedH - 42;
    const leftSigCenter = MARGIN_LEFT + 340;
    const rightSigCenter = MARGIN_LEFT + CONTENT_W - 340;
    const lineHalfW = 240;

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(leftSigCenter - lineHalfW, sigBaseY - 68);
    ctx.lineTo(leftSigCenter + lineHalfW, sigBaseY - 68);
    ctx.moveTo(rightSigCenter - lineHalfW, sigBaseY - 68);
    ctx.lineTo(rightSigCenter + lineHalfW, sigBaseY - 68);
    ctx.stroke();

    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    ctx.font = `800 30px ${FONT_FAMILY}`;
    ctx.fillText('केंद्रप्रमुख स्वाक्षरी व शिक्का', leftSigCenter, sigBaseY - 28);
    ctx.fillText('शिक्षण विस्तार अधिकारी स्वाक्षरी', rightSigCenter, sigBaseY - 28);

    ctx.font = `600 24px ${FONT_FAMILY}`;
    ctx.fillText(cleanText(setup.kendraName || ''), leftSigCenter, sigBaseY + 6);
    ctx.fillText(
      cleanText(setup.panchayatSamiti || setup.taluka || ''),
      rightSigCenter,
      sigBaseY + 6
    );
  }

  // 5. Crisp DTP Page Footer
  const footerLineY = CANVAS_H - MARGIN_BOTTOM - 36;
  ctx.fillStyle = '#000000';
  ctx.fillRect(MARGIN_LEFT, footerLineY, CONTENT_W, 1.5);
  ctx.font = `600 23px ${FONT_FAMILY}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText(
    cleanText(`समूह साधन केंद्र ${setup.kendraName || '-'} · माहे ${monthName} ${year}`),
    MARGIN_LEFT,
    footerLineY + 32
  );
  ctx.textAlign = 'right';
  ctx.fillText(`पान ${pageNumber} / 4`, MARGIN_LEFT + CONTENT_W, footerLineY + 32);

  return canvas;
}

/**
 * Generates and directly downloads an exact 4-page pure Black & White A4 PDF
 * using 300-DPI Canvas DTP rendering (zero html2canvas Devanagari spacing bugs).
 */
export async function generateKendraDiaryPdf({
  setup,
  year,
  monthIndex,
  records,
  onProgress,
}: GenerateKendraDiaryPdfParams): Promise<void> {
  const monthName = MARATHI_MONTHS[monthIndex] || String(monthIndex + 1);
  const firstHalf = records.slice(0, 16);
  const secondHalf = records.slice(16);
  const totalDays = records.length;

  const pageSpecs = [
    {
      sectionLabel: 'विभाग 1: नियोजित शाळा भेटी',
      pageBadge: 'पृष्ठ 1 / 4 (दि. 1 ते 16)',
      pageNumber: 1,
      mode: 'planned' as const,
      rows: firstHalf,
      showSignature: false,
    },
    {
      sectionLabel: 'विभाग 1: नियोजित शाळा भेटी',
      pageBadge: `पृष्ठ 2 / 4 (दि. 17 ते ${totalDays})`,
      pageNumber: 2,
      mode: 'planned' as const,
      rows: secondHalf,
      showSignature: true,
    },
    {
      sectionLabel: 'विभाग 2: प्रत्यक्ष शाळा भेटी',
      pageBadge: 'पृष्ठ 3 / 4 (दि. 1 ते 16)',
      pageNumber: 3,
      mode: 'actual' as const,
      rows: firstHalf,
      showSignature: false,
    },
    {
      sectionLabel: 'विभाग 2: प्रत्यक्ष शाळा भेटी',
      pageBadge: `पृष्ठ 4 / 4 (दि. 17 ते ${totalDays})`,
      pageNumber: 4,
      mode: 'actual' as const,
      rows: secondHalf,
      showSignature: true,
    },
  ];

  onProgress?.('DTP फॉन्ट व रचना तयार होत आहे...');
  if (typeof document !== 'undefined' && document.fonts) {
    try {
      await Promise.all([
        document.fonts.load(`500 28px ${FONT_FAMILY}`),
        document.fonts.load(`700 28px ${FONT_FAMILY}`),
        document.fonts.load(`800 42px ${FONT_FAMILY}`),
      ]);
      await document.fonts.ready;
    } catch {
      // Proceed cleanly with available system Devanagari font
    }
  }

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  for (let i = 0; i < pageSpecs.length; i++) {
    onProgress?.(`शार्प DTP PDF पान ${i + 1} / 4 तयार होत आहे...`);
    const spec = pageSpecs[i];
    const canvas = renderDiaryPageCanvas({
      setup,
      monthName,
      year,
      sectionLabel: spec.sectionLabel,
      pageBadge: spec.pageBadge,
      pageNumber: spec.pageNumber,
      mode: spec.mode,
      rows: spec.rows,
      showSignature: spec.showSignature,
    });

    // Lossless PNG keeps 1-bit-sharp #000000 Marathi glyphs with zero JPEG blurriness
    const pngDataUrl = canvas.toDataURL('image/png');
    if (i > 0) pdf.addPage('a4', 'portrait');
    pdf.addImage(pngDataUrl, 'PNG', 0, 0, A4_MM_WIDTH, A4_MM_HEIGHT, undefined, 'FAST');

    // Yield a frame so UI progress indicator stays smooth
    await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
  }

  onProgress?.('4 पानांची PDF डाऊनलोड होत आहे...');
  const safeCenter = toEnglishDigits(setup.kendraName || 'Kendra')
    .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '_')
    .replace(/^_+|_+$/g, '');
  pdf.save(`Kendra_Dainandini_${safeCenter || 'Center'}_${monthName}_${year}.pdf`);
}
