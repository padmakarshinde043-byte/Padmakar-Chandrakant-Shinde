import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  Cloud,
  Download,
  Edit3,
  FileDown,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import {
  getKendraDiaryStorageKey,
  getKendraSetupStorageKey,
  MemberPortalProfile,
} from '../utils/memberAuth';
import {
  buildAllDropdownSchools,
  buildDiaryCsvExport,
  buildInitialMonthDiary,
  DiaryDayRecord,
  DiarySessionEntry,
  formatAdminBodyWithParent,
  KendraSetupProfile,
  MARATHI_MONTHS,
  redistributePlannedSchools,
  resetActualDayToPlanned,
  resolveEffectiveActualForDay,
  sanitizeSchoolsList,
  StoredMonthDiary,
  updateActualDayRecord,
  updatePlannedDayRecord,
  WORK_TYPE_OPTIONS,
} from '../utils/kendraDiary';
import { toEnglishDigits } from '../utils/formatters';
import { generateKendraDiaryPdf } from '../utils/kendraDiaryPdf';
import {
  saveCloudKendraDiary,
  saveCloudKendraSetup,
} from '../utils/kendraSyncClient';

interface KendraDainandiniFormProps {
  member: MemberPortalProfile;
  setup: KendraSetupProfile;
  onEditSetup: () => void;
  onSetupRestored: (nextSetup: KendraSetupProfile) => void;
  onRefreshSync?: () => Promise<KendraSetupProfile | null>;
  isSyncing?: boolean;
}

type ActiveDiaryTab = 'planned' | 'actual';

const YEAR_OPTIONS = [2024, 2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032];

