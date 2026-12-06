import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  HardDrive,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { getAuthHeaders } from '../api/sqlBridge';

interface MediaFolderStat {
  folder: string;
  count: number;
  totalBytes: number;
}

interface MediaStorageStats {
  totalFiles: number;
  totalBytes: number;
  byFolder: MediaFolderStat[];
}

interface CloudinaryTableAuditItem {
  table: string;
  label: string;
  remainingRows: number;
  sampleUrls: string[];
}

interface AuditResponse {
  mysqlActive: boolean;
  totalRemainingRows: number;
  tables: CloudinaryTableAuditItem[];
  mediaStats: MediaStorageStats;
  checkedAt: string;
}

interface MigrationFailure {
  table: string;
  rowId: string;
  column: string;
  url: string;
  error: string;
}

interface AdminCloudinaryMigrationPanelProps {
  onClose?: () => void;
  onFeedback?: (text: string, type?: 'success' | 'error') => void;
  onMigrationCompleted?: () => Promise<void> | void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const FOLDER_MARATHI_LABELS: Record<string, string> = {
  banners: 'ताज्या घडामोडी बॅनर्स / व्हिडिओ',
  news: 'बातम्या व परिपत्रके फोटो',
  gr: 'शासन निर्णय (GR) फाईल्स',
  whatsapp: 'WhatsApp ब्रॉडकास्ट मीडिया',
  applications: 'सभासद पासपोर्ट फोटो',
  officials: 'जिल्हा व तालुका पदाधिकारी फोटो',
  leaders: 'राज्य पदाधिकारी फोटो',
  contacts: 'संपर्क / तक्रार फोटो',
  requests: 'माहिती बदल विनंत्या फोटो',
  settings: 'सिस्टम सेटिंग्ज व टेम्पलेट्स',
  general: 'इतर मीडिया',
};

export const AdminCloudinaryMigrationPanel: React.FC<AdminCloudinaryMigrationPanelProps> = ({
  onClose,
  onFeedback,
  onMigrationCompleted,
}) => {
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [auditError, setAuditError] = useState('');

  const [isMigrating, setIsMigrating] = useState(false);
  const [activeTargetTable, setActiveTargetTable] = useState<string>('');
  const [migrationStats, setMigrationStats] = useState<{
    initialRemaining: number;
    processedRows: number;
    migratedRows: number;
    migratedUrls: number;
    deduplicatedUrls: number;
    failedUrls: number;
    bytesStored: number;
    remainingTotal: number;
    batchesCompleted: number;
  } | null>(null);
  const [failures, setFailures] = useState<MigrationFailure[]>([]);
  const cancelRef = useRef(false);

  const loadAudit = useCallback(async () => {
    setIsLoadingAudit(true);
    setAuditError('');
    try {
      const res = await fetch('/api/media/cloudinary-audit', {
        credentials: 'include',
        cache: 'no-store',
        headers: { ...getAuthHeaders() },
      });
      const data = await res.json();
      if (!res.ok || data?.status !== 'success') {
        throw new Error(data?.message || 'MySQL मीडिया ऑडिट लोड करता आले नाही.');
      }
      setAudit({
        mysqlActive: Boolean(data.mysqlActive),
        totalRemainingRows: Number(data.totalRemainingRows || 0),
        tables: Array.isArray(data.tables) ? data.tables : [],
        mediaStats: data.mediaStats || { totalFiles: 0, totalBytes: 0, byFolder: [] },
        checkedAt: String(data.checkedAt || new Date().toISOString()),
      });
    } catch (err: any) {
      setAuditError(err?.message || 'ऑडिट लोड करताना त्रुटी आली.');
    } finally {
      setIsLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    loadAudit();
  }, [loadAudit]);

  const runAutoBatchMigration = async (targetTable = '') => {
    if (!audit?.mysqlActive) {
      onFeedback?.('Hostkarle MySQL डेटाबेस कनेक्ट केलेला नाही.', 'error');
      return;
    }

    const startRemaining = targetTable
      ? audit.tables.find((t) => t.table === targetTable)?.remainingRows || 0
      : audit.totalRemainingRows;

    if (startRemaining === 0) {
      onFeedback?.('स्थलांतर करण्यासाठी कोणतीही Cloudinary लिंक शिल्लक नाही!', 'success');
      return;
    }

    setIsMigrating(true);
    setActiveTargetTable(targetTable);
    setFailures([]);
    cancelRef.current = false;

    const skipRowKeys = new Set<string>();
    const allFailures: MigrationFailure[] = [];

    let totalProcessed = 0;
    let totalMigratedRows = 0;
    let totalMigratedUrls = 0;
    let totalDeduplicated = 0;
    let totalFailedUrls = 0;
    let totalBytesStored = 0;
    let lastRemaining = startRemaining;
    let batchesCompleted = 0;

    setMigrationStats({
      initialRemaining: startRemaining,
      processedRows: 0,
      migratedRows: 0,
      migratedUrls: 0,
      deduplicatedUrls: 0,
      failedUrls: 0,
      bytesStored: 0,
      remainingTotal: startRemaining,
      batchesCompleted: 0,
    });

    try {
      // Safety ceiling: max 400 batches (up to 4,000 rows per run)
      for (let loop = 0; loop < 400; loop++) {
        if (cancelRef.current) break;

        const res = await fetch('/api/media/cloudinary-migrate', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(),
          },
          body: JSON.stringify({
            batchSize: 10,
            targetTable: targetTable || undefined,
            skipRowKeys: Array.from(skipRowKeys),
          }),
        });

        const data = await res.json();
        if (!res.ok || data?.status !== 'success') {
          throw new Error(data?.message || 'बॅच स्थलांतर अयशस्वी झाले.');
        }

        const batchProcessed = Number(data.processedRows || 0);
        const batchMigratedRows = Number(data.migratedRows || 0);
        const batchMigratedUrls = Number(data.migratedUrls || 0);
        const batchDedup = Number(data.deduplicatedUrls || 0);
        const batchFailedUrls = Number(data.failedUrls || 0);
        const batchBytes = Number(data.bytesStored || 0);
        const batchFailures: MigrationFailure[] = Array.isArray(data.failures) ? data.failures : [];

        totalProcessed += batchProcessed;
        totalMigratedRows += batchMigratedRows;
        totalMigratedUrls += batchMigratedUrls;
        totalDeduplicated += batchDedup;
        totalFailedUrls += batchFailedUrls;
        totalBytesStored += batchBytes;
        batchesCompleted += 1;
        lastRemaining = Number(data.remainingTotal ?? lastRemaining);

        for (const f of batchFailures) {
          allFailures.push(f);
          if (f.table && f.rowId) {
            skipRowKeys.add(`${f.table}::${f.rowId}`);
          }
        }
        if (batchFailures.length > 0) {
          setFailures([...allFailures]);
        }

        setMigrationStats({
          initialRemaining: startRemaining,
          processedRows: totalProcessed,
          migratedRows: totalMigratedRows,
          migratedUrls: totalMigratedUrls,
          deduplicatedUrls: totalDeduplicated,
          failedUrls: totalFailedUrls,
          bytesStored: totalBytesStored,
          remainingTotal: lastRemaining,
          batchesCompleted,
        });

        // Stop if no more unskipped rows were found in this batch
        if (batchProcessed === 0) break;
        if (!targetTable && lastRemaining === 0) break;

        // Short pause to keep Hostkarle MySQL CPU/IO smooth for live visitors
        await new Promise((r) => setTimeout(r, 250));
      }

      await loadAudit();
      if (onMigrationCompleted) {
        await onMigrationCompleted();
      }

      if (cancelRef.current) {
        onFeedback?.(
          `स्थलांतर तात्पुरते थांबवले: ${totalMigratedUrls} फाइल्स Hostkarle MySQL मध्ये सेव्ह झाल्या. उर्वरित पुन्हा सुरू करता येतील.`,
          'success'
        );
      } else if (totalFailedUrls === 0) {
        onFeedback?.(
          `यशस्वी! एकूण ${totalMigratedUrls} Cloudinary फाइल्स (${formatBytes(totalBytesStored)}) सुरक्षितपणे Hostkarle MySQL मध्ये स्थलांतरित झाल्या!`,
          'success'
        );
      } else {
        onFeedback?.(
          `${totalMigratedUrls} फाइल्स स्थलांतरित झाल्या, परंतु ${totalFailedUrls} जुन्या लिंक्स Cloudinary वर उपलब्ध नसल्याने वगळल्या गेल्या.`,
          'error'
        );
      }
    } catch (err: any) {
      setAuditError(err?.message || 'स्थलांतर करताना अनपेक्षित त्रुटी आली.');
      onFeedback?.('स्थलांतर त्रुटी: ' + (err?.message || ''), 'error');
      await loadAudit();
    } finally {
      setIsMigrating(false);
      setActiveTargetTable('');
    }
  };

