import XLSX from 'xlsx-js-style';
import { OfficialMember } from '../data/rkMaharashtraData';
import {
  MembershipApplication,
  normalizeOfficialCadre,
  normalizeCadreInText,
} from '../data/mahasanghData';
import { formatDateWithEnglishDigits, toEnglishDigits } from './formatters';
import {
  formatMemberDisplayName,
  resolveEffectiveSalutation,
  resolveMemberGender,
} from './memberGender';
import {
  ItWingRegistration,
  buildItWingExcelData,
} from './itWing';

const THIN_BORDER = {
  top: { style: 'thin', color: { rgb: 'D0D5DD' } },
  bottom: { style: 'thin', color: { rgb: 'D0D5DD' } },
  left: { style: 'thin', color: { rgb: 'D0D5DD' } },
  right: { style: 'thin', color: { rgb: 'D0D5DD' } }
};

const DOUBLE_BOTTOM_BORDER = {
  top: { style: 'thin', color: { rgb: '0F172A' } },
  bottom: { style: 'double', color: { rgb: '0F172A' } },
  left: { style: 'thin', color: { rgb: '0F172A' } },
  right: { style: 'thin', color: { rgb: '0F172A' } }
};

/**
 * 1. District Executive Committee Excel Export
 */
export function exportDistrictExecutiveExcel(districtName: string, officials: OfficialMember[]) {
  const titleRow = [`महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ - अधिकृत कार्यकारिणी यादी`];
  const subRow = [`जिल्हा: ${districtName} | एकूण पदाधिकारी: ${officials.length} | दिनांक: ${new Date().toLocaleDateString('en-IN')}`];
  const headerRow = ['अ.क्र.', 'पदाधिकाऱ्याचे संपूर्ण नाव', 'सध्याचे पद व कार्यक्षेत्र', 'संघटनेतील बहाल पद', 'मोबाईल नंबर', 'तालुका'];

  const data: (string | number)[][] = [titleRow, subRow, [], headerRow];

  officials.forEach((m, idx) => {
    const fullName = `${m.salutation || ''} ${m.firstName} ${m.middleName || ''} ${m.lastName}`.trim();
    const cadreAndCenter = [
      normalizeOfficialCadre(m.currentCadre, ''),
      (m.workingPlace || '').trim(),
    ]
      .filter(Boolean)
      .join(' - ') || '-';
    data.push([
      idx + 1,
      fullName,
      cadreAndCenter,
      m.appointedPost || '-',
      toEnglishDigits(m.mobile || '-'),
      m.taluka || '-'
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(data);

  ws['!cols'] = [
    { wch: 7 },   // अ.क्र.
    { wch: 26 },  // नाव
    { wch: 30 },  // सध्याचे पद व कार्यक्षेत्र
    { wch: 22 },  // बहाल पद
    { wch: 15 },  // मोबाईल
    { wch: 16 }   // तालुका
  ];

  ws['!rows'] = [
    { hpt: 26 },
    { hpt: 18 },
    { hpt: 6 },
    { hpt: 32 }
  ];

  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } }
  ];

  // Title styling
  for (let c = 0; c <= 5; c++) {
    const ref = XLSX.utils.encode_cell({ r: 0, c });
    if (!ws[ref]) ws[ref] = { t: 's', v: '' };
    ws[ref].s = {
      font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '193568' } },
      alignment: { horizontal: 'center', vertical: 'center' }
    };
  }

  // Header styling
  for (let c = 0; c <= 5; c++) {
    const ref = XLSX.utils.encode_cell({ r: 3, c });
    if (ws[ref]) {
      ws[ref].s = {
        font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '193568' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: THIN_BORDER
      };
    }
  }

  // Data rows styling
  for (let r = 4; r < data.length; r++) {
    const isZebra = r % 2 === 1;
    const bg = isZebra ? 'F8FAFC' : 'FFFFFF';
    ws['!rows'].push({ hpt: 22 });

    for (let c = 0; c <= 5; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      const isCenter = c === 0 || c === 4;
      ws[ref].s = {
        font: { name: 'Calibri', sz: 10, color: { rgb: '1E293B' }, bold: c === 1 || c === 3 },
        fill: { fgColor: { rgb: bg } },
        alignment: { horizontal: isCenter ? 'center' : 'left', vertical: 'center' },
        border: THIN_BORDER
      };
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'जिल्हा कार्यकारिणी');
  XLSX.writeFile(wb, `जिल्हा_${districtName}_कार्यकारिणी_यादी.xlsx`);
}

/**
 * 2. All District Presidents Excel Export
 */
