import { toEnglishDigits } from './formatters';

export const MARATHI_MONTHS = [
  'जानेवारी',
  'फेब्रुवारी',
  'मार्च',
  'एप्रिल',
  'मे',
  'जून',
  'जुलै',
  'ऑगस्ट',
  'सप्टेंबर',
  'ऑक्टोबर',
  'नोव्हेंबर',
  'डिसेंबर',
] as const;

export const MARATHI_DAYS = [
  'रविवार',
  'सोमवार',
  'मंगळवार',
  'बुधवार',
  'गुरुवार',
  'शुक्रवार',
  'शनिवार',
] as const;

export const WORK_TYPE_OPTIONS = [
  'नियोजित शाळा भेट',
  'आकस्मिक शाळा भेट',
  'केंद्रस्तरीय आढावा / बैठक',
  'प्रशासकीय व शालेय अभिलेख तपासणी',
  'अध्ययन स्तर व गुणवत्ता तपासणी',
] as const;

export interface KendraSetupProfile {
  kendraPramukhName: string;
  mobile: string;
  kendraName: string;
  taluka: string;
  district: string;
  panchayatSamiti: string;
  zillaParishad: string;
  schools: string[];
  updatedAt: string;
}

export interface DiarySessionEntry {
  school: string;
  text: string;
  workType: string;
  workText: string;
}

export interface DiaryDayRecord {
  daynum: number;
  dateLabel: string;
  dayName: string;
  isSunday: boolean;
  isHoliday: boolean;
  holidayReason: string;
  isSplit: boolean;
  plannedMorning: DiarySessionEntry;
  plannedAfternoon: DiarySessionEntry;
  actualOverridden: boolean;
  actualIsHoliday?: boolean;
  actualHolidayReason?: string;
  actualIsSplit?: boolean;
  actualMorning: DiarySessionEntry;
  actualAfternoon: DiarySessionEntry;
}

export interface StoredMonthDiary {
  year: number;
  monthIndex: number;
  monthName: string;
  updatedAt: string;
  records: DiaryDayRecord[];
}

export function cleanSchoolName(raw: unknown): string {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 140);
}

export function sanitizeSchoolsList(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const clean = cleanSchoolName(item);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 100) break;
  }
  return out;
}

export function parseBulkSchoolsText(rawText: string): string[] {
  const lines = String(rawText || '')
    .split(/\r?\n|,/)
    .map((line) => line.replace(/^\s*\d+[.)\-\s]+/, '').trim());
  return sanitizeSchoolsList(lines);
}

export function buildAllDropdownSchools(setup: Pick<KendraSetupProfile, 'schools' | 'kendraName' | 'taluka'>): string[] {
  const base = sanitizeSchoolsList(setup.schools);
  const extras: string[] = [];
  const cleanKendra = cleanSchoolName(setup.kendraName);
  const cleanTaluka = cleanSchoolName(setup.taluka);
  if (cleanKendra) {
    extras.push(`समूह साधन केंद्र ${cleanKendra}`);
  }
  if (cleanTaluka) {
    extras.push(`गटशिक्षणाधिकारी कार्यालय ${cleanTaluka}`);
  }
  return sanitizeSchoolsList([...base, ...extras]);
}

export function createEmptySessionEntry(defaultWork = ''): DiarySessionEntry {
  return {
    school: '',
    text: '',
    workType: defaultWork,
    workText: defaultWork,
  };
}

/**
 * Generates all calendar days of the month and auto-distributes the center's schools
 * sequentially across working days (skipping Sundays). Once all schools are allocated,
 * remaining working days are left open (`school: ''`) so the user can choose any school
 * from the dropdown. Planned values automatically populate Actual visits initially.
 */