  const progressPercent = migrationStats
    ? Math.min(
        100,
        Math.round(
          (migrationStats.processedRows / Math.max(1, migrationStats.initialRemaining)) * 100
        )
      )
    : 0;

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden max-w-5xl mx-auto">
      {/* Header */}
      <div className="px-5 py-4 bg-[#193568] text-white border-b-2 border-[#b8860b] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold flex items-center gap-2">
            <Database className="w-5 h-5 text-[#efb24b] shrink-0" />
            <span>Hostkarle MySQL मीडिया स्टोरेज व Cloudinary स्थलांतर केंद्र</span>
          </h3>
          <p className="text-xs text-slate-200 mt-0.5">
            सर्व नवीन फोटो, बॅनर्स, शॉर्ट व्हिडिओ व GR PDF थेट तुमच्या Hostkarle MySQL मध्ये (1-वर्ष Browser Cache सह) सेव्ह होतात — Cloudinary अपलोड कायमचे बंद आहे.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isLoadingAudit || isMigrating}
            onClick={loadAudit}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingAudit ? 'animate-spin' : ''}`} />
            <span>पुन्हा स्कॅन करा</span>
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              title="बंद करा"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 bg-slate-50 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">Cloudinary लिंक्स बाकी</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-0.5 ${
              (audit?.totalRemainingRows || 0) === 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {isLoadingAudit && !audit ? '...' : audit?.totalRemainingRows ?? 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">MySQL मधील मीडिया फाइल्स</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#193568] mt-0.5">
            {isLoadingAudit && !audit ? '...' : audit?.mediaStats.totalFiles ?? 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">MySQL मीडिया एकूण आकार</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-800 mt-0.5">
            {isLoadingAudit && !audit ? '...' : formatBytes(audit?.mediaStats.totalBytes ?? 0)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] font-semibold text-slate-500">Cloudinary अपलोड स्थिती</div>
          <div className="text-sm font-bold text-emerald-700 mt-1.5 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>कायमचे बंद (१००% MySQL)</span>
          </div>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {auditError && (
          <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{auditError}</span>
          </div>
        )}

        {audit && !audit.mysqlActive && (
          <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-xs leading-relaxed">
            <strong>सूचना:</strong> सध्या लाइव्ह Hostkarle MySQL डेटाबेस कनेक्ट नाही (प्रिव्ह्यू / मॉक मोड सुरू आहे). तुमच्या लाइव्ह वेबसाइटवर (`mahasangh.in`) हे पॅनल उघडताच Hostkarle MySQL मधील सर्व Cloudinary लिंक्स येथे दिसतील आणि एका क्लिकवर स्थलांतरित करता येतील.
          </div>
        )}

        {/* Primary Action Banner */}
        {audit?.mysqlActive && (
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              {audit.totalRemainingRows > 0 ? (
                <>
                  <div className="text-sm font-bold text-[#193568]">
                    एकूण {audit.totalRemainingRows} नोंदींमध्ये अजून जुन्या Cloudinary लिंक्स आढळल्या आहेत
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    खालील बटण दाबल्यास प्रत्येक फोटो/बॅनर/व्हिडिओ/PDF सुरक्षितपणे डाऊनलोड करून (डुप्लिकेट टाळून) तुमच्या Hostkarle MySQL मधील <code>media_assets</code> टेबलमध्ये सेव्ह होईल आणि जुनी Cloudinary लिंक आपोआप बदलली जाईल.
                  </p>
                </>
              ) : (
                <>
                  <div className="text-sm font-bold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>अभिनंदन! तुमच्या Hostkarle MySQL मध्ये एकही Cloudinary लिंक शिल्लक नाही.</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    सर्व फोटो, बॅनर्स, बातम्या व GR फाईल्स पूर्णपणे तुमच्या स्वतःच्या Hostkarle MySQL मधून 1-वर्षाच्या कॅशिंगसह लोड होत आहेत. Cloudinary खाते बंद झाले तरी वेबसाइटवर कोणताही परिणाम होणार नाही.
                  </p>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isMigrating ? (
                <button
                  type="button"
                  onClick={() => {
                    cancelRef.current = true;
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PauseCircle className="w-4 h-4" />
                  <span>प्रक्रिया थांबवा</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={audit.totalRemainingRows === 0 || isLoadingAudit}
                  onClick={() => runAutoBatchMigration('')}
                  className="min-h-[42px] px-5 py-2.5 rounded-lg bg-[#193568] hover:bg-[#11254a] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-45 transition-colors"
                >
                  <PlayCircle className="w-4 h-4 text-[#efb24b]" />
                  <span>सर्व डेटा MySQL मध्ये स्थलांतरित करा ({audit.totalRemainingRows})</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Live Progress Box */}
        {migrationStats && (
          <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-[#193568] flex items-center gap-2 tabular-nums">
                {isMigrating ? (
                  <RefreshCw className="w-4 h-4 animate-spin text-[#df6b16]" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                )}
                <span>
                  {isMigrating
                    ? `बॅच #${migrationStats.batchesCompleted + 1} सुरू आहे (${activeTargetTable || 'सर्व टेबल्स'}) — तपासलेल्या नोंदी: ${migrationStats.processedRows}/${migrationStats.initialRemaining}`
                    : `स्थलांतर सत्र पूर्ण: ${migrationStats.migratedUrls} फाइल्स MySQL मध्ये सेव्ह (${formatBytes(migrationStats.bytesStored)}) · ${migrationStats.deduplicatedUrls} डुप्लिकेट बचत · ${migrationStats.failedUrls} अयशस्वी`}
                </span>
              </div>
              <span className="font-mono font-bold text-slate-700 tabular-nums">
                {isMigrating ? `${progressPercent}%` : `बाकी: ${migrationStats.remainingTotal}`}
              </span>
            </div>

            <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-[#193568] transition-all duration-300"
                style={{ width: `${isMigrating ? progressPercent : 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Table-by-Table Audit Breakdown */}
        {audit && audit.tables.length > 0 && (
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#193568] flex items-center justify-between">
              <span>टेबलनिहाय Cloudinary तपासणी अहवाल (९ MySQL टेबल्स)</span>
              <span className="text-[11px] font-mono text-slate-500 font-normal">
                शेवटची तपासणी: {audit.checkedAt.slice(0, 19).replace('T', ' ')}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600 font-bold">
                    <th className="py-2.5 px-4">MySQL टेबल</th>
                    <th className="py-2.5 px-4 text-center w-36">बाकी Cloudinary नोंदी</th>
                    <th className="py-2.5 px-4 text-right w-48">कृती</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {audit.tables.map((t) => (
                    <tr key={t.table} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-800">{t.label}</div>
                        {t.sampleUrls.length > 0 && (
                          <div className="text-[10px] font-mono text-slate-500 truncate max-w-md mt-0.5">
                            उदा. {t.sampleUrls[0]}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono font-bold tabular-nums">
                        {t.remainingRows === 0 ? (
                          <span className="text-emerald-700">0 (सुरक्षित)</span>
                        ) : (
                          <span className="text-rose-700">{t.remainingRows}</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {t.remainingRows > 0 ? (
                          <button
                            type="button"
                            disabled={isMigrating}
                            onClick={() => runAutoBatchMigration(t.table)}
                            className="min-h-[34px] px-3 py-1.5 rounded-lg border border-[#193568] bg-white hover:bg-[#193568] hover:text-white text-[#193568] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-45"
                          >
                            हा टेबल स्थलांतरित करा
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-700">
                            पूर्णपणे MySQL वर
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Failures Log (if any dead 404 Cloudinary links existed) */}
        {failures.length > 0 && (
          <div className="rounded-xl border border-amber-300 bg-amber-50/40 overflow-hidden">
            <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs font-bold text-amber-950 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>अयशस्वी / उपलब्ध नसलेल्या जुन्या लिंक्स ({failures.length})</span>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-amber-200/80 bg-white text-[11px]">
              {failures.map((f, idx) => (
                <div key={`${f.table}-${f.rowId}-${idx}`} className="px-4 py-2 space-y-0.5">
                  <div className="font-semibold text-slate-800">
                    टेबल: <code>{f.table}</code> · आयडी: <code>{f.rowId}</code> · कॉलम: <code>{f.column}</code>
                  </div>
                  <div className="font-mono text-slate-500 truncate">{f.url}</div>
                  <div className="text-rose-700 font-semibold">{f.error}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MySQL Media Storage Folder Breakdown */}
        {audit && audit.mediaStats.byFolder.length > 0 && (
          <div className="rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#193568] flex items-center gap-2">
              <HardDrive className="w-4 h-4 text-[#df6b16]" />
              <span>Hostkarle MySQL (`media_assets`) वापर तपशील</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 p-3.5 bg-white">
              {audit.mediaStats.byFolder.map((f) => (
                <div
                  key={f.folder}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-800 truncate">
                      {FOLDER_MARATHI_LABELS[f.folder] || f.folder}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {f.count} फाइल्स
                    </div>
                  </div>
                  <div className="text-xs font-bold font-mono text-[#193568] tabular-nums shrink-0">
                    {formatBytes(f.totalBytes)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