export function exportDistrictPresidentsExcel(list: Array<{ district: string; name: string; cadre: string; post: string; mobile: string }>) {
  const titleRow = ['महाराष्ट्र राज्य सर्व जिल्हाध्यक्ष अधिकृत यादी'];
  const subRow = [`एकूण जिल्हाध्यक्ष: ${list.length} | दिनांक: ${new Date().toLocaleDateString('en-IN')}`];
  const headerRow = ['अ.क्र.', 'जिल्हा', 'पदाधिकाऱ्याचे संपूर्ण नाव', 'सध्याचे पद व कार्यक्षेत्र', 'संघटनेतील पद', 'मोबाईल नंबर'];

  const data: (string | number)[][] = [titleRow, subRow, [], headerRow];

  list.forEach((item, idx) => {
    data.push([
      idx + 1,
      item.district,
      item.name,
      normalizeCadreInText(item.cadre, '-'),
      item.post,
      toEnglishDigits(item.mobile)
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(data);

  ws['!cols'] = [
    { wch: 7 },
    { wch: 18 },
    { wch: 26 },
    { wch: 24 },
    { wch: 18 },
    { wch: 15 }
  ];

  ws['!rows'] = [{ hpt: 26 }, { hpt: 18 }, { hpt: 6 }, { hpt: 32 }];
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } }
  ];

  for (let c = 0; c <= 5; c++) {
    const r0 = XLSX.utils.encode_cell({ r: 0, c });
    if (!ws[r0]) ws[r0] = { t: 's', v: '' };
    ws[r0].s = {
      font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '193568' } },
      alignment: { horizontal: 'center', vertical: 'center' }
    };

    const r3 = XLSX.utils.encode_cell({ r: 3, c });
    if (ws[r3]) {
      ws[r3].s = {
        font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '193568' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: THIN_BORDER
      };
    }
  }

  for (let r = 4; r < data.length; r++) {
    const isZebra = r % 2 === 1;
    const bg = isZebra ? 'F8FAFC' : 'FFFFFF';
    ws['!rows'].push({ hpt: 22 });

    for (let c = 0; c <= 5; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      const isCenter = c === 0 || c === 5;
      ws[ref].s = {
        font: { name: 'Calibri', sz: 10, color: { rgb: '1E293B' }, bold: c === 1 || c === 2 },
        fill: { fgColor: { rgb: bg } },
        alignment: { horizontal: isCenter ? 'center' : 'left', vertical: 'center' },
        border: THIN_BORDER
      };
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'जिल्हाध्यक्ष यादी');
  XLSX.writeFile(wb, `महाराष्ट्र_राज्य_सर्व_जिल्हाध्यक्ष_यादी.xlsx`);
}

/**
 * 3. All Taluka Presidents Excel Export
 */
export function exportTalukaPresidentsExcel(list: Array<{ district: string; taluka?: string; name: string; cadre: string; post: string; mobile: string }>) {
  const titleRow = ['महाराष्ट्र राज्य सर्व तालुका अध्यक्ष अधिकृत यादी'];
  const subRow = [`एकूण तालुका अध्यक्ष: ${list.length} | दिनांक: ${new Date().toLocaleDateString('en-IN')}`];
  const headerRow = ['अ.क्र.', 'जिल्हा व तालुका', 'पदाधिकाऱ्याचे संपूर्ण नाव', 'सध्याचे पद व कार्यक्षेत्र', 'संघटनेतील पद', 'मोबाईल नंबर'];

  const data: (string | number)[][] = [titleRow, subRow, [], headerRow];

  list.forEach((item, idx) => {
    data.push([
      idx + 1,
      `${item.district}${item.taluka ? ` (${item.taluka})` : ''}`,
      item.name,
      normalizeCadreInText(item.cadre, '-'),
      item.post,
      toEnglishDigits(item.mobile)
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(data);

  ws['!cols'] = [
    { wch: 7 },
    { wch: 22 },
    { wch: 26 },
    { wch: 24 },
    { wch: 18 },
    { wch: 15 }
  ];

  ws['!rows'] = [{ hpt: 26 }, { hpt: 18 }, { hpt: 6 }, { hpt: 32 }];
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } }
  ];

  for (let c = 0; c <= 5; c++) {
    const r0 = XLSX.utils.encode_cell({ r: 0, c });
    if (!ws[r0]) ws[r0] = { t: 's', v: '' };
    ws[r0].s = {
      font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '193568' } },
      alignment: { horizontal: 'center', vertical: 'center' }
    };

    const r3 = XLSX.utils.encode_cell({ r: 3, c });
    if (ws[r3]) {
      ws[r3].s = {
        font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '193568' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: THIN_BORDER
      };
    }
  }

  for (let r = 4; r < data.length; r++) {
    const isZebra = r % 2 === 1;
    const bg = isZebra ? 'F8FAFC' : 'FFFFFF';
    ws['!rows'].push({ hpt: 22 });

    for (let c = 0; c <= 5; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      const isCenter = c === 0 || c === 5;
      ws[ref].s = {
        font: { name: 'Calibri', sz: 10, color: { rgb: '1E293B' }, bold: c === 1 || c === 2 },
        fill: { fgColor: { rgb: bg } },
        alignment: { horizontal: isCenter ? 'center' : 'left', vertical: 'center' },
        border: THIN_BORDER
      };
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'तालुका अध्यक्ष यादी');
  XLSX.writeFile(wb, `महाराष्ट्र_राज्य_सर्व_तालुका_अध्यक्ष_यादी.xlsx`);
}

