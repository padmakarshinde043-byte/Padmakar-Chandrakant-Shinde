import React, { useEffect, useRef, useState } from 'react';
import { WifiOff, Wifi, RefreshCw, Phone, MapPin, Mail, X } from 'lucide-react';
import { useOnlineStatus } from '../utils/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'header' | 'footer' }> = () => {
  // Browser "Install to Home Screen" prompts stay suppressed; distribution is via Play Store TWA
  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [minimized, setMinimized] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [retryFeedback, setRetryFeedback] = useState<string | null>(null);
  const [showBackOnlineToast, setShowBackOnlineToast] = useState(false);
  const wasOfflineRef = useRef(false);

  useEffect(() => {
    if (!isOnline) {
      wasOfflineRef.current = true;
      setMinimized(false);
      setRetryFeedback(null);
    } else if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setMinimized(false);
      setRetryFeedback(null);
      setShowBackOnlineToast(true);
      const timer = window.setTimeout(() => setShowBackOnlineToast(false), 3500);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [isOnline]);

  const handleRetryConnection = async () => {
    if (isChecking) return;
    setIsChecking(true);
    setRetryFeedback(null);
    try {
      const res = await fetch('/', { method: 'HEAD', cache: 'no-store' });
      if (res.ok) {
        window.location.reload();
        return;
      }
      setRetryFeedback('अजूनही इंटरनेट सुरू नाही. कृपया मोबाईल डेटा किंवा Wi-Fi तपासा.');
    } catch {
      setRetryFeedback('अजूनही इंटरनेट सुरू नाही. कृपया मोबाईल डेटा किंवा Wi-Fi तपासा.');
    } finally {
      setIsChecking(false);
    }
  };

  if (isOnline) {
    if (!showBackOnlineToast) return null;
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[9998] flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-xl border border-emerald-400/50 mhs-modal-enter"
      >
        <Wifi className="w-4 h-4 shrink-0" />
        <span>इंटरनेट संपर्क पुन्हा सुरू झाला आहे!</span>
      </div>
    );
  }

  // Compact bottom bar if user chose to continue viewing already-cached page content
  if (minimized) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-3 left-3 right-3 sm:left-auto sm:right-4 sm:w-auto z-[9998] flex items-center justify-between gap-3 rounded-xl bg-[#09243f] px-4 py-2.5 text-xs font-bold text-white shadow-xl border border-amber-400/60"
      >
        <div className="flex items-center gap-2 min-w-0">
          <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="truncate">इंटरनेट बंद आहे — ऑफलाईन मोड</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMinimized(false)}
            className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-amber-200 font-bold text-[11px] cursor-pointer"
          >
            माहिती पहा
          </button>
          <button
            type="button"
            onClick={handleRetryConnection}
            disabled={isChecking}
            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-[#09243f] font-extrabold text-[11px] cursor-pointer disabled:opacity-60"
          >
            {isChecking ? '...' : 'पुन्हा तपासा'}
          </button>
        </div>
      </div>
    );
  }

  // Full attractive Mahasangh Offline Screen with organization info
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="इंटरनेट संपर्क बंद आहे"
      className="fixed inset-0 z-[9999] bg-[#09243f]/75 flex items-center justify-center p-3 sm:p-5 overflow-y-auto mhs-modal-enter"
    >
      <div className="w-full max-w-[520px] bg-white rounded-3xl overflow-hidden border border-amber-200 shadow-2xl my-auto">
        {/* Mahasangh Identity Banner */}
        <div className="relative bg-gradient-to-br from-[#09243f] to-[#143760] text-white px-5 pt-6 pb-5 text-center border-b-[3px] border-[#efb24b]">
          <button
            type="button"
            onClick={() => setMinimized(true)}
            aria-label="ऑफलाईन सूचना लहान करा"
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white/90 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="w-16 h-16 sm:w-18 sm:h-18 mx-auto mb-2.5 rounded-full bg-white border-2 border-[#efb24b] p-1 shadow-md flex items-center justify-center">
            <img
              src="/logo-opt.webp"
              alt="महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/pwa-192x192.png';
              }}
              className="w-full h-full object-contain rounded-full"
            />
          </div>
          <p className="text-[11px] font-bold text-[#efb24b] tracking-wide">महाराष्ट्र राज्य</p>
          <h2 className="font-serifDevanagari text-lg sm:text-xl font-extrabold text-white leading-snug mt-0.5">
            केंद्रप्रमुख व अधिकारी महासंघ
          </h2>
          <p className="text-[11px] sm:text-xs text-slate-200 font-semibold mt-0.5">
            नोंदणी क्र. श्रमिक संघ – महा/एनएसके/एन/2427
          </p>
        </div>

        {/* Offline Notice + Actions + Organization Info */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <WifiOff className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-amber-950">
                इंटरनेट संपर्क बंद आहे
              </h3>
              <p className="text-xs sm:text-sm text-amber-900/90 mt-0.5 leading-relaxed">
                कृपया मोबाईल डेटा किंवा Wi-Fi सुरू करा. इंटरनेट सुरू होताच महासंघ ॲप आपोआप पुन्हा जोडले जाईल.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleRetryConnection}
              disabled={isChecking}
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#09243f] hover:bg-[#13355c] text-white font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 mhs-btn-press"
            >
              <RefreshCw className={`w-4 h-4 text-[#efb24b] ${isChecking ? 'animate-spin' : ''}`} />
              <span>{isChecking ? 'तपासत आहे...' : 'पुन्हा प्रयत्न करा (Retry)'}</span>
            </button>
            <button
              type="button"
              onClick={() => setMinimized(true)}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#09243f] font-bold text-xs sm:text-sm border border-slate-200 cursor-pointer"
            >
              सेव्ह माहिती पहा
            </button>
          </div>

          {retryFeedback && (
            <p className="text-center text-xs font-bold text-amber-800 -mt-1">{retryFeedback}</p>
          )}

          {/* Organization Overview Card */}
          <div className="rounded-2xl bg-[#faf8f4] border border-[#e6dccb] p-3.5 sm:p-4 space-y-2.5">
            <div className="text-xs sm:text-sm font-extrabold text-[#09243f] border-b border-[#e6dccb] pb-1.5">
              संघटना परिचय — संघटन · सन्मान · समर्पण
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              महाराष्ट्रातील ३४ जिल्हे व ३५०+ तालुक्यांतील केंद्रप्रमुख आणि शिक्षण विस्तार अधिकारी संवर्गाच्या हक्क, पदोन्नती, प्रशासकीय सक्षमीकरण व शैक्षणिक गुणवत्तेसाठी कार्यरत नोंदणीकृत महासंघ.
            </p>
            <div className="grid grid-cols-1 gap-1.5 text-xs pt-1 border-t border-dashed border-[#dfd3be]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-semibold">संस्थापक राज्याध्यक्ष</span>
                <span className="font-bold text-[#09243f]">श्री. राजेंद्र शिवाजी खैरनार</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-semibold">कार्यक्षेत्र</span>
                <span className="font-bold text-[#09243f]">महाराष्ट्र राज्य (३४ जिल्हे)</span>
              </div>
            </div>
            <div className="pt-2 border-t border-[#e6dccb] space-y-1 text-[11px] sm:text-xs text-slate-600">
              <div className="flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                <span>१३१, पाटणे, ता. मालेगाव, जि. नाशिक – ४२३२०३</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#09243f]">
                  <Phone className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  +91 9860704098
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#09243f]">
                  <Mail className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  mahasangh2026@gmail.com
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
