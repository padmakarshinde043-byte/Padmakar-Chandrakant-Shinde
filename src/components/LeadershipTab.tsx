import React, { useState, useEffect, useMemo } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import {
  Leader,
  DEFAULT_AUTHORITATIVE_LEADERS
} from '../data/mahasanghData';
import { fetchDynamicLeaders } from '../services/rkFirebaseService';

export type LeadershipSectionMode = 'state' | 'women' | 'division';

interface LeadershipTabProps {
  mode?: LeadershipSectionMode;
  setCurrentTab: (tab: string) => void;
}

const DYNAMIC_LEADERSHIP_STORAGE_KEY = 'mahasangh_dynamic_leadership_v1';

interface CapsulePalette {
  containerBg: string;
  headerText: string;
  accentBar: string;
  dividerVia: string;
}

// Soft professional office palette rotation (light, dignified tints with glossy top highlight — zero backdrop-blur for lag-free scroll)
const CAPSULE_PALETTES: CapsulePalette[] = [
  {
    containerBg: 'bg-gradient-to-b from-[#fffdf8] via-[#fcf7eb] to-[#f7edd9] border-[#e7d6b5]',
    headerText: 'text-[#87500b]',
    accentBar: 'from-amber-300/60 via-amber-500/85 to-amber-300/60',
    dividerVia: 'via-amber-400/60',
  },
  {
    containerBg: 'bg-gradient-to-b from-[#f9fbff] via-[#eff5fd] to-[#e4edf9] border-[#c7d7ed]',
    headerText: 'text-[#1b4677]',
    accentBar: 'from-sky-300/60 via-sky-600/80 to-sky-300/60',
    dividerVia: 'via-sky-400/55',
  },
  {
    containerBg: 'bg-gradient-to-b from-[#f7fcf9] via-[#ecf7f1] to-[#e1efe7] border-[#c2decd]',
    headerText: 'text-[#19563c]',
    accentBar: 'from-emerald-300/60 via-emerald-600/75 to-emerald-300/60',
    dividerVia: 'via-emerald-400/55',
  },
  {
    containerBg: 'bg-gradient-to-b from-[#fcfaff] via-[#f3effb] to-[#eae3f5] border-[#d5cbe6]',
    headerText: 'text-[#4c3673]',
    accentBar: 'from-violet-300/60 via-violet-600/75 to-violet-300/60',
    dividerVia: 'via-violet-400/55',
  },
  {
    containerBg: 'bg-gradient-to-b from-[#fcfaf6] via-[#f5efe5] to-[#ece3d4] border-[#dbd0bc]',
    headerText: 'text-[#5b4831]',
    accentBar: 'from-stone-300/70 via-stone-500/80 to-stone-300/70',
    dividerVia: 'via-stone-400/60',
  },
];

const SECTION_META: Record<
  LeadershipSectionMode,
  {
    eyebrow: string;
    pageTitle: string;
    subtitle: string;
    sectionTitle: string;
    emptyText: string;
  }
> = {
  state: {
    eyebrow: 'राज्य नेतृत्व व कार्यकारिणी',
    pageTitle: 'राज्य नेतृत्व',
    subtitle: 'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाची राज्य कार्यकारिणी',
    sectionTitle: 'राज्य कार्यकारिणी',
    emptyText: 'राज्य कार्यकारिणीचे पदाधिकारी लवकरच जोडले जातील. (आपण ॲडमिन पॅनलमधून नवीन पदाधिकारी जोडू शकता)',
  },
  women: {
    eyebrow: 'महिला आघाडी राज्य नेतृत्व',
    pageTitle: 'महिला आघाडी',
    subtitle: 'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाची महिला आघाडी राज्य कार्यकारिणी',
    sectionTitle: 'महिला आघाडी राज्य कार्यकारिणी',
    emptyText: 'महिला आघाडी राज्य कार्यकारिणीचे पदाधिकारी लवकरच जोडले जातील. (आपण ॲडमिन पॅनलमधून नवीन पदाधिकारी जोडू शकता)',
  },
  division: {
    eyebrow: 'विभागीय नेतृत्व व समन्वय',
    pageTitle: 'विभाग नेतृत्व',
    subtitle: 'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाची विभागीय कार्यकारिणी व समन्वयक',
    sectionTitle: 'विभागीय कार्यकारिणी',
    emptyText: 'विभागीय कार्यकारिणीचे पदाधिकारी लवकरच जोडले जातील. (आपण ॲडमिन पॅनलमधून नवीन पदाधिकारी जोडू शकता)',
  },
};