export const UNIFIED_MEMBERS_EXCEL_HEADERS = [
  'अ.क्र.',
  'सदस्य क्रमांक',
  'अर्ज क्रमांक',
  'आदरार्थी',
  'संपूर्ण नाव',
  'लिंग',
  'पद / संवर्ग',
  'जिल्हा',
  'तालुका',
  'कार्यरत केंद्र',
  'मोबाईल नंबर',
  'ई-मेल पत्ता',
  'अर्जाची स्थिती',
  'नोंदणी दिनांक',
] as const;

export interface UnifiedMembersExcelOptions {
  title?: string;
  fileName?: string;
  sheetName?: string;
  filterLabel?: string;
}

export interface UnifiedMembersExcelData {
  titleRow: string[];
  subRow: string[];
  headerRow: string[];
  rows: (string | number)[][];
  stats: {
    total: number;
    maleCount: number;
    femaleCount: number;
    unspecifiedCount: number;
  };
}

/**
 * Deterministic sorting shared by both Admin Panel & State President Excel exports
 * so both exports produce identical row order for the same set of members.
 */
export function sortMembersForUnifiedExcel(list: MembershipApplication[]): MembershipApplication[] {
  return [...(list || [])].sort((a, b) => {
    const timeDiff = new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime();
    if (!Number.isNaN(timeDiff) && timeDiff !== 0) return timeDiff;
    const memCmp = String(a.memberNumber || '').localeCompare(String(b.memberNumber || ''));
    if (memCmp !== 0) return memCmp;
    const appCmp = String(a.applicationNumber || '').localeCompare(String(b.applicationNumber || ''));
    if (appCmp !== 0) return appCmp;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

/**
 * Pure data builder for the Unified Members Excel sheet (used by BOTH Admin Panel and State President Login).
 */
export function buildUnifiedMembersExcelData(
  list: MembershipApplication[],
  options: UnifiedMembersExcelOptions = {}
): UnifiedMembersExcelData {
  const sorted = sortMembersForUnifiedExcel(list);
  let maleCount = 0;
  let femaleCount = 0;
  let unspecifiedCount = 0;

  const rows: (string | number)[][] = sorted.map((m, idx) => {
    const salutation = resolveEffectiveSalutation(m);
    const gender = resolveMemberGender(m);
    if (gender === 'पुरुष') maleCount += 1;
    else if (gender === 'स्त्री') femaleCount += 1;
    else unspecifiedCount += 1;

    const fullName = formatMemberDisplayName(salutation, m.fullName);
    const statusLabel =
      m.status === 'approved' ? 'मंजूर' : m.status === 'rejected' ? 'नाकारले' : 'प्रलंबित';

    return [
      idx + 1,
      toEnglishDigits(m.memberNumber || '-'),
      toEnglishDigits(m.applicationNumber || '-'),
      salutation || '-',
      fullName,
      gender || '-',
      normalizeOfficialCadre(m.professional, '-'),
      m.district || '-',
      m.taluka || '-',
      m.centerName || '-',
      toEnglishDigits(m.phone || '-'),
      m.email || '-',
      statusLabel,
      m.createdAt ? formatDateWithEnglishDigits(m.createdAt) : '-',
    ];
  });

  const title =
    options.title || 'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ - अधिकृत सदस्य यादी';
  const filterPart = options.filterLabel ? ` (${options.filterLabel})` : '';
  const summaryParts = [
    `एकूण सदस्य${filterPart}: ${toEnglishDigits(sorted.length)}`,
    `पुरुष: ${toEnglishDigits(maleCount)}`,
    `स्त्री: ${toEnglishDigits(femaleCount)}`,
  ];
  if (unspecifiedCount > 0) {
    summaryParts.push(`अनिर्दिष्ट: ${toEnglishDigits(unspecifiedCount)}`);
  }
  summaryParts.push(`दिनांक: ${toEnglishDigits(new Date().toLocaleDateString('en-IN'))}`);

  return {
    titleRow: [title],
    subRow: [summaryParts.join(' | ')],
    headerRow: [...UNIFIED_MEMBERS_EXCEL_HEADERS],
    rows,
    stats: {
      total: sorted.length,
      maleCount,
      femaleCount,
      unspecifiedCount,
    },
  };
}

/**
 * 4. Unified Members Directory Excel Export
 * Shared identically by Admin Panel (अर्ज मंजुरी पान) and State President Login (राज्याध्यक्ष लॉगिन).
 */
export function exportUnifiedMembersExcel(
  list: MembershipApplication[],
  options: UnifiedMembersExcelOptions = {}
) {
  const built = buildUnifiedMembersExcelData(list, options);
  const data: (string | number)[][] = [built.titleRow, built.subRow, [], built.headerRow, ...built.rows];
  const lastColIdx = built.headerRow.length - 1;

  const ws = XLSX.utils.aoa_to_sheet(data);

  ws['!cols'] = [
    { wch: 7 },  // अ.क्र.
    { wch: 22 }, // सदस्य क्रमांक
    { wch: 18 }, // अर्ज क्रमांक
    { wch: 11 }, // आदरार्थी
    { wch: 30 }, // संपूर्ण नाव
    { wch: 11 }, // लिंग
    { wch: 24 }, // पद / संवर्ग
    { wch: 16 }, // जिल्हा
    { wch: 16 }, // तालुका
    { wch: 22 }, // कार्यरत केंद्र
    { wch: 15 }, // मोबाईल नंबर
    { wch: 26 }, // ई-मेल पत्ता
    { wch: 13 }, // अर्जाची स्थिती
    { wch: 15 }, // नोंदणी दिनांक
  ];

  ws['!rows'] = [{ hpt: 28 }, { hpt: 20 }, { hpt: 6 }, { hpt: 32 }];
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } },
  ];

  for (let c = 0; c <= lastColIdx; c++) {
    const r0 = XLSX.utils.encode_cell({ r: 0, c });
    if (!ws[r0]) ws[r0] = { t: 's', v: '' };
    ws[r0].s = {
      font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '193568' } },
      alignment: { horizontal: 'center', vertical: 'center' },
    };

    const r1 = XLSX.utils.encode_cell({ r: 1, c });
    if (!ws[r1]) ws[r1] = { t: 's', v: '' };
    ws[r1].s = {
      font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: 'EFF6FF' } },
      alignment: { horizontal: 'center', vertical: 'center' },
    };

    const r3 = XLSX.utils.encode_cell({ r: 3, c });
    if (ws[r3]) {
      ws[r3].s = {
        font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '193568' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: THIN_BORDER,
      };
    }
  }

  const centeredCols = new Set([0, 1, 2, 3, 5, 10, 12, 13]);

  for (let r = 4; r < data.length; r++) {
    const isZebra = r % 2 === 1;
    const bg = isZebra ? 'F8FAFC' : 'FFFFFF';
    ws['!rows'].push({ hpt: 22 });

    for (let c = 0; c <= lastColIdx; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      const isGenderCol = c === 5;
      const cellVal = String(ws[ref].v || '');
      const genderColor =
        isGenderCol && cellVal === 'स्त्री'
          ? '9D174D'
          : isGenderCol && cellVal === 'पुरुष'
          ? '1E3A8A'
          : '1E293B';

      ws[ref].s = {
        font: {
          name: 'Calibri',
          sz: 10,
          color: { rgb: genderColor },
          bold: c === 1 || c === 4 || isGenderCol,
        },
        fill: { fgColor: { rgb: bg } },
        alignment: { horizontal: centeredCols.has(c) ? 'center' : 'left', vertical: 'center' },
        border: THIN_BORDER,
      };
    }
  }

  ws['!pageSetup'] = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToWidth: 1,
    fitToHeight: 0,
  };

  const wb = XLSX.utils.book_new();
  const sheetName = options.sheetName || 'नोंदणीकृत सदस्य';
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const dateSlug = new Date().toISOString().split('T')[0];
  const fileName = options.fileName || `महाराष्ट्र_राज्य_अधिकृत_सदस्य_यादी_${dateSlug}.xlsx`;
  XLSX.writeFile(wb, fileName);
}