export function buildInitialMonthDiary(
  year: number,
  monthIndex: number,
  schools: string[]
): DiaryDayRecord[] {
  const safeSchools = sanitizeSchoolsList(schools);
  const totalDays = new Date(year, monthIndex + 1, 0).getDate();
  const monthName = MARATHI_MONTHS[monthIndex] || '';
  const records: DiaryDayRecord[] = [];
  let workingDayIndex = 0;

  for (let day = 1; day <= totalDays; day++) {
    const dateObj = new Date(year, monthIndex, day);
    const dayIdx = dateObj.getDay();
    const dayName = MARATHI_DAYS[dayIdx] || '';
    const isSunday = dayIdx === 0;
    const dateLabel = `${day} ${monthName}`;

    if (isSunday) {
      records.push({
        daynum: day,
        dateLabel,
        dayName,
        isSunday: true,
        isHoliday: true,
        holidayReason: 'सार्वजनिक सुट्टी (रविवार)',
        isSplit: false,
        plannedMorning: createEmptySessionEntry(),
        plannedAfternoon: createEmptySessionEntry(),
        actualOverridden: false,
        actualMorning: createEmptySessionEntry(),
        actualAfternoon: createEmptySessionEntry(),
      });
      continue;
    }

    const autoSchool = workingDayIndex < safeSchools.length ? safeSchools[workingDayIndex] : '';
    workingDayIndex += 1;

    const plannedMorning: DiarySessionEntry = autoSchool
      ? {
          school: autoSchool,
          text: autoSchool,
          workType: 'नियोजित शाळा भेट',
          workText: 'नियोजित शाळा भेट',
        }
      : createEmptySessionEntry();

    records.push({
      daynum: day,
      dateLabel,
      dayName,
      isSunday: false,
      isHoliday: false,
      holidayReason: '',
      isSplit: false,
      plannedMorning,
      plannedAfternoon: createEmptySessionEntry(),
      actualOverridden: false,
      actualMorning: { ...plannedMorning },
      actualAfternoon: createEmptySessionEntry(),
    });
  }

  return records;
}

/**
 * Re-applies sequential school distribution across non-holiday working days
 * while preserving user-marked holidays and customized actual entries.
 */
export function redistributePlannedSchools(
  records: DiaryDayRecord[],
  schools: string[]
): DiaryDayRecord[] {
  const safeSchools = sanitizeSchoolsList(schools);
  let workingDayIndex = 0;

  return records.map((rec) => {
    if (rec.isSunday || rec.isHoliday) {
      return rec;
    }

    const autoSchool = workingDayIndex < safeSchools.length ? safeSchools[workingDayIndex] : '';
    workingDayIndex += 1;

    const nextPlannedMorning: DiarySessionEntry = autoSchool
      ? {
          school: autoSchool,
          text: autoSchool,
          workType: rec.plannedMorning.workType || 'नियोजित शाळा भेट',
          workText: rec.plannedMorning.workText || 'नियोजित शाळा भेट',
        }
      : {
          ...rec.plannedMorning,
          school: '',
          text: '',
        };

    return {
      ...rec,
      plannedMorning: nextPlannedMorning,
      ...(rec.actualOverridden
        ? {}
        : {
            actualMorning: { ...nextPlannedMorning },
          }),
    };
  });
}

export interface EffectiveActualView {
  isHoliday: boolean;
  holidayReason: string;
  isSplit: boolean;
  morning: DiarySessionEntry;
  afternoon: DiarySessionEntry;
}

export function resolveEffectiveActualForDay(rec: DiaryDayRecord): EffectiveActualView {
  if (!rec.actualOverridden) {
    return {
      isHoliday: rec.isHoliday,
      holidayReason: rec.holidayReason,
      isSplit: rec.isSplit,
      morning: rec.plannedMorning,
      afternoon: rec.plannedAfternoon,
    };
  }
  return {
    isHoliday: rec.actualIsHoliday ?? rec.isHoliday,
    holidayReason: rec.actualHolidayReason ?? rec.holidayReason,
    isSplit: rec.actualIsSplit ?? rec.isSplit,
    morning: rec.actualMorning,
    afternoon: rec.actualAfternoon,
  };
}

export function updatePlannedDayRecord(
  rec: DiaryDayRecord,
  updater: (prev: DiaryDayRecord) => DiaryDayRecord
): DiaryDayRecord {
  const next = updater(rec);
  if (next.actualOverridden) {
    return next;
  }
  // Sync Planned changes directly into Actual when Actual hasn't been customized yet
  return {
    ...next,
    actualIsHoliday: next.isHoliday,
    actualHolidayReason: next.holidayReason,
    actualIsSplit: next.isSplit,
    actualMorning: { ...next.plannedMorning },
    actualAfternoon: { ...next.plannedAfternoon },
  };
}

export function updateActualDayRecord(
  rec: DiaryDayRecord,
  updater: (currentEffective: EffectiveActualView) => EffectiveActualView
): DiaryDayRecord {
  const baseEffective = resolveEffectiveActualForDay(rec);
  const nextActual = updater(baseEffective);
  return {
    ...rec,
    actualOverridden: true,
    actualIsHoliday: nextActual.isHoliday,
    actualHolidayReason: nextActual.holidayReason,
    actualIsSplit: nextActual.isSplit,
    actualMorning: { ...nextActual.morning },
    actualAfternoon: { ...nextActual.afternoon },
  };
}

