import React from 'react';
import { Scale, Compass, Image as ImageIcon } from 'lucide-react';
import {
  Leader,
  DEFAULT_AUTHORITATIVE_LEADERS,
  DEFAULT_MARGDARSHAK_SEED,
  isValidLeaderRecord,
  isLegalAdvisorLeader,
  isMargdarshakLeader,
} from '../data/mahasanghData';
import { fetchDynamicLeaders } from '../services/rkFirebaseService';

const DYNAMIC_LEADERSHIP_STORAGE_KEY = 'mahasangh_dynamic_leadership_v1';

export const AdvisoryBoardTab: React.FC = () => {
  const [allLeaders, setAllLeaders] = React.useState<Leader[]>(() => {
    try {
      const stored = localStorage.getItem(DYNAMIC_LEADERSHIP_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch {}
    return DEFAULT_AUTHORITATIVE_LEADERS;
  });

  const loadLeaders = async (force = false) => {
    try {
      const remoteLeaders = await fetchDynamicLeaders(force);
      if (remoteLeaders && remoteLeaders.length > 0) {
        setAllLeaders(remoteLeaders);
        localStorage.setItem(DYNAMIC_LEADERSHIP_STORAGE_KEY, JSON.stringify(remoteLeaders));
      }
    } catch (e) {
      console.warn('Error loading advisory board leaders:', e);
    }
  };

  React.useEffect(() => {
    loadLeaders(false);
    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail) && detail.length > 0) {
        setAllLeaders(detail);
        try {
          localStorage.setItem(DYNAMIC_LEADERSHIP_STORAGE_KEY, JSON.stringify(detail));
        } catch {}
      } else {
        loadLeaders(true);
      }
    };
    window.addEventListener('mahasangh_leadership_updated', onUpdated);
    return () => window.removeEventListener('mahasangh_leadership_updated', onUpdated);
  }, []);

  const legalAdvisors = allLeaders.filter(
    (l) => isLegalAdvisorLeader(l) && isValidLeaderRecord(l)
  );

  const dbMargdarshak = allLeaders.filter((l) => isMargdarshakLeader(l));
  const margdarshakList = dbMargdarshak.length > 0 ? dbMargdarshak : DEFAULT_MARGDARSHAK_SEED;

  const CAPSULE_CYCLE = ['mhs-glossy-sky', 'mhs-glossy-amber', 'mhs-glossy-emerald', 'mhs-glossy-indigo'] as const;

  const renderPersonCard = (leader: Leader, coreTeamOnlyName = false, index = 0) => (
    <div
      key={(leader.id || leader.name) + (leader.region || '')}
      className={`${CAPSULE_CYCLE[index % CAPSULE_CYCLE.length]} mhs-card-interactive rounded-[22px] flex flex-col items-center p-3.5 text-center group overflow-hidden`}
    >
      <div
        className={
          coreTeamOnlyName
            ? 'w-28 h-32 sm:w-36 sm:h-40 lg:w-40 lg:h-44 mx-auto bg-slate-100 flex items-center justify-center mb-2.5 rounded-xl overflow-hidden border border-white ring-1 ring-slate-200/80 shadow-xs relative shrink-0'
            : 'w-full h-48 sm:h-60 lg:h-64 bg-slate-100 flex items-center justify-center mb-3 rounded-xl overflow-hidden border border-white ring-1 ring-slate-200/80 shadow-xs relative shrink-0'
        }
      >
        {leader.photo ? (
          <img
            src={leader.photo}
            alt={leader.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 bg-gradient-to-b from-slate-50 to-slate-100 px-1">
            <ImageIcon className={coreTeamOnlyName ? 'w-7 h-7 opacity-45' : 'w-9 h-9 opacity-45'} />
            <span className={coreTeamOnlyName ? 'text-[11px] font-semibold mt-1 text-slate-500' : 'text-xs font-semibold mt-1.5 text-slate-500'}>
              फोटो उपलब्ध नाही
            </span>
          </div>
        )}
      </div>

      <div className="flex-1 w-full space-y-1 flex flex-col justify-center">
        <h3 className="font-serifDevanagari text-base sm:text-lg font-bold text-[#0b1e36] leading-snug group-hover:text-amber-800 transition-colors">
          {leader.name}
        </h3>
        {!coreTeamOnlyName && (
          <>
            <p className="text-sm sm:text-base font-bold text-amber-800 tracking-wide">
              {leader.role}
            </p>
            {leader.region && leader.region !== '.' && (
              <p className="text-sm font-medium text-slate-600">
                {leader.region}
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="bg-[#f3f6fb] pt-1.5 pb-8 text-slate-800">
      {/* Page Header */}
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 mb-2.5">
        <div className="border-b border-[#102a43]/30 pb-2">
          <h1 className="font-serifDevanagari text-xl sm:text-2xl font-extrabold text-[#0b1e36]">
            राज्य सल्लागार मंडळ
          </h1>
        </div>
      </div>

      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 space-y-10">
        {/* १. वरचा विभाग: कायदेविषयक सल्लागार */}
        <section className="mhs-glossy-white p-6 sm:p-8 rounded-[26px]">
          <div className="pb-4 mb-6 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl mhs-icon-navy text-[#f7c867] flex items-center justify-center shrink-0">
                <Scale className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#0b1e36]">
                  कायदेविषयक सल्लागार
                </h2>
                <p className="text-sm text-slate-600">
                  महासंघाचे न्यायालयीन व सेवाविषयक कायदेशीर सल्लागार
                </p>
              </div>
            </div>
            <span className="text-sm font-semibold text-slate-600 tabular-nums">
              एकूण: {legalAdvisors.length}
            </span>
          </div>

          {legalAdvisors.length > 0 ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
              {legalAdvisors.map((leader, idx) => renderPersonCard(leader, false, idx))}
            </div>
          ) : (
            <div className="py-10 text-center text-slate-500 text-sm sm:text-base bg-slate-50 rounded-xl border border-dashed border-slate-200">
              कायदेविषयक सल्लागार माहिती अद्ययावत केली जात आहे.
            </div>
          )}
        </section>

        {/* 2. खालचा विभाग: राज्य कोअर टीम */}
        <section className="mhs-glossy-white p-6 sm:p-8 rounded-[26px]">
          <div className="pb-4 mb-6 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl mhs-icon-amber text-white flex items-center justify-center shrink-0">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#0b1e36]">
                  राज्य कोअर टीम
                </h2>
                <p className="text-sm text-slate-600">
                  महासंघाची राज्य कोअर टीम
                </p>
              </div>
            </div>
            <span className="text-sm font-semibold text-slate-600 tabular-nums">
              एकूण: {margdarshakList.length}
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {margdarshakList.map((leader, idx) => renderPersonCard(leader, true, idx))}
          </div>
        </section>
      </div>
    </div>
  );
};