/**
 * Backwards-compatible wrapper used by State President Login — uses the exact same unified format.
 */
export function exportRegisteredMembersExcel(list: MembershipApplication[]) {
  exportUnifiedMembersExcel(list, {
    title: 'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ - अधिकृत नोंदणीकृत सदस्य यादी',
    sheetName: 'नोंदणीकृत सदस्य',
    filterLabel: 'मंजूर',
    fileName: `अधिकृत_नोंदणीकृत_सदस्य_यादी_${new Date().toISOString().split('T')[0]}.xlsx`,
  });
}

/**
 * 5. Statewide Appointments Master Registry Excel Export
 */
export function exportStatewideRegistryExcel(officials: OfficialMember[]) {
  const titleRow = ['महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ - राज्यस्तरीय नियुक्त्या व नोंदवही'];
  const subRow = [`एकूण नोंदणी: ${officials.length} | दिनांक: ${new Date().toLocaleDateString('en-IN')}`];
  const headerRow = ['अ.क्र.', 'नाव', 'जिल्हा', 'तालुका', 'बहाल पद', 'सध्याचे पद', 'कार्यरत केंद्र', 'मोबाईल'];

  const data: (string | number)[][] = [titleRow, subRow, [], headerRow];

  officials.forEach((m, idx) => {
    const fullName = `${m.salutation || ''} ${m.firstName} ${m.middleName || ''} ${m.lastName}`.trim();
    data.push([
      idx + 1,
      fullName,
      m.district || '-',
      m.taluka || '-',
      m.appointedPost || '-',
      normalizeOfficialCadre(m.currentCadre, '-'),
      (m.workingPlace || '').trim() || '-',
      toEnglishDigits(m.mobile || '-')
    ]);
  });

  const ws = XLSX.utils.aoa_to_sheet(data);

  ws['!cols'] = [
    { wch: 7 },
    { wch: 26 },
    { wch: 18 },
    { wch: 16 },
    { wch: 22 },
    { wch: 22 },
    { wch: 24 },
    { wch: 15 }
  ];

  ws['!rows'] = [{ hpt: 26 }, { hpt: 18 }, { hpt: 6 }, { hpt: 32 }];
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 7 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 7 } }
  ];

  for (let c = 0; c <= 7; c++) {
    const r0 = XLSX.utils.encode_cell({ r: 0, c });
    if (!ws[r0]) ws[r0] = { t: 's', v: '' };
    ws[r0].s = {
      font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '193568' } },
      alignment: { horizontal: 'center', vertical: 'center' }
    };

    const r3 = XLSX.utils.encode_cell({ r: 3, c });
    if (ws[r3]) {
      ws[r3].s = {
        font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '193568' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: THIN_BORDER
      };
    }
  }

  for (let r = 4; r < data.length; r++) {
    const isZebra = r % 2 === 1;
    const bg = isZebra ? 'F8FAFC' : 'FFFFFF';
    ws['!rows'].push({ hpt: 22 });

    for (let c = 0; c <= 7; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      const isCenter = c === 0 || c === 7;
      ws[ref].s = {
        font: { name: 'Calibri', sz: 10, color: { rgb: '1E293B' }, bold: c === 1 || c === 4 },
        fill: { fgColor: { rgb: bg } },
        alignment: { horizontal: isCenter ? 'center' : 'left', vertical: 'center' },
        border: THIN_BORDER
      };
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'राज्यस्तरीय नोंदवही');
  XLSX.writeFile(wb, `राज्यस्तरीय_नियुक्ती_नोंदवही.xlsx`);
}

