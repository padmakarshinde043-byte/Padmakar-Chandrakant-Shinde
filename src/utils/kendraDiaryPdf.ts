import { toEnglishDigits } from './formatters';
import {
  DiaryDayRecord,
  KendraSetupProfile,
  MARATHI_MONTHS,
  resolveEffectiveActualForDay,
} from './kendraDiary';

const A4_PX_WIDTH = 794;
const A4_PX_HEIGHT = 1123;
const A4_MM_WIDTH = 210;
const A4_MM_HEIGHT = 297;

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildDiaryPageHtml(params: {
  setup: KendraSetupProfile;
  monthName: string;
  year: number;
  sectionLabel: string;
  pageBadge: string;
  mode: 'planned' | 'actual';
  rows: DiaryDayRecord[];
  showSignature: boolean;
}): string {
  const { setup, monthName, year, sectionLabel, pageBadge, mode, rows, showSignature } = params;

  const colSchoolTitle = mode === 'planned' ? 'नियोजित शाळा भेट' : 'प्रत्यक्ष शाळा भेट';
  const colWorkTitle = mode === 'planned' ? 'नियोजित कामाचे स्वरूप' : 'प्रत्यक्ष कामाचे स्वरूप';

  const rowHeightPx = rows.length >= 15 ? 46 : 48;

  const rowsHtml = rows
    .map((rec) => {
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

      const dateText = escapeHtml(toEnglishDigits(rec.dateLabel));
      const dayText = escapeHtml(rec.dayName);

      if (eff.isHoliday) {
        const reason = escapeHtml(toEnglishDigits(eff.holidayReason || 'सार्वजनिक सुट्टी'));
        return `
          <tr style="background:#f3f4f6;">
            <td style="border-right:1px solid #000;border-bottom:1px solid #000;padding:4px 6px;text-align:center;font-weight:700;font-size:10.5px;line-height:1.25;height:${rowHeightPx}px;color:#000;vertical-align:middle;">
              ${dateText}<br/>(${dayText})
            </td>
            <td colspan="2" style="border-right:1px solid #000;border-bottom:1px solid #000;padding:4px 8px;font-weight:700;font-size:11px;line-height:1.3;height:${rowHeightPx}px;color:#000;vertical-align:middle;">
              सुट्टी: ${reason}
            </td>
          </tr>
        `;
      }

      const morningSchool = escapeHtml(
        toEnglishDigits(eff.morning.text || eff.morning.school || '-')
      );
      const morningWork = escapeHtml(
        toEnglishDigits(eff.morning.workText || eff.morning.workType || '-')
      );
      const afternoonSchool = escapeHtml(
        toEnglishDigits(eff.afternoon.text || eff.afternoon.school || '-')
      );
      const afternoonWork = escapeHtml(
        toEnglishDigits(eff.afternoon.workText || eff.afternoon.workType || '-')
      );

      const schoolCellHtml = eff.isSplit
        ? `<div style="margin-bottom:2px;"><strong>सकाळ:</strong> ${morningSchool}</div>
           <div style="border-top:1px dotted #444;padding-top:2px;"><strong>दुपार:</strong> ${afternoonSchool}</div>`
        : `<div>${morningSchool}</div>`;

      const workCellHtml = eff.isSplit
        ? `<div style="margin-bottom:2px;"><strong>सकाळ:</strong> ${morningWork}</div>
           <div style="border-top:1px dotted #444;padding-top:2px;"><strong>दुपार:</strong> ${afternoonWork}</div>`
        : `<div>${morningWork}</div>`;

      return `
        <tr style="background:#ffffff;">
          <td style="border-right:1px solid #000;border-bottom:1px solid #000;padding:4px 6px;text-align:center;font-weight:700;font-size:10.5px;line-height:1.25;height:${rowHeightPx}px;color:#000;vertical-align:middle;">
            ${dateText}<br/>(${dayText})
          </td>
          <td style="border-right:1px solid #000;border-bottom:1px solid #000;padding:4px 7px;font-size:10.8px;line-height:1.32;height:${rowHeightPx}px;color:#000;vertical-align:middle;word-break:break-word;">
            ${schoolCellHtml}
          </td>
          <td style="border-right:1px solid #000;border-bottom:1px solid #000;padding:4px 7px;font-size:10.8px;line-height:1.32;height:${rowHeightPx}px;color:#000;vertical-align:middle;word-break:break-word;">
            ${workCellHtml}
          </td>
        </tr>
      `;
    })
    .join('');

  const signatureHtml = showSignature
    ? `
      <div style="margin-top:auto;padding-top:18px;display:flex;justify-content:space-between;align-items:flex-end;font-size:11.5px;font-weight:700;color:#000;">
        <div style="text-align:center;min-width:190px;">
          <div style="height:26px;"></div>
          <div style="border-top:1px solid #000;padding-top:4px;">केंद्रप्रमुख स्वाक्षरी व शिक्का</div>
          <div style="font-size:10px;font-weight:500;color:#222;">${escapeHtml(toEnglishDigits(setup.kendraName))}</div>
        </div>
        <div style="text-align:center;min-width:190px;">
          <div style="height:26px;"></div>
          <div style="border-top:1px solid #000;padding-top:4px;">गटशिक्षणाधिकारी स्वाक्षरी</div>
          <div style="font-size:10px;font-weight:500;color:#222;">${escapeHtml(toEnglishDigits(setup.panchayatSamiti))}</div>
        </div>
      </div>
    `
    : '';

  return `
    <div style="width:${A4_PX_WIDTH}px;height:${A4_PX_HEIGHT}px;box-sizing:border-box;background:#ffffff;color:#000000;padding:26px 26px 24px 64px;display:flex;flex-direction:column;font-family:'Mukta','Noto Sans Devanagari',Arial,sans-serif;">
      <div style="border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:baseline;gap:8px;">
        <div style="font-size:15px;font-weight:800;color:#000;letter-spacing:0;">
          समूह साधन केंद्र समन्वयक मासिक दैनंदिनी — ${escapeHtml(toEnglishDigits(sectionLabel))}
        </div>
        <div style="font-size:10.5px;font-weight:700;color:#111;white-space:nowrap;">
          ${escapeHtml(toEnglishDigits(pageBadge))}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:3px 16px;background:#f8f8f8;border:1px solid #000;padding:6px 10px;margin-bottom:8px;font-size:10.8px;line-height:1.35;color:#000;">
        <div><strong>माहे:</strong> ${escapeHtml(monthName)} ${toEnglishDigits(year)} | <strong>केंद्र:</strong> ${escapeHtml(toEnglishDigits(setup.kendraName))}</div>
        <div><strong>केंद्रप्रमुख:</strong> ${escapeHtml(toEnglishDigits(setup.kendraPramukhName))} (${escapeHtml(toEnglishDigits(setup.mobile))})</div>
        <div><strong>पंचायत समिती:</strong> ${escapeHtml(toEnglishDigits(setup.panchayatSamiti))} (${escapeHtml(toEnglishDigits(setup.taluka))})</div>
        <div><strong>जिल्हा परिषद:</strong> ${escapeHtml(toEnglishDigits(setup.zillaParishad))} (${escapeHtml(toEnglishDigits(setup.district))})</div>
      </div>

      <table style="width:100%;border-collapse:separate;border-spacing:0;border-top:1.5px solid #000;border-left:1.5px solid #000;table-layout:fixed;">
        <thead>
          <tr style="background:#e5e5e5;color:#000;">
            <th style="width:17%;border-right:1px solid #000;border-bottom:1.5px solid #000;padding:6px 4px;text-align:center;font-size:11px;font-weight:800;">दिनांक व वार</th>
            <th style="width:44%;border-right:1px solid #000;border-bottom:1.5px solid #000;padding:6px 4px;text-align:center;font-size:11px;font-weight:800;">${colSchoolTitle}</th>
            <th style="width:39%;border-right:1px solid #000;border-bottom:1.5px solid #000;padding:6px 4px;text-align:center;font-size:11px;font-weight:800;">${colWorkTitle}</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      ${signatureHtml}
    </div>
  `;
}