export const KendraDainandiniForm: React.FC<KendraDainandiniFormProps> = ({
  member,
  setup,
  onEditSetup,
  onSetupRestored,
  onRefreshSync,
  isSyncing = false,
}) => {
  const now = useMemo(() => new Date(), []);
  const [selectedMonth, setSelectedMonth] = useState<number>(() => now.getMonth());
  const [selectedYear, setSelectedYear] = useState<number>(() => {
    const y = now.getFullYear();
    return y >= 2024 && y <= 2032 ? y : 2026;
  });
  const [activeTab, setActiveTab] = useState<ActiveDiaryTab>('planned');

  const [records, setRecords] = useState<DiaryDayRecord[]>(() =>
    loadOrCreateMonthRecords(member.phone, selectedYear, selectedMonth, setup.schools)
  );
  const [saveToast, setSaveToast] = useState<string>('');
  const [actionNotice, setActionNotice] = useState<string>('');
  const [cloudState, setCloudState] = useState<'idle' | 'syncing' | 'synced' | 'offline'>('idle');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [pdfProgressText, setPdfProgressText] = useState<string>('');
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showSaveConfirmation = (msg: string, durationMs = 3800) => {
    setSaveToast(msg);
    if (typeof window !== 'undefined') {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setSaveToast('');
        toastTimerRef.current = null;
      }, durationMs);
    }
  };

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const dropdownSchools = useMemo(() => buildAllDropdownSchools(setup), [setup]);

  const buildPayload = (nextRecords: DiaryDayRecord[]): StoredMonthDiary => ({
    year: selectedYear,
    monthIndex: selectedMonth,
    monthName: MARATHI_MONTHS[selectedMonth] || '',
    updatedAt: new Date().toISOString(),
    records: nextRecords,
  });

  // Load month records instantly from localStorage (zero automatic DB hits on mount/month change)
  useEffect(() => {
    const localStored = readStoredMonthDiary(member.phone, selectedYear, selectedMonth);
    setRecords(
      localStored
        ? localStored.records
        : buildInitialMonthDiary(selectedYear, selectedMonth, setup.schools)
    );
  }, [member.phone, selectedYear, selectedMonth]);

  // Save edits instantly to localStorage; push to cloud DB when user clicks "Save"
  const persistMonthRecords = async (
    nextRecords: DiaryDayRecord[],
    showFlash = false,
    syncToCloud = false
  ) => {
    setRecords(nextRecords);
    const payload = buildPayload(nextRecords);
    let localSavedOk = false;

    if (typeof window !== 'undefined') {
      try {
        const key = getKendraDiaryStorageKey(member.phone, selectedYear, selectedMonth);
        window.localStorage.setItem(key, JSON.stringify(payload));
        localSavedOk = true;
      } catch {
        setActionNotice('ब्राऊझर स्टोरेज भरले असल्यास कृपया बॅकअप डाऊनलोड करून घ्या.');
      }

      if (syncToCloud) {
        setIsSaving(true);
        setCloudState('syncing');
        try {
          const res = await saveCloudKendraDiary(payload);
          if (res.ok) {
            setCloudState('synced');
            if (showFlash) {
              showSaveConfirmation('डेटा यशस्वीरीत्या Save झाला! (क्लाउड व डिव्हाइसवर सुरक्षित)');
            }
          } else {
            setCloudState('offline');
            if (showFlash && localSavedOk) {
              showSaveConfirmation('डेटा डिव्हाइसवर यशस्वीरीत्या Save झाला! (ऑफलाइन)');
            }
          }
        } finally {
          setIsSaving(false);
        }
      } else if (showFlash && localSavedOk) {
        showSaveConfirmation('बदल यशस्वीरीत्या Save केले!');
      }
    }
  };

  const handleRefreshButtonClick = async () => {
    if (!onRefreshSync) return;
    const latestSetup = await onRefreshSync();
    const effectiveSchools = latestSetup?.schools || setup.schools;
    const localStored = readStoredMonthDiary(member.phone, selectedYear, selectedMonth);
    setRecords(
      localStored
        ? localStored.records
        : buildInitialMonthDiary(selectedYear, selectedMonth, effectiveSchools)
    );
    showSaveConfirmation('शाळांची नावे व दैनंदिनी रिफ्रेश झाली!', 3000);
  };

  const handlePlannedDayUpdate = (
    daynum: number,
    updater: (prev: DiaryDayRecord) => DiaryDayRecord
  ) => {
    const next = records.map((rec) =>
      rec.daynum === daynum ? updatePlannedDayRecord(rec, updater) : rec
    );
    persistMonthRecords(next);
  };

  const handleActualDayUpdate = (
    daynum: number,
    updater: (prev: ReturnType<typeof resolveEffectiveActualForDay>) => ReturnType<typeof resolveEffectiveActualForDay>
  ) => {
    const next = records.map((rec) =>
      rec.daynum === daynum ? updateActualDayRecord(rec, updater) : rec
    );
    persistMonthRecords(next);
  };

  const handleResetActualToPlanned = (daynum: number) => {
    const next = records.map((rec) => (rec.daynum === daynum ? resetActualDayToPlanned(rec) : rec));
    void persistMonthRecords(next, true, false);
  };

  const handleRedistributeSchools = () => {
    const next = redistributePlannedSchools(records, setup.schools);
    void persistMonthRecords(next, false, false);
    setActionNotice(
      `केंद्रातील ${setup.schools.length} शाळा रविवार व सुट्ट्या सोडून नियोजित भेटीत क्रमाने भरल्या आहेत. सर्व्हरवर सेव्ह करण्यासाठी 'Save' बटण दाबा.`
    );
    window.setTimeout(() => setActionNotice(''), 4500);
  };

  const handleExportCsv = () => {
    const csv = buildDiaryCsvExport(setup, selectedYear, selectedMonth, records);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const monthName = MARATHI_MONTHS[selectedMonth] || String(selectedMonth + 1);
    a.href = url;
    a.download = `Kendra_Dainandini_${setup.kendraName || 'Center'}_${monthName}_${selectedYear}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDownloadJsonBackup = () => {
    if (typeof window === 'undefined') return;
    const months: Record<string, StoredMonthDiary> = {};
    const prefix = `mahasangh_kendra_diary_v1_${member.phone}_`;
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        try {
          const raw = window.localStorage.getItem(k);
          if (raw) months[k] = JSON.parse(raw) as StoredMonthDiary;
        } catch {
          // Skip invalid entries
        }
      }
    }
    const backup = {
      app: 'MahasanghKendraDainandiniBackup',
      version: 1,
      exportedAt: new Date().toISOString(),
      phone: member.phone,
      setup,
      months,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Dainandini_Backup_${member.phone}_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSaveToast('संपूर्ण बॅकअप फाईल डाऊनलोड झाली!');
    window.setTimeout(() => setSaveToast(''), 2500);
  };

  const handleRestoreJsonBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as {
        app?: string;
        setup?: KendraSetupProfile;
        months?: Record<string, StoredMonthDiary>;
      };
      if (parsed?.app !== 'MahasanghKendraDainandiniBackup' || !parsed.setup) {
        setActionNotice('अवैध बॅकअप फाईल! कृपया या पोर्टलवरून डाऊनलोड केलेली .json फाईल निवडा.');
        return;
      }

      const cleanSetup: KendraSetupProfile = {
        ...parsed.setup,
        schools: sanitizeSchoolsList(parsed.setup.schools || []),
        updatedAt: new Date().toISOString(),
      };
      window.localStorage.setItem(getKendraSetupStorageKey(member.phone), JSON.stringify(cleanSetup));
      onSetupRestored(cleanSetup);
      await saveCloudKendraSetup(cleanSetup);

      if (parsed.months && typeof parsed.months === 'object') {
        for (const [, val] of Object.entries(parsed.months)) {
          if (val && typeof val.year === 'number' && typeof val.monthIndex === 'number' && Array.isArray(val.records)) {
            const stamped = { ...val, updatedAt: new Date().toISOString() };
            const targetKey = getKendraDiaryStorageKey(member.phone, val.year, val.monthIndex);
            window.localStorage.setItem(targetKey, JSON.stringify(stamped));
            await saveCloudKendraDiary(stamped);
          }
        }
      }

      setRecords(
        loadOrCreateMonthRecords(member.phone, selectedYear, selectedMonth, cleanSetup.schools)
      );
      setCloudState('synced');
      setSaveToast('बॅकअप यशस्वीरीत्या रिस्टोअर आणि क्लाउडवर सिंक केला!');
      window.setTimeout(() => setSaveToast(''), 3000);
    } catch {
      setActionNotice('बॅकअप फाईल वाचताना त्रुटी आली.');
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const overriddenCount = useMemo(
    () => records.filter((r) => r.actualOverridden).length,
    [records]
  );

  const monthName = MARATHI_MONTHS[selectedMonth] || '';
  const page1Days = useMemo(() => records.slice(0, 16), [records]);
  const page2Days = useMemo(() => records.slice(16), [records]);

  const handleDownloadPdf = async () => {
    if (isGeneratingPdf) return;
    void persistMonthRecords(records, false, false);
    setIsGeneratingPdf(true);
    setActionNotice('');
    setPdfProgressText('4 पानांची Black & White PDF तयार होत आहे...');
    try {
      await generateKendraDiaryPdf({
        setup,
        year: selectedYear,
        monthIndex: selectedMonth,
        records,
        onProgress: (label) => setPdfProgressText(label),
      });
      setSaveToast('4 पानांची B&W PDF डाऊनलोड झाली!');
      window.setTimeout(() => setSaveToast(''), 3000);
    } catch (err: any) {
      setActionNotice(
        'PDF तयार करताना तांत्रिक अडचण आली: ' + (err?.message || 'कृपया पुन्हा प्रयत्न करा.')
      );
    } finally {
      setIsGeneratingPdf(false);
      setPdfProgressText('');
    }
  };

  return (
    <div className="space-y-4">
      {/* Interactive Screen UI (.no-print) */}
      <div className="no-print bg-white rounded-2xl border border-slate-300 shadow-md overflow-hidden">
        {/* Top Heading matching reference HTML */}
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b-2 border-[#0369a1] bg-white flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#075985]">
              समूह साधन केंद्र समन्वयक मासिक दैनंदिनी
            </h2>
            <p className="text-xs text-slate-500 font-semibold">
              केंद्र: {setup.kendraName} · माहे {monthName} {selectedYear}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(cloudState === 'syncing' || isSyncing) && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50 text-[#0369a1] text-xs font-bold border border-sky-200">
                <RefreshCw className="w-3 h-3 animate-spin" />
                <span>सिंक होत आहे...</span>
              </span>
            )}
            {cloudState === 'synced' && !saveToast && !isSyncing && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                <Cloud className="w-3.5 h-3.5" />
                <span>क्लाउड सिंक ✓</span>
              </span>
            )}
            {saveToast && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold border border-emerald-300">
                <Check className="w-3.5 h-3.5" />
                <span>{saveToast}</span>
              </span>
            )}
            {onRefreshSync && (
              <button
                type="button"
                onClick={() => void handleRefreshButtonClick()}
                disabled={isSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-60 text-emerald-800 border border-emerald-300 text-xs sm:text-sm font-extrabold cursor-pointer transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>शाळांची नावे रिफ्रेश करा</span>
              </button>
            )}
            <button
              type="button"
              onClick={onEditSetup}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0369a1] border border-sky-200 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>केंद्र व शाळा यादी बदला ({setup.schools.length})</span>
            </button>
          </div>
        </div>

        {/* Header Info Bar (matching user's .header-wrapper layout) */}
        <div className="p-3 sm:px-5 sm:py-3.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs sm:text-sm">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-extrabold text-[#075985] min-w-[96px]">महिना व वर्ष:</span>
              <div className="inline-flex items-center gap-1.5 bg-[#e0f2fe] border border-[#0369a1] rounded-md px-2 py-0.5">
                <Calendar className="w-3.5 h-3.5 text-[#075985]" />
                <select
                  aria-label="महिना निवडा"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="bg-transparent text-[#075985] font-extrabold outline-hidden cursor-pointer text-xs sm:text-sm"
                >
                  {MARATHI_MONTHS.map((m, idx) => (
                    <option key={m} value={idx}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="inline-flex items-center bg-[#e0f2fe] border border-[#0369a1] rounded-md px-2 py-0.5">
                <select
                  aria-label="वर्ष निवडा"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="bg-transparent text-[#075985] font-extrabold outline-hidden cursor-pointer text-xs sm:text-sm"
                >
                  {YEAR_OPTIONS.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-extrabold text-[#075985] min-w-[96px]">केंद्राचे नाव:</span>
              <span className="font-bold text-slate-800">{setup.kendraName}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-extrabold text-[#075985] min-w-[96px]">पंचायत समिती:</span>
              <span className="font-bold text-slate-800">{setup.panchayatSamiti}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-extrabold text-[#075985] min-w-[96px]">तालुका:</span>
              <span className="font-bold text-slate-800">{setup.taluka}</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-extrabold text-[#075985] min-w-[96px]">केंद्रप्रमुख:</span>
              <span className="font-bold text-slate-900">{setup.kendraPramukhName}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-extrabold text-[#075985] min-w-[96px]">मोबाईल क्र.:</span>
              <span className="font-mono font-bold text-slate-800">
                {toEnglishDigits(setup.mobile)}
              </span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-extrabold text-[#075985] min-w-[96px]">जिल्हा:</span>
              <span className="font-bold text-slate-800">{setup.district}</span>
            </div>
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-extrabold text-[#075985] min-w-[96px]">जिल्हा परिषद:</span>
              <span className="font-bold text-slate-800">{setup.zillaParishad}</span>
            </div>
          </div>
        </div>

        {/* Two Top Tabs: 1. नियोजित शाळा भेटी & 2. प्रत्यक्ष शाळा भेटी */}
        <div className="px-3 sm:px-5 pt-3 bg-slate-100/70 border-b border-slate-200">
          <div className="grid grid-cols-2 gap-2 sm:flex sm:gap-3" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'planned'}
              onClick={() => setActiveTab('planned')}
              className={`px-4 py-2.5 rounded-t-xl font-extrabold text-xs sm:text-sm border-t-2 border-x transition-all cursor-pointer flex items-center justify-center gap-2 ${
                activeTab === 'planned'
                  ? 'bg-white text-[#075985] border-[#0369a1] border-t-4 shadow-2xs -mb-px'
                  : 'bg-slate-200/70 text-slate-600 border-slate-300 hover:bg-white/60'
              }`}
            >
              <span>1. नियोजित शाळा भेटी</span>
              <span className="hidden sm:inline text-[11px] px-2 py-0.5 rounded-full bg-sky-100 text-[#0369a1]">
                पृष्ठ 1-2
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'actual'}
              onClick={() => setActiveTab('actual')}
              className={`px-4 py-2.5 rounded-t-xl font-extrabold text-xs sm:text-sm border-t-2 border-x transition-all cursor-pointer flex items-center justify-center gap-2 ${
                activeTab === 'actual'
                  ? 'bg-white text-emerald-800 border-emerald-600 border-t-4 shadow-2xs -mb-px'
                  : 'bg-slate-200/70 text-slate-600 border-slate-300 hover:bg-white/60'
              }`}
            >
              <span>2. प्रत्यक्ष शाळा भेटी</span>
              {overriddenCount > 0 ? (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {overriddenCount} बदल
                </span>
              ) : (
                <span className="hidden sm:inline text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  पृष्ठ 3-4
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Contextual Sync Banner & Action Buttons Bar */}
        <div className="px-4 sm:px-5 py-3 bg-white border-b border-slate-200 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-sky-50/60 border border-sky-200/80 rounded-lg px-3 py-2">
            <span>
              {activeTab === 'planned' ? (
                <>
                  <strong>नियोजित शाळा भेटी:</strong> केंद्रातील सर्व {setup.schools.length} शाळा रविवार सोडून कामकाजाच्या दिवसांत क्रमाने भरल्या आहेत. येथे केलेले बदल प्रत्यक्ष भेटीतही आपोआप दिसतील (जर प्रत्यक्ष भेट स्वतंत्र बदलली नसेल तर).
                </>
              ) : (
                <>
                  <strong>प्रत्यक्ष शाळा भेटी:</strong> नियोजित भेटीतील माहिती येथे आपोआप आली आहे. ज्या दिवशी प्रत्यक्ष भेट वेगळी असेल, त्या दिवशी येथे बदल केल्यास फक्त <strong>प्रत्यक्ष भेट</strong> स्वतंत्र जतन होईल.
                </>
              )}
            </span>
          </div>

          {saveToast && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border-2 border-emerald-400 text-emerald-900 text-xs sm:text-sm font-extrabold shadow-2xs"
            >
              <Check className="w-4 h-4 shrink-0 text-emerald-700" />
              <span>{saveToast}</span>
            </div>
          )}

          {actionNotice && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-700" />
              <span>{actionNotice}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void persistMonthRecords(records, true, true)}
                disabled={isSaving}
                className="inline-flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-70 text-white font-black text-sm sm:text-base tracking-wide cursor-pointer shadow-md ring-2 ring-emerald-300/70 transition-all"
              >
                {isSaving ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : (
                  <Save className="w-5 h-5" />
                )}
                <span>{isSaving ? 'Saving...' : 'Save'}</span>
              </button>

              {activeTab === 'planned' && (
                <button
                  type="button"
                  onClick={handleRedistributeSchools}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-xs sm:text-sm cursor-pointer shadow-2xs"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>शाळा क्रम पुन्हा भरा</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isGeneratingPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0b1e36] hover:bg-slate-800 disabled:opacity-70 text-white font-extrabold text-xs sm:text-sm cursor-pointer shadow-2xs"
              >
                <FileDown className="w-4 h-4" />
                <span>
                  {isGeneratingPdf
                    ? pdfProgressText || '4 पानांची PDF तयार होत आहे...'
                    : '4 पानांची PDF डाऊनलोड करा (B&W)'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16a34a] hover:bg-[#15803d] text-white font-extrabold text-xs sm:text-sm cursor-pointer shadow-2xs"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel (CSV)</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadJsonBackup}
                title="तुमची सर्व माहिती मोबाईलमध्ये फाइल स्वरूपात सुरक्षित ठेवा"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>बॅकअप घ्या</span>
              </button>
              <button
                type="button"
                onClick={() => restoreInputRef.current?.click()}
                title="जुन्या बॅकअप फाईलमधून दैनंदिनी परत आणा"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>रिस्टोअर करा</span>
              </button>
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreJsonBackup}
                className="hidden"
              />
            </div>
          </div>
        </div>

        {/* Diary Table (Desktop Table + Responsive Mobile Cards) */}
        <div className="p-2 sm:p-4 overflow-x-auto">
          <table className="w-full border-collapse text-xs sm:text-sm block md:table">
            <thead className="hidden md:table-header-group">
              <tr
                className={`text-white ${
                  activeTab === 'planned' ? 'bg-[#0369a1]' : 'bg-emerald-700'
                }`}
              >
                <th className="border border-slate-300 p-2 w-[17%] text-center font-extrabold">
                  दिनांक व वार
                </th>
                <th className="border border-slate-300 p-2 w-[45%] text-center font-extrabold">
                  {activeTab === 'planned'
                    ? 'नियोजित शाळा भेट / ठिकाण'
                    : 'प्रत्यक्ष शाळा भेट / ठिकाण'}
                </th>
                <th className="border border-slate-300 p-2 w-[38%] text-center font-extrabold">
                  {activeTab === 'planned'
                    ? 'नियोजित कामाचे स्वरूप'
                    : 'प्रत्यक्ष कामाचे स्वरूप'}
                </th>
              </tr>
            </thead>
            <tbody className="block md:table-row-group space-y-3 md:space-y-0">
              {records.map((rec) => {
                const effActual = resolveEffectiveActualForDay(rec);
                const viewIsHoliday = activeTab === 'planned' ? rec.isHoliday : effActual.isHoliday;
                const viewHolidayReason =
                  activeTab === 'planned' ? rec.holidayReason : effActual.holidayReason;
                const viewIsSplit = activeTab === 'planned' ? rec.isSplit : effActual.isSplit;
                const viewMorning =
                  activeTab === 'planned' ? rec.plannedMorning : effActual.morning;
                const viewAfternoon =
                  activeTab === 'planned' ? rec.plannedAfternoon : effActual.afternoon;

                const toggleHoliday = (nextHoliday: boolean) => {
                  if (activeTab === 'planned') {
                    handlePlannedDayUpdate(rec.daynum, (prev) => ({
                      ...prev,
                      isHoliday: nextHoliday,
                      holidayReason: nextHoliday
                        ? prev.holidayReason || (prev.isSunday ? 'सार्वजनिक सुट्टी (रविवार)' : 'सार्वजनिक सुट्टी')
                        : '',
                    }));
                  } else {
                    handleActualDayUpdate(rec.daynum, (prev) => ({
                      ...prev,
                      isHoliday: nextHoliday,
                      holidayReason: nextHoliday
                        ? prev.holidayReason || (rec.isSunday ? 'सार्वजनिक सुट्टी (रविवार)' : 'सार्वजनिक सुट्टी')
                        : '',
                    }));
                  }
                };

                const updateHolidayReason = (reason: string) => {
                  if (activeTab === 'planned') {
                    handlePlannedDayUpdate(rec.daynum, (prev) => ({
                      ...prev,
                      holidayReason: reason,
                    }));
                  } else {
                    handleActualDayUpdate(rec.daynum, (prev) => ({
                      ...prev,
                      holidayReason: reason,
                    }));
                  }
                };

                const toggleSplit = (isSplit: boolean) => {
                  if (activeTab === 'planned') {
                    handlePlannedDayUpdate(rec.daynum, (prev) => ({
                      ...prev,
                      isSplit,
                    }));
                  } else {
                    handleActualDayUpdate(rec.daynum, (prev) => ({
                      ...prev,
                      isSplit,
                    }));
                  }
                };

                const updateSession = (
                  slot: 'morning' | 'afternoon',
                  patch: Partial<DiarySessionEntry>
                ) => {
                  if (activeTab === 'planned') {
                    handlePlannedDayUpdate(rec.daynum, (prev) => ({
                      ...prev,
                      [slot === 'morning' ? 'plannedMorning' : 'plannedAfternoon']: {
                        ...(slot === 'morning' ? prev.plannedMorning : prev.plannedAfternoon),
                        ...patch,
                      },
                    }));
                  } else {
                    handleActualDayUpdate(rec.daynum, (prev) => ({
                      ...prev,
                      [slot]: {
                        ...prev[slot],
                        ...patch,
                      },
                    }));
                  }
                };

                if (viewIsHoliday) {
                  return (
                    <tr
                      key={rec.daynum}
                      className="block md:table-row bg-red-50/90 border border-red-200 md:border-slate-300 rounded-xl md:rounded-none overflow-hidden"
                    >
                      <td className="block md:table-cell md:border md:border-slate-300 p-2.5 text-center align-middle bg-red-100/60 md:bg-transparent">
                        <div className="font-extrabold text-slate-900">
                          {rec.dateLabel} ({rec.dayName})
                        </div>
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-extrabold">
                          {rec.isSunday ? 'रविवार सुट्टी' : 'सुट्टी'}
                        </span>
                        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleHoliday(false)}
                            className="px-2 py-0.5 rounded border border-red-300 bg-white hover:bg-red-50 text-red-700 text-[11px] font-bold cursor-pointer"
                          >
                            सुट्टी रद्द करा
                          </button>
                          {activeTab === 'actual' && rec.actualOverridden && (
                            <button
                              type="button"
                              onClick={() => handleResetActualToPlanned(rec.daynum)}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px] font-bold cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>नियोजितप्रमाणे</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td
                        colSpan={2}
                        className="block md:table-cell md:border md:border-slate-300 p-2.5 align-middle"
                      >
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                          <span className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-extrabold shrink-0">
                            सुट्टीचे कारण:
                          </span>
                          <input
                            type="text"
                            value={viewHolidayReason}
                            onChange={(e) => updateHolidayReason(e.target.value)}
                            placeholder="सुट्टीचे कारण लिहा..."
                            className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-red-300 bg-white text-xs sm:text-sm font-semibold outline-hidden"
                          />
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={rec.daynum}
                    className={`block md:table-row border border-slate-300 rounded-xl md:rounded-none overflow-hidden ${
                      rec.daynum % 2 === 0 ? 'bg-slate-50/50' : 'bg-white'
                    }`}
                  >
                    {/* Date & Day Cell */}
                    <td className="block md:table-cell md:border md:border-slate-300 p-2.5 text-center align-top bg-slate-100/80 md:bg-transparent">
                      <div className="font-extrabold text-[#0b1e36] text-sm">
                        {rec.dateLabel}
                      </div>
                      <div className="text-xs font-bold text-slate-600">({rec.dayName})</div>

                      {/* Full Day vs Morning/Afternoon Radio */}
                      <div className="mt-2 flex items-center justify-center gap-2 text-[11px] font-bold bg-slate-200/70 rounded-md p-1">
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name={`mode-${activeTab}-${rec.daynum}`}
                            checked={!viewIsSplit}
                            onChange={() => toggleSplit(false)}
                          />
                          <span>पूर्ण</span>
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            name={`mode-${activeTab}-${rec.daynum}`}
                            checked={viewIsSplit}
                            onChange={() => toggleSplit(true)}
                          />
                          <span>सकाळ/दुपार</span>
                        </label>
                      </div>

                      <label className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-red-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={false}
                          onChange={() => toggleHoliday(true)}
                        />
                        <span>सुट्टी घोषित</span>
                      </label>

                      {activeTab === 'actual' && rec.actualOverridden && (
                        <div className="mt-1.5 flex flex-col items-center gap-1">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                            स्वतंत्र बदललेले
                          </span>
                          <button
                            type="button"
                            onClick={() => handleResetActualToPlanned(rec.daynum)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[10px] font-bold cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>नियोजितप्रमाणे करा</span>
                          </button>
                        </div>
                      )}
                    </td>

                    {/* School Visit Column */}
                    <td className="block md:table-cell md:border md:border-slate-300 p-2 align-top space-y-2">
                      <SessionSchoolEditor
                        label={viewIsSplit ? 'सकाळ सत्र शाळा / ठिकाण' : undefined}
                        entry={viewMorning}
                        schools={dropdownSchools}
                        onChange={(patch) => updateSession('morning', patch)}
                      />
                      {viewIsSplit && (
                        <div className="pt-2 border-t border-dashed border-slate-300">
                          <SessionSchoolEditor
                            label="दुपार सत्र शाळा / ठिकाण"
                            entry={viewAfternoon}
                            schools={dropdownSchools}
                            onChange={(patch) => updateSession('afternoon', patch)}
                          />
                        </div>
                      )}
                    </td>

                    {/* Work Type Column */}
                    <td className="block md:table-cell md:border md:border-slate-300 p-2 align-top space-y-2">
                      <SessionWorkEditor
                        label={viewIsSplit ? 'सकाळ सत्र कामाचे स्वरूप' : undefined}
                        entry={viewMorning}
                        onChange={(patch) => updateSession('morning', patch)}
                      />
                      {viewIsSplit && (
                        <div className="pt-2 border-t border-dashed border-slate-300">
                          <SessionWorkEditor
                            label="दुपार सत्र कामाचे स्वरूप"
                            entry={viewAfternoon}
                            onChange={(patch) => updateSession('afternoon', patch)}
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Bottom Prominent Save Bar */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-slate-600">
            दैनंदिनीत केलेले सर्व बदल कायमस्वरूपी जतन करण्यासाठी <strong>Save</strong> बटणावर क्लिक करा.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void persistMonthRecords(records, true, true)}
              disabled={isSaving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] disabled:opacity-70 text-white font-black text-sm sm:text-base tracking-wide cursor-pointer shadow-md ring-2 ring-emerald-300/70 transition-all"
            >
              {isSaving ? (
                <RefreshCw className="w-5 h-5 animate-spin" />
              ) : (
                <Save className="w-5 h-5" />
              )}
              <span>{isSaving ? 'Saving...' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isGeneratingPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0b1e36] hover:bg-slate-800 disabled:opacity-70 text-white font-extrabold text-xs sm:text-sm cursor-pointer shadow-2xs"
            >
              <FileDown className="w-4 h-4" />
              <span>
                {isGeneratingPdf
                  ? pdfProgressText || 'PDF तयार होत आहे...'
                  : '4 पानांची PDF डाऊनलोड करा'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Screen-wide Floating Confirmation Toast when Data is Saved */}
      {saveToast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed bottom-5 left-1/2 -translate-x-1/2 z-50 max-w-[92vw] px-5 py-3 rounded-xl bg-[#059669] text-white font-extrabold text-sm sm:text-base shadow-2xl border-2 border-emerald-200 flex items-center gap-2.5"
        >
          <Check className="w-5 h-5 shrink-0 text-white" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* =====================================================================
          Strict 4-Page Black & White A4 Portrait Print Output (Fallback Ctrl+P)
          ===================================================================== */}
      <div className="kendra-diary-print-sheet hidden print:block">
        <PrintHalfPage
          setup={setup}
          monthName={monthName}
          year={selectedYear}
          sectionLabel="विभाग 1: नियोजित शाळा भेटी"
          mode="planned"
          rows={page1Days}
          showSignature={false}
          pageBreakAfter={true}
        />
        <PrintHalfPage
          setup={setup}
          monthName={monthName}
          year={selectedYear}
          sectionLabel="विभाग 1: नियोजित शाळा भेटी"
          mode="planned"
          rows={page2Days}
          showSignature={true}
          pageBreakAfter={true}
        />
        <PrintHalfPage
          setup={setup}
          monthName={monthName}
          year={selectedYear}
          sectionLabel="विभाग 2: प्रत्यक्ष शाळा भेटी"
          mode="actual"
          rows={page1Days}
          showSignature={false}
          pageBreakAfter={true}
        />
        <PrintHalfPage
          setup={setup}
          monthName={monthName}
          year={selectedYear}
          sectionLabel="विभाग 2: प्रत्यक्ष शाळा भेटी"
          mode="actual"
          rows={page2Days}
          showSignature={true}
          pageBreakAfter={false}
        />
      </div>
    </div>
  );
};

function readStoredMonthDiary(
  phone: string,
  year: number,
  monthIndex: number
): StoredMonthDiary | null {
  const expectedDays = new Date(year, monthIndex + 1, 0).getDate();
  if (typeof window !== 'undefined') {
    try {
      const key = getKendraDiaryStorageKey(phone, year, monthIndex);
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredMonthDiary;
        if (Array.isArray(parsed?.records) && parsed.records.length === expectedDays) {
          return parsed;
        }
      }
    } catch {
      // Fallback to fresh generated month
    }
  }
  return null;
}

function loadOrCreateMonthRecords(
  phone: string,
  year: number,
  monthIndex: number,
  schools: string[]
): DiaryDayRecord[] {
  const stored = readStoredMonthDiary(phone, year, monthIndex);
  if (stored) return stored.records;
  return buildInitialMonthDiary(year, monthIndex, schools);
}

const SessionSchoolEditor: React.FC<{
  label?: string;
  entry: DiarySessionEntry;
  schools: string[];
  onChange: (patch: Partial<DiarySessionEntry>) => void;
}> = ({ label, entry, schools, onChange }) => {
  const selectValue =
    entry.school === '__manual__'
      ? '__manual__'
      : schools.includes(entry.school)
        ? entry.school
        : entry.school
          ? '__manual__'
          : '';

  return (
    <div className="space-y-1">
      {label && (
        <div className="text-[11px] font-extrabold text-[#075985]">{label}:</div>
      )}
      <select
        value={selectValue}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) {
            onChange({ school: '', text: '' });
          } else if (val === '__manual__') {
            onChange({ school: '__manual__' });
          } else {
            onChange({ school: val, text: val });
          }
        }}
        className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-semibold outline-hidden"
      >
        <option value="">-- शाळा निवडा --</option>
        {schools.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
        <option value="__manual__">इतर (मॅन्युअल टाइप करा)</option>
      </select>
      <textarea
        rows={1}
        value={entry.text}
        onChange={(e) => onChange({ text: e.target.value })}
        placeholder="भेट दिलेली शाळा / टिप्पणी..."
        className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-xs font-medium min-h-[30px] resize-y outline-hidden"
      />
    </div>
  );
};

const SessionWorkEditor: React.FC<{
  label?: string;
  entry: DiarySessionEntry;
  onChange: (patch: Partial<DiarySessionEntry>) => void;
}> = ({ label, entry, onChange }) => {
  const isPreset = (WORK_TYPE_OPTIONS as readonly string[]).includes(entry.workType);
  const selectVal =
    entry.workType === '__manual__' ? '__manual__' : isPreset ? entry.workType : entry.workType ? '__manual__' : '';

  return (
    <div className="space-y-1">
      {label && (
        <div className="text-[11px] font-extrabold text-[#075985]">{label}:</div>
      )}
      <select
        value={selectVal}
        onChange={(e) => {
          const val = e.target.value;
          if (!val) {
            onChange({ workType: '', workText: '' });
          } else if (val === '__manual__') {
            onChange({ workType: '__manual__' });
          } else {
            onChange({ workType: val, workText: val });
          }
        }}
        className="w-full px-2 py-1.5 rounded border border-slate-300 bg-white text-xs font-semibold outline-hidden"
      >
        <option value="">-- कामाचे स्वरूप निवडा --</option>
        {WORK_TYPE_OPTIONS.map((w) => (
          <option key={w} value={w}>
            {w}
          </option>
        ))}
        <option value="__manual__">इतर (मॅन्युअल टाइप करा)</option>
      </select>
      <textarea
        rows={1}
        value={entry.workText}
        onChange={(e) => onChange({ workText: e.target.value })}
        placeholder="कामाचा सविस्तर तपशील..."
        className="w-full px-2 py-1 rounded border border-slate-300 bg-white text-xs font-medium min-h-[30px] resize-y outline-hidden"
      />
    </div>
  );
};

const PrintHalfPage: React.FC<{
  setup: KendraSetupProfile;
  monthName: string;
  year: number;
  sectionLabel: string;
  mode: 'planned' | 'actual';
  rows: DiaryDayRecord[];
  showSignature: boolean;
  pageBreakAfter: boolean;
}> = ({
  setup,
  monthName,
  year,
  sectionLabel,
  mode,
  rows,
  showSignature,
  pageBreakAfter,
}) => {
  return (
    <section
      className={`kendra-print-page bg-white text-black ${
        pageBreakAfter ? 'kendra-print-break' : ''
      }`}
    >
      {/* Compact Black & White Print Page Header */}
      <div className="border-b-2 border-black pb-1 mb-1.5">
        <div className="text-[15.5px] font-extrabold text-black">
          समूह साधन केंद्र समन्वयक मासिक दैनंदिनी — {sectionLabel}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 bg-neutral-100 border border-black rounded px-2 py-1 mb-1.5 text-[11.5px] leading-tight text-black">
        <div>
          <strong>माहे:</strong> {monthName} {year} | <strong>केंद्र:</strong>{' '}
          {toEnglishDigits(setup.kendraName)}
        </div>
        <div>
          <strong>केंद्रप्रमुख:</strong> {toEnglishDigits(setup.kendraPramukhName)} (
          {toEnglishDigits(setup.mobile)})
        </div>
        <div>
          <strong>पंचायत समिती:</strong>{' '}
          {formatAdminBodyWithParent(setup.panchayatSamiti, setup.taluka)}
        </div>
        <div>
          <strong>जिल्हा परिषद:</strong>{' '}
          {formatAdminBodyWithParent(setup.zillaParishad, setup.district)}
        </div>
      </div>

      {/* Black & White Print Table */}
      <table className="kendra-print-table w-full border-collapse text-black">
        <thead>
          <tr className="bg-neutral-200 text-black text-[11.5px]">
            <th className="border border-black px-1.5 py-1 w-[16%] text-center font-bold">
              दिनांक व वार
            </th>
            <th className="border border-black px-1.5 py-1 w-[33%] text-center font-bold">
              {mode === 'planned' ? 'नियोजित शाळा भेट' : 'प्रत्यक्ष शाळा भेट'}
            </th>
            <th className="border border-black px-1.5 py-1 w-[51%] text-center font-bold">
              {mode === 'planned' ? 'नियोजित कामाचे स्वरूप' : 'प्रत्यक्ष कामाचे स्वरूप'}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((rec) => {
            const eff = mode === 'planned'
              ? {
                  isHoliday: rec.isHoliday,
                  holidayReason: rec.holidayReason,
                  isSplit: rec.isSplit,
                  morning: rec.plannedMorning,
                  afternoon: rec.plannedAfternoon,
                }
              : resolveEffectiveActualForDay(rec);

            if (eff.isHoliday) {
              return (
                <tr key={rec.daynum} className="kendra-print-row bg-neutral-100">
                  <td className="border border-black px-1.5 py-1 text-center font-bold text-[11px]">
                    {toEnglishDigits(rec.dateLabel)} ({rec.dayName})
                  </td>
                  <td
                    colSpan={2}
                    className="border border-black px-2 py-1 text-[11.5px] font-bold text-black"
                  >
                    सुट्टी: {toEnglishDigits(eff.holidayReason || 'सार्वजनिक सुट्टी')}
                  </td>
                </tr>
              );
            }

            const morningSchool = eff.morning.text || eff.morning.school;
            const morningWork = eff.morning.workText || eff.morning.workType;
            const afternoonSchool = eff.afternoon.text || eff.afternoon.school;
            const afternoonWork = eff.afternoon.workText || eff.afternoon.workType;

            return (
              <tr key={rec.daynum} className="kendra-print-row">
                <td className="border border-black px-1.5 py-1 text-center font-bold text-[11px]">
                  {toEnglishDigits(rec.dateLabel)}
                  <br />({rec.dayName})
                </td>
                <td className="border border-black px-1.5 py-1 text-[11.5px] leading-snug">
                  {eff.isSplit ? (
                    <>
                      <div>
                        <strong>सकाळ:</strong> {toEnglishDigits(morningSchool || '-')}
                      </div>
                      <div className="border-t border-dotted border-black mt-0.5 pt-0.5">
                        <strong>दुपार:</strong> {toEnglishDigits(afternoonSchool || '-')}
                      </div>
                    </>
                  ) : (
                    <div>{toEnglishDigits(morningSchool || '-')}</div>
                  )}
                </td>
                <td className="border border-black px-1.5 py-1 text-[11.5px] leading-snug">
                  {eff.isSplit ? (
                    <>
                      <div>
                        <strong>सकाळ:</strong> {toEnglishDigits(morningWork || '-')}
                      </div>
                      <div className="border-t border-dotted border-black mt-0.5 pt-0.5">
                        <strong>दुपार:</strong> {toEnglishDigits(afternoonWork || '-')}
                      </div>
                    </>
                  ) : (
                    <div>{toEnglishDigits(morningWork || '-')}</div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {showSignature && (
        <div className="mt-4 pt-2 flex items-end justify-between text-[12px] font-bold text-black">
          <div className="text-center">
            <div className="h-6 border-b border-black w-44 mx-auto mb-1" />
            <div>केंद्रप्रमुख</div>
            <div className="text-[10px] font-normal text-black">{toEnglishDigits(setup.kendraName)}</div>
          </div>
          <div className="text-center">
            <div className="h-6 border-b border-black w-44 mx-auto mb-1" />
            <div>शिक्षण विस्तार अधिकारी</div>
            <div className="text-[10px] font-normal text-black">{toEnglishDigits(setup.panchayatSamiti || setup.taluka)}</div>
          </div>
        </div>
      )}
    </section>
  );
};