/**
 * 6. 34 Districts Organizational Status Matrix Excel Export (A4 Landscape, Centered Numbers, Left Names)
 * - 12 columns:
 *     Cols 2, 3, 4 (राज्य नेतृत्व, महिला राज्य कार्यकारिणी, विभागीय प्रतिनिधी): Vertically merged across all 34 districts
 *     Per-district एकूण पदाधिकारी = जिल्हा पदाधिकारी + तालुका पदाधिकारी ONLY
 *     Part B: शिक्षण विस्तार अधिकारी + केंद्रप्रमुख = एकूण सदस्य
 *     Grand Total (Bottom): राज्य नेतृत्व + महिला राज्य कार्यकारिणी + विभागीय प्रतिनिधी + जिल्हा + तालुका = एकूण पदाधिकारी
 * - Compact A4 landscape layout with wrapped headers
 */
export function exportOrganizationStatusExcel(
  stats: Array<any>,
  statewideCounts?: {
    stateLeaderCount?: number;
    womenLeaderCount?: number;
    divLeaderCount?: number;
  }
) {
  const titleRow = ['महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ - संघटना सद्यस्थिती अहवाल (३४ जिल्हे)'];
  const subtitleRow = [`दिनांक: ${new Date().toLocaleDateString('en-IN')} | अधिकृत संघटनात्मक आकडेवारी (A4 लँडस्केप मांडणी)`];
  const blankRow: string[] = [];
  const headerRow = [
    'अ.क्र.',
    'जिल्ह्याचे नाव',
    'राज्य नेतृत्व',
    'महिला राज्य कार्यकारिणी',
    'विभागीय प्रतिनिधी',
    'जिल्हा पदाधिकारी',
    'तालुका पदाधिकारी',
    'एकूण पदाधिकारी',
    'शिक्षण विस्तार अधिकारी',
    'केंद्रप्रमुख',
    'एकूण सदस्य',
    'एकूण बेरीज'
  ];

  const data: (string | number)[][] = [
    titleRow,
    subtitleRow,
    blankRow,
    headerRow
  ];

  const tStateLead =
    statewideCounts && statewideCounts.stateLeaderCount !== undefined
      ? Number(statewideCounts.stateLeaderCount || 0)
      : stats.reduce((acc, st) => acc + Number(st.stateRep || 0), 0);
  const tWomenLead =
    statewideCounts && statewideCounts.womenLeaderCount !== undefined
      ? Number(statewideCounts.womenLeaderCount || 0)
      : stats.reduce((acc, st) => acc + Number(st.womenRep || 0), 0);
  const tDivLead =
    statewideCounts && statewideCounts.divLeaderCount !== undefined
      ? Number(statewideCounts.divLeaderCount || 0)
      : stats.reduce((acc, st) => acc + Number(st.divRep || 0), 0);

  let tDistOff = 0;
  let tTalukaOff = 0;
  let tDistrictOffTot = 0;
  let tExt = 0;
  let tHm = 0;
  let tMemTot = 0;
  let tGrandTot = 0;

  stats.forEach((st, idx) => {
    // 1. Part A (जिल्हावार आडवी बेरीज): फक्त जिल्हा + तालुका पदाधिकारी
    const distOff = Number(st.distOfficial || 0);
    const talukaOff = Number(st.talukaOfficial || 0);
    const offTot = distOff + talukaOff;

    // 2. Part B (सदस्य बेरीज): शिक्षण विस्तार अधिकारी + केंद्रप्रमुख
    const ext = Number(st.extOfficerCount || 0);
    const hm = Number(st.headmasterCount ?? st.members ?? 0);
    const memTot = st.membersTotal ?? (ext + hm);

    // 3. अंतिम बेरीज: सदस्य संख्ये एवढीच (पदाधिकारी आधीच सदस्य असल्याने वेगळी/दुबार बेरीज नको)
    const rowTot = st.rowTotal !== undefined ? Number(st.rowTotal) : memTot;

    // उभी बेरीज Accumulators
    tDistOff += distOff;
    tTalukaOff += talukaOff;
    tDistrictOffTot += offTot;
    tExt += ext;
    tHm += hm;
    tMemTot += memTot;
    tGrandTot += rowTot;

    data.push([
      idx + 1,
      st.district,
      idx === 0 ? tStateLead : '',
      idx === 0 ? tWomenLead : '',
      idx === 0 ? tDivLead : '',
      distOff,
      talukaOff,
      offTot,
      ext,
      hm,
      memTot,
      rowTot
    ]);
  });

  const tAllOfficialsTot = tStateLead + tWomenLead + tDivLead + tDistrictOffTot;

  // Vertical Grand Total Row (सर्व रकान्यांची मुख्य बेरीज)
  const totalRow = [
    '',
    'सर्व बेरीज (Grand Total)',
    tStateLead,
    tWomenLead,
    tDivLead,
    tDistOff,
    tTalukaOff,
    tAllOfficialsTot,
    tExt,
    tHm,
    tMemTot,
    tGrandTot
  ];
  data.push(totalRow);

  const ws = XLSX.utils.aoa_to_sheet(data);

  // Compact professional column widths tailored for A4 Landscape printing (12 columns)
  ws['!cols'] = [
    { wch: 6.5 }, // 0: अ.क्र.
    { wch: 18 },  // 1: जिल्ह्याचे नाव
    { wch: 12 },  // 2: राज्य नेतृत्व
    { wch: 14 },  // 3: महिला राज्य कार्यकारिणी
    { wch: 13 },  // 4: विभागीय प्रतिनिधी
    { wch: 13 },  // 5: जिल्हा पदाधिकारी
    { wch: 13 },  // 6: तालुका पदाधिकारी
    { wch: 13 },  // 7: एकूण पदाधिकारी (Part A)
    { wch: 16 },  // 8: शिक्षण विस्तार अधिकारी
    { wch: 12 },  // 9: केंद्रप्रमुख
    { wch: 13 },  // 10: एकूण सदस्य (Part B)
    { wch: 13 }   // 11: एकूण बेरीज (Grand Total)
  ];

  // Row heights
  ws['!rows'] = [
    { hpt: 28 }, // Row 0: Title
    { hpt: 18 }, // Row 1: Subtitle
    { hpt: 8 },  // Row 2: Blank spacer
    { hpt: 40 }, // Row 3: Header with wrapText
  ];
  for (let i = 0; i < stats.length; i++) {
    ws['!rows'].push({ hpt: 22 }); // Data rows
  }
  ws['!rows'].push({ hpt: 26 }); // Grand Total row

  const startRow = 4;
  // Merges: Title banner across 12 cols, Subtitle across 12 cols, Vertical merges for Cols 2/3/4, Total label across Col 0 & 1
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 11 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: 11 } },
    ...(stats.length > 1
      ? [
          { s: { r: startRow, c: 2 }, e: { r: startRow + stats.length - 1, c: 2 } },
          { s: { r: startRow, c: 3 }, e: { r: startRow + stats.length - 1, c: 3 } },
          { s: { r: startRow, c: 4 }, e: { r: startRow + stats.length - 1, c: 4 } },
        ]
      : []),
    { s: { r: data.length - 1, c: 0 }, e: { r: data.length - 1, c: 1 } }
  ];

  // A4 Landscape Print Configuration
  ws['!pageSetup'] = { orientation: 'landscape', paperSize: 9 };
  ws['!margins'] = { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 };

  // Styling Title Row (0)
  for (let c = 0; c <= 11; c++) {
    const ref = XLSX.utils.encode_cell({ r: 0, c });
    if (!ws[ref]) ws[ref] = { t: 's', v: '' };
    ws[ref].s = {
      font: { name: 'Calibri', sz: 14, bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '193568' } },
      alignment: { horizontal: 'center', vertical: 'center' }
    };
  }

  // Styling Subtitle Row (1)
  for (let c = 0; c <= 11; c++) {
    const ref = XLSX.utils.encode_cell({ r: 1, c });
    if (!ws[ref]) ws[ref] = { t: 's', v: '' };
    ws[ref].s = {
      font: { name: 'Calibri', sz: 10, italic: true, color: { rgb: '475569' } },
      fill: { fgColor: { rgb: 'F1F5F9' } },
      alignment: { horizontal: 'center', vertical: 'center' }
    };
  }

  // Styling Column Headers (Row 3, index 3)
  for (let c = 0; c <= 11; c++) {
    const ref = XLSX.utils.encode_cell({ r: 3, c });
    if (ws[ref]) {
      let bg = '193568'; // Institutional Navy
      if (c === 7) bg = '1E40AF'; // एकूण पदाधिकारी (distinct blue)
      else if (c === 10) bg = 'C2410C'; // एकूण सदस्य (distinct amber/orange)
      else if (c === 11) bg = '7C2D12'; // एकूण बेरीज (deep rust)

      ws[ref].s = {
        font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: bg } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: THIN_BORDER
      };
    }
  }

  // Styling Data Rows (Rows 4 to 4 + stats.length - 1)
  for (let i = 0; i < stats.length; i++) {
    const r = startRow + i;
    const isZebra = i % 2 === 1;
    const defaultBg = isZebra ? 'F8FAFC' : 'FFFFFF';

    for (let c = 0; c <= 11; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) ws[ref] = { t: 's', v: '' };

      const isNameCol = c === 1;
      let cellBg = defaultBg;
      let cellFont = { name: 'Calibri', sz: 10, color: { rgb: '1E293B' }, bold: false };

      if (c === 1) {
        // नावे लेफ्ट ओरिएंटेशन (Left-aligned district name)
        cellFont = { name: 'Calibri', sz: 10, color: { rgb: '0F172A' }, bold: true };
      } else if (c === 2 || c === 3 || c === 4) {
        // Vertically merged statewide / divisional summary columns
        cellBg = 'F8FAFC';
        cellFont = { name: 'Calibri', sz: 11.5, color: { rgb: '193568' }, bold: true };
      } else if (c === 7) {
        // एकूण पदाधिकारी (Part A summary highlight)
        cellBg = isZebra ? 'E0E7FF' : 'EFF6FF';
        cellFont = { name: 'Calibri', sz: 10, color: { rgb: '1E40AF' }, bold: true };
      } else if (c === 10) {
        // एकूण सदस्य (Part B summary highlight)
        cellBg = isZebra ? 'FFEDD5' : 'FFF7ED';
        cellFont = { name: 'Calibri', sz: 10, color: { rgb: 'C2410C' }, bold: true };
      } else if (c === 11) {
        // एकूण बेरीज (Grand Total highlight)
        cellBg = isZebra ? 'FEF08A' : 'FEF9C3';
        cellFont = { name: 'Calibri', sz: 10.5, color: { rgb: '0F172A' }, bold: true };
      }

      ws[ref].s = {
        font: cellFont,
        fill: { fgColor: { rgb: cellBg } },
        alignment: {
          horizontal: isNameCol ? 'left' : 'center', // अंक आडवे मध्यभागी, नावे लेफ्ट
          vertical: 'center'                          // अंक व नावे उभे मध्यभागी
        },
        border: THIN_BORDER
      };
    }
  }

  // Styling Bottom Grand Total Row (सर्व रकान्यांची उभी बेरीज)
  const lastR = startRow + stats.length;
  for (let c = 0; c <= 11; c++) {
    const ref = XLSX.utils.encode_cell({ r: lastR, c });
    if (!ws[ref]) continue;

    let cellBg = '0F172A'; // Dark slate
    let fontColor = 'FFFFFF';
    let fontSize = 10;

    if (c === 7) {
      cellBg = '1E3A8A';
      fontColor = '93C5FD';
      fontSize = 11;
    } else if (c === 10) {
      cellBg = '7C2D12';
      fontColor = 'FDBA74';
      fontSize = 11;
    } else if (c === 11) {
      cellBg = '0F172A';
      fontColor = 'FEF08A';
      fontSize = 11.5;
    }

    ws[ref].s = {
      font: { name: 'Calibri', sz: fontSize, bold: true, color: { rgb: fontColor } },
      fill: { fgColor: { rgb: cellBg } },
      alignment: {
        horizontal: c <= 1 ? 'left' : 'center', // Label left-aligned, all vertical sums centered
        vertical: 'center'
      },
      border: DOUBLE_BOTTOM_BORDER
    };
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'संघटना सद्यस्थिती');
  XLSX.writeFile(wb, `संघटना_सद्यस्थिती_अहवाल.xlsx`);
}