export async function generateKendraDiaryPdf(params: {
  setup: KendraSetupProfile;
  year: number;
  monthIndex: number;
  records: DiaryDayRecord[];
  onProgress?: (label: string) => void;
}): Promise<void> {
  const { setup, year, monthIndex, records, onProgress } = params;
  const monthName = MARATHI_MONTHS[monthIndex] || String(monthIndex + 1);
  const page1Days = records.slice(0, 16);
  const page2Days = records.slice(16);

  const pageSpecs: Array<{
    sectionLabel: string;
    pageBadge: string;
    mode: 'planned' | 'actual';
    rows: DiaryDayRecord[];
    showSignature: boolean;
  }> = [
    {
      sectionLabel: 'विभाग 1: नियोजित शाळा भेटी',
      pageBadge: 'पृष्ठ 1 / 4 (दि. 1 ते 16)',
      mode: 'planned',
      rows: page1Days,
      showSignature: false,
    },
    {
      sectionLabel: 'विभाग 1: नियोजित शाळा भेटी',
      pageBadge: `पृष्ठ 2 / 4 (दि. 17 ते ${records.length})`,
      mode: 'planned',
      rows: page2Days,
      showSignature: true,
    },
    {
      sectionLabel: 'विभाग 2: प्रत्यक्ष शाळा भेटी',
      pageBadge: 'पृष्ठ 3 / 4 (दि. 1 ते 16)',
      mode: 'actual',
      rows: page1Days,
      showSignature: false,
    },
    {
      sectionLabel: 'विभाग 2: प्रत्यक्ष शाळा भेटी',
      pageBadge: `पृष्ठ 4 / 4 (दि. 17 ते ${records.length})`,
      mode: 'actual',
      rows: page2Days,
      showSignature: true,
    },
  ];

  const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);

  const wrapper = document.createElement('div');
  wrapper.style.position = 'fixed';
  wrapper.style.left = '-10000px';
  wrapper.style.top = '0';
  wrapper.style.width = `${A4_PX_WIDTH}px`;
  wrapper.style.background = '#ffffff';
  wrapper.style.zIndex = '-1';
  document.body.appendChild(wrapper);

  try {
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      await document.fonts.ready.catch(() => {});
    }

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    for (let i = 0; i < pageSpecs.length; i++) {
      onProgress?.(`PDF पान ${i + 1} / 4 तयार होत आहे...`);
      const spec = pageSpecs[i];
      wrapper.innerHTML = buildDiaryPageHtml({
        setup,
        monthName,
        year,
        sectionLabel: spec.sectionLabel,
        pageBadge: spec.pageBadge,
        mode: spec.mode,
        rows: spec.rows,
        showSignature: spec.showSignature,
      });

      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()));
      });

      const pageEl = wrapper.firstElementChild as HTMLElement;
      const canvas = await html2canvas(pageEl, {
        scale: 1.75,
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

      const imgData = canvas.toDataURL('image/jpeg', 0.9);
      if (i > 0) pdf.addPage('a4', 'portrait');
      pdf.addImage(imgData, 'JPEG', 0, 0, A4_MM_WIDTH, A4_MM_HEIGHT, undefined, 'FAST');
    }

    onProgress?.('4 पानांची PDF डाऊनलोड होत आहे...');
    const safeCenter = toEnglishDigits(setup.kendraName || 'Kendra')
      .replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '_')
      .replace(/^_+|_+$/g, '');
    pdf.save(`Kendra_Dainandini_${safeCenter || 'Center'}_${monthName}_${year}.pdf`);
  } finally {
    document.body.removeChild(wrapper);
  }
}
