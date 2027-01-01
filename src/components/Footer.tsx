import React, { useState, useEffect, useRef } from 'react';
import { Eye, Phone, Users } from 'lucide-react';
import { ORG_DETAILS } from '../data/mahasanghData';
import { getVisitorCountsOncePerSession, getTodayISTString, getMsUntilNextISTMidnight, VisitorStats } from '../firebase';
import { AndroidAppLink } from './AndroidAppLink';

interface FooterProps {
  setCurrentTab?: (tab: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ setCurrentTab }) => {
  const adminTapCountRef = useRef<number>(0);
  const adminTapResetTimerRef = useRef<number | null>(null);
  const adminLongPressTimerRef = useRef<number | null>(null);
  const adminTriggeredByHoldRef = useRef<boolean>(false);

  const clearAdminTimers = () => {
    if (adminTapResetTimerRef.current !== null) {
      window.clearTimeout(adminTapResetTimerRef.current);
      adminTapResetTimerRef.current = null;
    }
    if (adminLongPressTimerRef.current !== null) {
      window.clearTimeout(adminLongPressTimerRef.current);
      adminLongPressTimerRef.current = null;
    }
  };

  const openAdminSecret = () => {
    clearAdminTimers();
    adminTapCountRef.current = 0;
    if (!setCurrentTab) return;
    setCurrentTab('admin');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleCreditPointerDown = () => {
    if (!setCurrentTab) return;
    adminTriggeredByHoldRef.current = false;
    if (adminLongPressTimerRef.current !== null) {
      window.clearTimeout(adminLongPressTimerRef.current);
    }
    adminLongPressTimerRef.current = window.setTimeout(() => {
      adminTriggeredByHoldRef.current = true;
      openAdminSecret();
    }, 3000);
  };

  const handleCreditPointerCancel = () => {
    if (adminLongPressTimerRef.current !== null) {
      window.clearTimeout(adminLongPressTimerRef.current);
      adminLongPressTimerRef.current = null;
    }
  };

  const handleCreditClick = () => {
    if (!setCurrentTab) return;
    if (adminTriggeredByHoldRef.current) {
      adminTriggeredByHoldRef.current = false;
      return;
    }
    if (adminTapResetTimerRef.current !== null) {
      window.clearTimeout(adminTapResetTimerRef.current);
    }
    const nextCount = adminTapCountRef.current + 1;
    adminTapCountRef.current = nextCount;
    if (nextCount >= 7) {
      openAdminSecret();
      return;
    }
    adminTapResetTimerRef.current = window.setTimeout(() => {
      adminTapCountRef.current = 0;
      adminTapResetTimerRef.current = null;
    }, 1500);
  };

  useEffect(() => {
    return () => {
      clearAdminTimers();
    };
  }, []);

  const [visitorStats, setVisitorStats] = useState<VisitorStats>(() => {
    try {
      localStorage.removeItem('mhs_visitor_stats_v1');
      localStorage.removeItem('mhs_visitor_stats');
      localStorage.removeItem('mhs_real_visit_count_v5');
      const todayStr = getTodayISTString();
      const raw = localStorage.getItem('mhs_real_visit_count_v6');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed.total === 'number') {
          return {
            today: parsed.date === todayStr && typeof parsed.today === 'number' ? Math.max(parsed.today, 1) : 1,
            total: parsed.total
          };
        }
      }
    } catch {
      // fallback
    }
    return { today: 1, total: 5155 };
  });

  useEffect(() => {
    let isMounted = true;
    let activeDateStr = getTodayISTString();
    let midnightTimer: number | undefined;

    const syncStats = () => {
      activeDateStr = getTodayISTString();
      getVisitorCountsOncePerSession()
        .then((stats) => {
          if (isMounted) {
            setVisitorStats(stats);
          }
        })
        .catch((err) => {
          console.warn('Visitor counter init error:', err);
        });
    };

    const scheduleMidnightReset = () => {
      if (midnightTimer) window.clearTimeout(midnightTimer);
      midnightTimer = window.setTimeout(() => {
        if (!isMounted) return;
        const newDateStr = getTodayISTString();
        if (newDateStr !== activeDateStr) {
          activeDateStr = newDateStr;
          setVisitorStats((prev) => ({ ...prev, today: 1 }));
          if (document.visibilityState === 'visible') {
            syncStats();
          }
        }
        scheduleMidnightReset();
      }, getMsUntilNextISTMidnight());
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        const currentStr = getTodayISTString();
        if (currentStr !== activeDateStr) {
          setVisitorStats((prev) => ({ ...prev, today: 1 }));
          syncStats();
          scheduleMidnightReset();
        }
      }
    };

    const scheduleInitialSync = () => {
      const w = window as unknown as {
        requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
        cancelIdleCallback?: (id: number) => void;
      };
      if (typeof w.requestIdleCallback === 'function') {
        const idleId = w.requestIdleCallback(() => {
          if (isMounted) syncStats();
        }, { timeout: 1800 });
        return () => w.cancelIdleCallback?.(idleId);
      }
      const timerId = window.setTimeout(() => {
        if (isMounted) syncStats();
      }, 1400);
      return () => window.clearTimeout(timerId);
    };

    const cancelInitialSync = scheduleInitialSync();
    scheduleMidnightReset();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      cancelInitialSync();
      if (midnightTimer) window.clearTimeout(midnightTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  return (
    <footer className="bg-gradient-to-r from-[#132b52] via-[#193568] to-[#132b52] text-slate-200 py-2.5 text-xs border-t-2 border-amber-500/80">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-center justify-between gap-2">
        {/* Sole Authorized Copyright Line */}
        <div className="text-center md:text-left text-slate-200 text-xs sm:text-sm font-medium">
          © 2026 {ORG_DETAILS.name}. सर्व हक्क राखीव.
        </div>

        {/* Technical Assistance Credit (Hidden Super Admin trigger: 7 rapid clicks or 3s hold) */}
        <div className="text-center text-slate-300 text-[11px] sm:text-xs font-medium flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5">
          <span
            onClick={handleCreditClick}
            onPointerDown={handleCreditPointerDown}
            onPointerUp={handleCreditPointerCancel}
            onPointerLeave={handleCreditPointerCancel}
            onPointerCancel={handleCreditPointerCancel}
            onContextMenu={(e) => e.preventDefault()}
            className="select-none touch-manipulation"
          >
            तांत्रिक सहाय्य:{' '}
            <span className="text-amber-300 font-semibold">श्री. पदमाकर चंद्रकांत शिंदे</span>
          </span>
          <span className="text-slate-500" aria-hidden="true">
            ·
          </span>
          <a
            href="tel:7219123699"
            className="inline-flex items-center gap-1 font-mono font-bold text-amber-200 hover:text-white transition-colors"
          >
            <Phone className="w-3 h-3 shrink-0" />
            <span>7219123699</span>
          </a>
        </div>

        {/* Minimal High-Efficiency Zero-Quota Visitor Counter */}
        <div className="flex items-center gap-2 bg-[#0e2140]/90 px-2.5 py-1 rounded-lg border border-white/15 text-[11px] sm:text-xs shadow-inner">
          <div className="flex items-center gap-1 text-amber-400 font-bold">
            <Eye className="w-3 h-3 text-amber-400 shrink-0" />
            <span>आजच्या भेटी:</span>
            <span className="font-mono text-white bg-white/10 px-1.5 py-0.5 rounded font-bold">
              {visitorStats.today.toLocaleString('en-IN')}
            </span>
          </div>

          <span className="text-slate-600 font-black">|</span>

          <div className="flex items-center gap-1 text-emerald-400 font-bold">
            <Users className="w-3 h-3 text-emerald-400 shrink-0" />
            <span>एकूण भेटी:</span>
            <span className="font-mono text-white bg-white/10 px-1.5 py-0.5 rounded font-bold">
              {visitorStats.total.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Clear Non-Government Entity Disclaimer & Privacy Policy Link */}
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 mt-2 pt-2 border-t border-white/15 text-[11px] text-slate-300 leading-snug flex flex-col md:flex-row items-center justify-between gap-1.5">
        <p className="text-center md:text-left">
          <strong className="text-amber-300">Disclaimer:</strong> हे संकेतस्थळ/ॲप कोणत्याही शासकीय संस्थेचे किंवा महाराष्ट्र शासनाचे प्रतिनिधित्व करत नसून हे नोंदणीकृत कर्मचारी संघटनेचे माहिती पोर्टल आहे.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 shrink-0">
          <AndroidAppLink variant="footer" />
          {setCurrentTab && (
            <button
              type="button"
              onClick={() => {
                setCurrentTab('privacy');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-white hover:text-amber-200 underline font-semibold cursor-pointer shrink-0"
            >
              Privacy &amp; Disclaimer Policy
            </button>
          )}
        </div>
      </div>
    </footer>
  );
};