/**
 * 7. State IT Wing Registrations Excel Export
 */
export function exportItWingExcel(
  list: ItWingRegistration[],
  options: { filterLabel?: string; fileName?: string } = {}
) {
  const built = buildItWingExcelData(list, options.filterLabel);
  const data: (string | number)[][] = [
    built.titleRow,
    built.subRow,
    [],
    built.headerRow,
    ...built.rows,
  ];
  const lastColIdx = built.headerRow.length - 1;
  const ws = XLSX.utils.aoa_to_sheet(data);

  ws['!cols'] = [
    { wch: 7 },  // अ.क्र.
    { wch: 26 }, // पूर्ण नाव
    { wch: 16 }, // मोबाईल नंबर (WhatsApp)
    { wch: 18 }, // जिल्हा
    { wch: 24 }, // तालुका व केंद्राचे नाव
    { wch: 42 }, // तांत्रिक कौशल्ये
    { wch: 28 }, // विशेष तांत्रिक काम / लिंक
    { wch: 16 }, // फेसबुक फॉलोअर्स
    { wch: 16 }, // इंस्टाग्राम फॉलोअर्स
    { wch: 28 }, // व्हाट्सअप चॅनेल (नाव व फॉलोअर्स)
    { wch: 28 }, // युट्यूब चॅनेल (नाव व सबस्क्रायबर्स)
    { wch: 14 }, // लॅपटॉप / संगणक
    { wch: 14 }, // निःस्वार्थ सहमती
    { wch: 14 }, // नोंदणी दिनांक
  ];

  ws['!rows'] = [{ hpt: 28 }, { hpt: 20 }, { hpt: 6 }, { hpt: 32 }];
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: lastColIdx } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: lastColIdx } },
  ];

  for (let c = 0; c <= lastColIdx; c++) {
    const r0 = XLSX.utils.encode_cell({ r: 0, c });
    if (!ws[r0]) ws[r0] = { t: 's', v: '' };
    ws[r0].s = {
      font: { name: 'Calibri', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
      fill: { fgColor: { rgb: '193568' } },
      alignment: { horizontal: 'center', vertical: 'center' },
    };

    const r1 = XLSX.utils.encode_cell({ r: 1, c });
    if (!ws[r1]) ws[r1] = { t: 's', v: '' };
    ws[r1].s = {
      font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: '0F172A' } },
      fill: { fgColor: { rgb: 'EFF6FF' } },
      alignment: { horizontal: 'center', vertical: 'center' },
    };

    const r3 = XLSX.utils.encode_cell({ r: 3, c });
    if (ws[r3]) {
      ws[r3].s = {
        font: { name: 'Calibri', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '193568' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: THIN_BORDER,
      };
    }
  }

  const centeredCols = new Set([0, 2, 7, 8, 11, 12, 13]);
  const wrappedCols = new Set([5, 6, 9, 10]);
  for (let r = 4; r < data.length; r++) {
    const isZebra = r % 2 === 1;
    const bg = isZebra ? 'F8FAFC' : 'FFFFFF';
    ws['!rows'].push({ hpt: 30 });

    for (let c = 0; c <= lastColIdx; c++) {
      const ref = XLSX.utils.encode_cell({ r, c });
      if (!ws[ref]) continue;
      ws[ref].s = {
        font: { name: 'Calibri', sz: 10, color: { rgb: '1E293B' }, bold: c === 1 || c === 3 },
        fill: { fgColor: { rgb: bg } },
        alignment: {
          horizontal: centeredCols.has(c) ? 'center' : 'left',
          vertical: 'center',
          wrapText: wrappedCols.has(c),
        },
        border: THIN_BORDER,
      };
    }
  }

  ws['!pageSetup'] = {
    paperSize: 9,
    orientation: 'landscape',
    fitToWidth: 1,
    fitToHeight: 0,
  };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'राज्य आयटी टीम');
  const dateSlug = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, options.fileName || `महासंघ_राज्य_आयटी_विभाग_${dateSlug}.xlsx`);
}