export function resetActualDayToPlanned(rec: DiaryDayRecord): DiaryDayRecord {
  return {
    ...rec,
    actualOverridden: false,
    actualIsHoliday: rec.isHoliday,
    actualHolidayReason: rec.holidayReason,
    actualIsSplit: rec.isSplit,
    actualMorning: { ...rec.plannedMorning },
    actualAfternoon: { ...rec.plannedAfternoon },
  };
}

function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildDiaryCsvExport(
  setup: KendraSetupProfile,
  year: number,
  monthIndex: number,
  records: DiaryDayRecord[]
): string {
  const monthName = MARATHI_MONTHS[monthIndex] || '';
  const lines: string[] = [];
  lines.push(escapeCsvCell(`समूह साधन केंद्र समन्वयक मासिक दैनंदिनी — ${setup.kendraName}`));
  lines.push(
    escapeCsvCell(
      `केंद्रप्रमुख: ${setup.kendraPramukhName} | मोबाईल: ${toEnglishDigits(setup.mobile)} | केंद्र: ${setup.kendraName} | पंचायत समिती: ${setup.panchayatSamiti} | तालुका: ${setup.taluka} | जिल्हा: ${setup.district} | जिल्हा परिषद: ${setup.zillaParishad} | माहे: ${monthName} ${year}`
    )
  );
  lines.push('');
  lines.push('दिनांक व वार,सत्र,नियोजित भेट,नियोजित कामाचे स्वरूप,प्रत्यक्ष भेट,प्रत्यक्ष कामाचे स्वरूप');

  for (const rec of records) {
    const dateCell = `${rec.dateLabel} (${rec.dayName})`;
    const effActual = resolveEffectiveActualForDay(rec);

    if (rec.isHoliday && effActual.isHoliday) {
      const reason = rec.holidayReason || 'सुट्टी';
      const aReason = effActual.holidayReason || reason;
      lines.push(
        [
          escapeCsvCell(dateCell),
          escapeCsvCell('सुट्टी'),
          escapeCsvCell(reason),
          escapeCsvCell(reason),
          escapeCsvCell(aReason),
          escapeCsvCell(aReason),
        ].join(',')
      );
      continue;
    }

    const pMorningText = rec.isHoliday ? rec.holidayReason : rec.plannedMorning.text || rec.plannedMorning.school;
    const pMorningWork = rec.isHoliday ? 'सुट्टी' : rec.plannedMorning.workText || rec.plannedMorning.workType;
    const aMorningText = effActual.isHoliday ? effActual.holidayReason : effActual.morning.text || effActual.morning.school;
    const aMorningWork = effActual.isHoliday ? 'सुट्टी' : effActual.morning.workText || effActual.morning.workType;

    const showSplit = rec.isSplit || effActual.isSplit;
    lines.push(
      [
        escapeCsvCell(dateCell),
        escapeCsvCell(showSplit ? 'सकाळ सत्र' : 'पूर्ण दिवस'),
        escapeCsvCell(pMorningText),
        escapeCsvCell(pMorningWork),
        escapeCsvCell(aMorningText),
        escapeCsvCell(aMorningWork),
      ].join(',')
    );

    if (showSplit) {
      const pAfterText = rec.isSplit ? rec.plannedAfternoon.text || rec.plannedAfternoon.school : '';
      const pAfterWork = rec.isSplit ? rec.plannedAfternoon.workText || rec.plannedAfternoon.workType : '';
      const aAfterText = effActual.isSplit ? effActual.afternoon.text || effActual.afternoon.school : '';
      const aAfterWork = effActual.isSplit ? effActual.afternoon.workText || effActual.afternoon.workType : '';
      lines.push(
        [
          escapeCsvCell(dateCell),
          escapeCsvCell('दुपार सत्र'),
          escapeCsvCell(pAfterText),
          escapeCsvCell(pAfterWork),
          escapeCsvCell(aAfterText),
          escapeCsvCell(aAfterWork),
        ].join(',')
      );
    }
  }

  return '\uFEFF' + lines.join('\n');
}

/**
 * Formats an administrative body label (e.g. Panchayat Samiti or Zilla Parishad)
 * alongside its parent taluka/district without repeating the same name twice.
 */
export function formatAdminBodyWithParent(primaryRaw: unknown, parentRaw: unknown): string {
  const primary = toEnglishDigits(String(primaryRaw ?? '')).replace(/\s+/g, ' ').trim();
  const parent = toEnglishDigits(String(parentRaw ?? '')).replace(/\s+/g, ' ').trim();
  if (!primary && !parent) return '-';
  if (!primary) return parent;
  if (!parent) return primary;

  if (primary.toLowerCase().includes(parent.toLowerCase())) {
    return primary;
  }
  return `${primary} (${parent})`;
}