const MARATHI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];
const toMarathiNum = (n: number): string =>
  String(n)
    .split('')
    .map((ch) => {
      const code = ch.charCodeAt(0) - 48;
      return code >= 0 && code <= 9 ? MARATHI_DIGITS[code] : ch;
    })
    .join('');

export const LeadershipTab: React.FC<LeadershipTabProps> = ({ mode = 'state', setCurrentTab }) => {
  const [allLeaders, setAllLeaders] = useState<Leader[]>(() => {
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
      console.warn('Error loading leaders from Firebase:', e);
    }
  };

  useEffect(() => {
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

  const sectionLeaders = useMemo(() => {
    if (mode === 'women') {
      return allLeaders.filter((l) => l.category === 'महिला आघाडी राज्य कार्यकारिणी');
    }
    if (mode === 'division') {
      return allLeaders.filter(
        (l) =>
          l.category === 'विभागीय समन्वयक' ||
          l.category === 'विभागीय कार्यकारिणी' ||
          l.category === 'division'
      );
    }
    return allLeaders.filter(
      (l) => l.category === 'राज्य कार्यकारिणी' || l.category === 'state' || !l.category
    );
  }, [allLeaders, mode]);

  // Split leaders into 4-member capsule rows for clear, glanceable visual separation
  const leaderCapsuleGroups = useMemo(() => {
    const groups: Leader[][] = [];
    for (let i = 0; i < sectionLeaders.length; i += 4) {
      groups.push(sectionLeaders.slice(i, i + 4));
    }
    return groups;
  }, [sectionLeaders]);

  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const meta = SECTION_META[mode];

  const renderLeaderCard = (
    leader: Leader,
    palette: CapsulePalette,
    globalIndex: number,
    hideRegion = false
  ) => {
    const cleanRegion = (leader.region || '').trim();
    const showRegion = !hideRegion && Boolean(cleanRegion && cleanRegion !== '.' && cleanRegion !== '-');
    const photoKey = `${leader.id || leader.name}-${globalIndex}`;
    const showPhoto = Boolean(leader.photo && !failedImages[photoKey]);

    return (
      <div
        key={(leader.id || leader.name) + (leader.region || '') + globalIndex}
        className="relative rounded-2xl bg-gradient-to-b from-white via-white to-[#f8fafc] border border-white ring-1 ring-slate-200/85 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_4px_12px_-5px_rgba(15,23,42,0.10)] hover:ring-amber-400/90 hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_22px_-6px_rgba(15,23,42,0.14)] mhs-card-interactive flex flex-col items-center px-2.5 py-3 sm:px-3.5 sm:py-3.5 text-center group"
      >
        {/* Lightweight Glossy Specular Accent */}
        <div className={`w-12 h-0.5 rounded-full bg-gradient-to-r ${palette.accentBar} mb-2 opacity-80`} />

        {/* Well-Proportioned Portrait Frame — fills card width cleanly without excessive blank margins */}
        <div className="w-full max-w-[140px] sm:max-w-[172px] lg:max-w-[184px] aspect-[4/4.2] mx-auto rounded-xl bg-slate-100 flex items-center justify-center mb-2.5 overflow-hidden border border-amber-200/80 group-hover:border-amber-400 transition-colors shadow-[0_2px_8px_rgba(15,23,42,0.08)] shrink-0">
          {showPhoto ? (
            <img
              src={leader.photo}
              alt={leader.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() =>
                setFailedImages((prev) => (prev[photoKey] ? prev : { ...prev, [photoKey]: true }))
              }
              className="w-full h-full object-cover object-top"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 bg-gradient-to-b from-slate-50 to-slate-100 px-1">
              <ImageIcon className="w-7 h-7 opacity-45" />
              <span className="text-[11px] font-semibold mt-1 text-slate-400">फोटो नाही</span>
            </div>
          )}
        </div>

        {/* High-Legibility Name, Role & Region */}
        <div className="flex-1 w-full flex flex-col justify-start space-y-0.5">
          <h4 className="font-serifDevanagari text-[15px] sm:text-[17px] font-extrabold text-[#0b1e36] leading-snug group-hover:text-[#9a4a09] transition-colors">
            {leader.name}
          </h4>
          <p className="text-xs sm:text-[13px] font-bold text-[#9a4a09] leading-snug">
            {leader.role}
          </p>
          {showRegion && (
            <p className="text-[11px] sm:text-xs font-semibold text-slate-600 leading-snug">
              {cleanRegion}
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="bg-gradient-to-b from-[#f3f5f8] via-[#f7f8fa] to-[#eef1f6] pt-2 pb-10 text-slate-800 mhs-tab-enter">
      {/* Page Header */}
      <div className="max-w-[1200px] mx-auto px-3 sm:px-6 mb-4">
        <div className="bg-gradient-to-b from-white to-[#fafbfd] rounded-2xl border border-slate-200/90 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_4px_14px_-6px_rgba(15,23,42,0.08)] px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-serifDevanagari text-xl sm:text-2xl font-extrabold text-[#0b1e36]">
              {meta.pageTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 font-medium mt-0.5">
              {meta.sectionTitle}
              <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
              <span className="tabular-nums font-semibold text-[#0b1e36]">
                एकूण {toMarathiNum(sectionLeaders.length)} पदाधिकारी
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCurrentTab('district_leadership');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="self-start sm:self-auto px-4 py-2 rounded-xl bg-[#0b1e36] hover:bg-[#132f52] text-amber-300 font-bold text-xs sm:text-sm border border-amber-500/40 shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 mhs-btn-press"
          >
            जिल्हा पदाधिकारी पहा →
          </button>
        </div>
      </div>

      {/* 4-Post Soft Glossy Capsule Rows */}
      <div className="max-w-[1200px] mx-auto px-3 sm:px-6">
        {leaderCapsuleGroups.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-10 text-center text-sm sm:text-base text-slate-500 shadow-xs">
            {meta.emptyText}
          </div>
        ) : (
          <div>
            {leaderCapsuleGroups.map((group, groupIndex) => {
              const palette = CAPSULE_PALETTES[groupIndex % CAPSULE_PALETTES.length];
              const hasNextGroup = groupIndex < leaderCapsuleGroups.length - 1;
              const nextPalette = CAPSULE_PALETTES[(groupIndex + 1) % CAPSULE_PALETTES.length];

              // For Division mode, lift shared division name into centered bold capsule header & omit repeating it under each card
              const uniqueDivisionRegions =
                mode === 'division'
                  ? Array.from(
                      new Set(
                        group
                          .map((l) => (l.region || '').trim())
                          .filter((r) => r && r !== '.' && r !== '-')
                      )
                    )
                  : [];
              const isSingleDivisionCapsule = mode === 'division' && uniqueDivisionRegions.length === 1;
              const capsuleHeaderText =
                mode === 'division'
                  ? uniqueDivisionRegions.length > 0
                    ? uniqueDivisionRegions.join(' · ')
                    : meta.sectionTitle
                  : meta.sectionTitle;

              return (
                <React.Fragment key={`capsule-row-${groupIndex}`}>
                  {/* Soft Office-Tinted 4-Member Capsule */}
                  <section
                    className={`rounded-[24px] sm:rounded-[32px] border p-3 sm:p-4 ${palette.containerBg} shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_8px_22px_-12px_rgba(15,23,42,0.14)]`}
                  >
                    {/* Capsule Header: Centered Bold Division Name on Division Page, Right-Aligned Section Label on State & Women Pages */}
                    <div
                      className={`flex items-center px-1.5 pb-2 mb-2.5 border-b border-slate-900/[0.06] ${
                        mode === 'division' ? 'justify-center' : 'justify-end'
                      }`}
                    >
                      <span
                        className={
                          mode === 'division'
                            ? 'font-serifDevanagari text-sm sm:text-base font-extrabold text-[#0b1e36] text-center tracking-wide'
                            : `text-[11px] sm:text-xs font-bold ${palette.headerText}`
                        }
                      >
                        {capsuleHeaderText}
                      </span>
                    </div>

                    {/* 4-Column Desktop / 2-Column Mobile Grid */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                      {group.map((leader, idxInGroup) =>
                        renderLeaderCard(
                          leader,
                          palette,
                          groupIndex * 4 + idxInGroup,
                          isSingleDivisionCapsule
                        )
                      )}
                    </div>
                  </section>

                  {/* Clean Ornamental Separator Between 4-Post Capsules (No Group Numbers) */}
                  {hasNextGroup && (
                    <div className="my-4 sm:my-6 flex items-center justify-center gap-3 px-6" aria-hidden="true">
                      <div className={`h-px flex-1 bg-gradient-to-r from-transparent ${palette.dividerVia} to-slate-300/70`} />
                      <div className="flex items-center gap-2 text-amber-600/75 text-[10px] select-none">
                        <span>◆</span>
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
                        <span>◆</span>
                      </div>
                      <div className={`h-px flex-1 bg-gradient-to-l from-transparent ${nextPalette.dividerVia} to-slate-300/70`} />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
