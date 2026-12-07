import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Award, CheckCircle2, Download, Home, Printer, RefreshCw, ShieldCheck, AlertCircle } from 'lucide-react';
import { OfficialMember } from '../data/rkMaharashtraData';
import {
  AppointmentLetterTemplateConfig,
  DEFAULT_APPOINTMENT_LETTER_TEMPLATE,
  formatOfficialFullName,
  renderUnifiedAppointmentLetterPdf,
  sanitizeAppointmentLetterTemplate,
  triggerPdfBlobDownload,
} from '../utils/appointmentLetterTemplate';
import { AppointmentLetterA4Sheet } from './AppointmentLetterA4Sheet';
import { A4_PX_WIDTH } from '../utils/pdfReportLayout';

interface PublicAppointmentLetterPageProps {
  onGoHome: () => void;
}

export const PublicAppointmentLetterPage: React.FC<PublicAppointmentLetterPageProps> = ({
  onGoHome,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [official, setOfficial] = useState<OfficialMember | null>(null);
  const [serialNo, setSerialNo] = useState(1);
  const [template, setTemplate] = useState<AppointmentLetterTemplateConfig>(
    DEFAULT_APPOINTMENT_LETTER_TEMPLATE
  );
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadDone, setDownloadDone] = useState(false);
  const [autoDownloadRequested, setAutoDownloadRequested] = useState(false);
  const autoDownloadTriggeredRef = useRef(false);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const loadLetter = async () => {
      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams(window.location.search);
        const token = params.get('token') || '';
        const wantAutoDownload = params.get('download') === '1';
        setAutoDownloadRequested(wantAutoDownload);

        if (!token) {
          setError('या लिंकमध्ये वैध नियुक्तीपत्र संदर्भ (Token) आढळला नाही.');
          setLoading(false);
          return;
        }
        const res = await fetch(
          `/api/appointment-letter/public?token=${encodeURIComponent(token)}`,
          { cache: 'no-store' }
        );
        const data = await res.json();
        if (!res.ok || data?.status !== 'success' || !data?.official) {
          setError(data?.message || 'हे नियुक्तीपत्र लोड करता आले नाही किंवा लिंक अवैध आहे.');
          setLoading(false);
          return;
        }
        setOfficial(data.official);
        setSerialNo(Number(data.serialNo || 1));
        setTemplate(sanitizeAppointmentLetterTemplate(data.template));
      } catch {
        setError('सर्व्हरशी संपर्क होऊ शकला नाही. कृपया थोड्या वेळाने पुन्हा प्रयत्न करा.');
      } finally {
        setLoading(false);
      }
    };
    loadLetter();
  }, []);

  const handleDownloadPdf = useCallback(async () => {
    if (!official) return;
    setIsDownloading(true);
    try {
      const result = await renderUnifiedAppointmentLetterPdf({
        member: official,
        serialNo,
        template,
      });
      triggerPdfBlobDownload(result.blob, result.fileName);
      setDownloadDone(true);
    } catch (err: any) {
      setError('PDF तयार करताना त्रुटी आली: ' + (err?.message || ''));
    } finally {
      setIsDownloading(false);
    }
  }, [official, serialNo, template]);

  // If opened via 1-click download link (?download=1), trigger A4 PDF download automatically once ready
  useEffect(() => {
    if (!autoDownloadRequested || !official || loading || autoDownloadTriggeredRef.current) {
      return;
    }
    autoDownloadTriggeredRef.current = true;
    let cancelled = false;
    const run = async () => {
      try {
        if (typeof document !== 'undefined' && (document as any).fonts?.ready) {
          await (document as any).fonts.ready;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 350));
      if (!cancelled) {
        await handleDownloadPdf();
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [autoDownloadRequested, official, loading, handleDownloadPdf]);

  const previewScale = Math.min(1, Math.max(0.36, (viewportWidth - 36) / A4_PX_WIDTH));

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col">
      <header className="bg-[#193568] text-white border-b-2 border-[#b8860b] sticky top-0 z-20 print:hidden">
        <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#efb24b] shrink-0" />
            <div>
              <h1 className="text-sm sm:text-base font-bold leading-tight">
                महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ
              </h1>
              <p className="text-[11px] text-slate-200 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                <span>प्रमाणित डिजिटल नियुक्तीपत्र पोर्टल</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {official && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isDownloading}
                  className="min-h-[40px] bg-[#df6b16] hover:bg-[#c2590d] text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
                >
                  {isDownloading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>{isDownloading ? 'PDF तयार होत आहे...' : 'A4 PDF डाऊनलोड करा'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[40px] bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs sm:text-sm font-semibold px-3.5 py-2 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  <span>प्रिंट</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onGoHome}
              className="min-h-[40px] bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs sm:text-sm font-semibold px-3.5 py-2 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Home className="w-4 h-4" />
              <span>मुख्यपृष्ठ</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 py-6 px-3 sm:px-6 flex flex-col items-center">
        {loading ? (
          <div className="my-20 flex flex-col items-center gap-3 text-slate-600">
            <RefreshCw className="w-8 h-8 animate-spin text-[#193568]" />
            <p className="text-sm font-semibold">अधिकृत नियुक्तीपत्र पडताळणी सुरू आहे...</p>
          </div>
        ) : error || !official ? (
          <div className="my-12 max-w-md w-full bg-white rounded-xl border border-rose-200 p-6 text-center space-y-4 shadow-sm">
            <AlertCircle className="w-10 h-10 text-rose-600 mx-auto" />
            <h2 className="text-base font-bold text-slate-900">नियुक्तीपत्र उपलब्ध नाही</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={onGoHome}
              className="min-h-[40px] bg-[#193568] hover:bg-[#11254a] text-white text-sm font-semibold px-5 py-2 rounded-lg cursor-pointer"
            >
              महासंघ मुख्यपृष्ठावर जा
            </button>
          </div>
        ) : (
          <div className="w-full max-w-5xl flex flex-col items-center gap-4">
            <div className="w-full max-w-[794px] bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-700 shadow-xs print:hidden">
              <div className="space-y-0.5">
                <div>
                  पदाधिकारी: <strong className="text-[#193568]">{formatOfficialFullName(official)}</strong>
                </div>
                <div className="font-mono tabular-nums text-[11px] text-slate-500">
                  संदर्भ क्र.: <strong className="text-[#851216]">MS/2026/{String(serialNo).padStart(2, '0')}</strong>
                </div>
                {downloadDone && (
                  <div className="text-emerald-700 font-semibold flex items-center gap-1 pt-0.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>A4 PDF डाऊनलोड सुरू झाले! न मिळाल्यास उजवीकडील बटणावर क्लिक करा.</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isDownloading}
                className="min-h-[42px] bg-[#df6b16] hover:bg-[#c2590d] text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60 shrink-0"
              >
                {isDownloading ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                <span>{isDownloading ? 'PDF तयार होत आहे...' : 'तत्काळ A4 PDF डाऊनलोड करा'}</span>
              </button>
            </div>

            <AppointmentLetterA4Sheet
              member={official}
              serialNo={serialNo}
              template={template}
              scale={previewScale}
            />
          </div>
        )}
      </main>
    </div>
  );
};
