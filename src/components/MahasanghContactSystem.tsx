import React, { useEffect, useMemo, useState } from 'react';
import {
  Phone,
  Search,
  ChevronDown,
  ChevronUp,
  MapPin,
  RefreshCw,
  X,
  Users,
  PhoneCall,
} from 'lucide-react';
import {
  MAHARASHTRA_36_DISTRICTS,
  OfficialMember,
  AppointedPostItem,
} from '../data/rkMaharashtraData';
import { MembershipApplication } from '../data/mahasanghData';
import {
  MahasanghContactEntry,
  ContactGenderFilter,
  buildDistrictContactDirectory,
  filterContactDirectoryByGender,
  filterDistrictContactDirectory,
  buildTelHref,
  buildWhatsAppHref,
} from '../utils/mahasanghContactBuilder';

interface MahasanghContactSystemProps {
  selectedDistrict: string;
  onDistrictChange: (district: string) => void;
  officials: OfficialMember[];
  postsList: AppointedPostItem[];
  approvedMembers: MembershipApplication[];
  isLoadingMembers: boolean;
  membersError?: string;
  onRefreshDistrict: () => void;
  enableGenderFilter?: boolean;
  defaultGenderFilter?: ContactGenderFilter;
  headerSubtitle?: string;
}

const WhatsAppGlyph: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2zm5.82 13.97c-.24.68-1.42 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-2.99 0-1.42.74-2.12 1.01-2.41.26-.29.58-.36.77-.36.19 0 .39 0 .56.01.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.2-.14.31-.29.48-.14.17-.31.38-.44.51-.14.14-.29.3-.13.59.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.63-.07.17-.2.72-.84.91-1.13.19-.29.39-.24.65-.14.26.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.69-.17 1.37z" />
  </svg>
);

function formatSerial(num: number): string {
  return String(num).padStart(2, '0');
}

const MobileContactRow: React.FC<{ entry: MahasanghContactEntry }> = ({ entry }) => {
  const telHref = buildTelHref(entry.mobileDigits);
  const waHref = buildWhatsAppHref(entry.mobileDigits);

  return (
    <div className="px-3 py-3 border-b border-slate-200/80 bg-white hover:bg-slate-50/70 transition-colors">
      {/* Row 1: Sr. No + Full Name + Designation */}
      <div className="flex items-baseline gap-2">
        <span className="text-xs font-bold text-slate-400 tabular-nums shrink-0 w-6">
          {formatSerial(entry.srNo)}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-bold text-slate-900 text-[15px] leading-snug break-words">
              {entry.fullName}
            </span>
            <span
              className={`text-xs font-semibold leading-snug ${
                entry.isTopStateRank
                  ? 'text-[#9a6700]'
                  : entry.isOfficial
                    ? 'text-[#193568]'
                    : 'text-slate-500'
              }`}
            >
              · {entry.roleLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Center & Taluka directly alongside/in front of tappable Mobile Number + Call + WhatsApp */}
      <div className="mt-2 pl-8 flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1 text-xs text-slate-600 leading-snug break-words">
          {entry.locationLine}
        </div>

        {telHref ? (
          <div className="shrink-0 flex items-center gap-1.5">
            <a
              href={telHref}
              className="min-h-[44px] px-2.5 rounded-lg bg-[#193568] hover:bg-[#11254a] active:scale-[0.98] text-white text-xs font-semibold tabular-nums inline-flex items-center gap-1.5 whitespace-nowrap transition-transform"
              title={`${entry.fullName} यांना थेट कॉल करा`}
            >
              <Phone className="w-3.5 h-3.5 text-[#efb24b] shrink-0" />
              <span>{entry.displayMobile}</span>
            </a>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${entry.fullName} यांना WhatsApp संदेश`}
                title="WhatsApp संदेश पाठवा"
                className="min-h-[44px] min-w-[44px] rounded-lg bg-emerald-50 hover:bg-emerald-100 active:scale-[0.98] border border-emerald-200 text-emerald-700 inline-flex items-center justify-center shrink-0 transition-colors"
              >
                <WhatsAppGlyph className="w-[18px] h-[18px]" />
              </a>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400 shrink-0">नंबर उपलब्ध नाही</span>
        )}
      </div>
    </div>
  );
};

const DesktopContactTable: React.FC<{ entries: MahasanghContactEntry[] }> = ({ entries }) => {
  return (
    <div className="hidden md:block overflow-x-auto">
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
            <th className="py-2.5 px-3 w-14 text-center">अ.क्र.</th>
            <th className="py-2.5 px-3">व्यक्तीचे नाव</th>
            <th className="py-2.5 px-3">संघटनेतील पद</th>
            <th className="py-2.5 px-3">केंद्र व तालुका</th>
            <th className="py-2.5 px-3 text-right w-56">मोबाईल नंबर (थेट कॉल)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {entries.map((entry) => {
            const telHref = buildTelHref(entry.mobileDigits);
            const waHref = buildWhatsAppHref(entry.mobileDigits);
            return (
              <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="py-2.5 px-3 text-center text-xs font-bold text-slate-500 tabular-nums">
                  {formatSerial(entry.srNo)}
                </td>
                <td className="py-2.5 px-3 font-bold text-slate-900">{entry.fullName}</td>
                <td className="py-2.5 px-3">
                  <span
                    className={`font-semibold ${
                      entry.isTopStateRank
                        ? 'text-[#9a6700]'
                        : entry.isOfficial
                          ? 'text-[#193568]'
                          : 'text-slate-600'
                    }`}
                  >
                    {entry.roleLabel}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-slate-600 text-xs sm:text-sm">
                  {entry.locationLine}
                </td>
                <td className="py-2.5 px-3">
                  <div className="flex items-center justify-end gap-1.5">
                    {telHref ? (
                      <>
                        <a
                          href={telHref}
                          className="min-h-[38px] px-3 rounded-lg bg-[#193568] hover:bg-[#11254a] text-white text-xs font-semibold tabular-nums inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                          title={`${entry.fullName} यांना थेट कॉल करा`}
                        >
                          <Phone className="w-3.5 h-3.5 text-[#efb24b] shrink-0" />
                          <span>{entry.displayMobile}</span>
                        </a>
                        {waHref && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${entry.fullName} यांना WhatsApp संदेश`}
                            title="WhatsApp संदेश पाठवा"
                            className="min-h-[38px] min-w-[38px] rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 inline-flex items-center justify-center shrink-0 transition-colors"
                          >
                            <WhatsAppGlyph className="w-4 h-4" />
                          </a>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-slate-400">नंबर नाही</span>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export const MahasanghContactSystem: React.FC<MahasanghContactSystemProps> = ({
  selectedDistrict,
  onDistrictChange,
  officials,
  postsList,
  approvedMembers,
  isLoadingMembers,
  membersError,
  onRefreshDistrict,
  enableGenderFilter = false,
  defaultGenderFilter = 'all',
  headerSubtitle,
}) => {
  const [contactSearch, setContactSearch] = useState<string>('');
  const [genderFilter, setGenderFilter] = useState<ContactGenderFilter>(defaultGenderFilter);
  const [expandedTalukas, setExpandedTalukas] = useState<Record<string, boolean>>({});

  // Reset open taluka accordions when district or gender filter switches
  useEffect(() => {
    setExpandedTalukas({});
  }, [selectedDistrict, genderFilter]);

  const rawDirectory = useMemo(
    () =>
      buildDistrictContactDirectory({
        district: selectedDistrict,
        officials,
        approvedMembers,
        postsList,
      }),
    [selectedDistrict, officials, approvedMembers, postsList]
  );

  const genderScopedDirectory = useMemo(
    () =>
      enableGenderFilter
        ? filterContactDirectoryByGender(rawDirectory, genderFilter)
        : rawDirectory,
    [rawDirectory, enableGenderFilter, genderFilter]
  );

  const filteredDirectory = useMemo(
    () => filterDistrictContactDirectory(genderScopedDirectory, contactSearch),
    [genderScopedDirectory, contactSearch]
  );

  const isSearching = contactSearch.trim().length > 0;
  const activeGenderLabel =
    !enableGenderFilter || genderFilter === 'all'
      ? ''
      : genderFilter === 'female'
        ? 'महिला '
        : 'पुरुष ';

  const toggleTaluka = (talukaName: string) => {
    setExpandedTalukas((prev) => ({
      ...prev,
      [talukaName]: !prev[talukaName],
    }));
  };

  const allTalukasExpanded =
    filteredDirectory.talukaGroups.length > 0 &&
    filteredDirectory.talukaGroups.every((g) => Boolean(expandedTalukas[g.taluka]));

  const handleToggleAllTalukas = () => {
    if (allTalukasExpanded) {
      setExpandedTalukas({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const g of filteredDirectory.talukaGroups) {
      next[g.taluka] = true;
    }
    setExpandedTalukas(next);
  };

  return (
    <section
      aria-label="महासंघ संपर्क प्रणाली"
      className="bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden"
    >
      {/* Institutional Navy + Gold Top Header */}
      <div className="bg-[#193568] text-white px-4 sm:px-5 py-3.5 border-b-2 border-[#efb24b] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-[#efb24b] shrink-0" />
            <h2 className="font-serifDevanagari text-lg sm:text-xl font-bold text-white truncate">
              महासंघ संपर्क प्रणाली
            </h2>
          </div>
          <p className="text-xs text-slate-200 mt-0.5">
            {headerSubtitle ||
              'जिल्हा निहाय पदाधिकारी (रँकनुसार) व तालुकावार सदस्य थेट संपर्क निर्देशिका'}
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshDistrict}
          disabled={isLoadingMembers}
          className="min-h-[40px] px-3 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors disabled:opacity-60"
          title="या जिल्ह्याची संपर्क यादी ताजी करा"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#efb24b] ${isLoadingMembers ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">ताजे करा</span>
        </button>
      </div>

      {/* Compact Mobile-First Filter Bar: District Dropdown + Gender Filter + Quick Search */}
      <div className="p-3 sm:p-4 bg-slate-50 border-b border-slate-200 space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          {/* District Filter */}
          <div className={enableGenderFilter ? 'sm:col-span-4' : 'sm:col-span-5'}>
            <label
              htmlFor="president-contact-district"
              className="block text-[11px] font-bold text-slate-600 mb-1"
            >
              जिल्हा निवडा (सर्व जिल्हे)
            </label>
            <select
              id="president-contact-district"
              value={selectedDistrict}
              onChange={(e) => onDistrictChange(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-[#193568] focus:outline-none focus:border-[#193568] cursor-pointer"
            >
              {MAHARASHTRA_36_DISTRICTS.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>
          </div>

          {/* Gender Filter (महिला Default / सर्व / पुरुष) */}
          {enableGenderFilter && (
            <div className="sm:col-span-4">
              <span className="block text-[11px] font-bold text-slate-600 mb-1">
                संपर्क यादी फिल्टर (लिंगनुसार)
              </span>
              <div
                role="group"
                aria-label="संपर्क यादी फिल्टर"
                className="grid grid-cols-3 min-h-[44px] p-1 bg-white border border-slate-300 rounded-lg gap-1"
              >
                {(
                  [
                    { key: 'female', label: 'महिला' },
                    { key: 'all', label: 'सर्व' },
                    { key: 'male', label: 'पुरुष' },
                  ] as const
                ).map((opt) => {
                  const isActive = genderFilter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setGenderFilter(opt.key)}
                      aria-pressed={isActive}
                      className={`rounded-md text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#193568] text-white shadow-2xs'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Search Box */}
          <div className={enableGenderFilter ? 'sm:col-span-4' : 'sm:col-span-7'}>
            <label
              htmlFor="president-contact-search"
              className="block text-[11px] font-bold text-slate-600 mb-1"
            >
              जलद शोध (नाव, पद, तालुका, केंद्र किंवा नंबर)
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="president-contact-search"
                type="text"
                value={contactSearch}
                onChange={(e) => setContactSearch(e.target.value)}
                placeholder="उदा. नाव, तालुका किंवा मोबाईल..."
                className="w-full min-h-[44px] pl-9 pr-10 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#193568]"
              />
              {contactSearch && (
                <button
                  type="button"
                  onClick={() => setContactSearch('')}
                  aria-label="शोध पुसा"
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Clean Unboxed Summary Strip with Middle-Dot Separators */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs sm:text-sm text-slate-700 tabular-nums">
          <div>
            जिल्हा: <strong className="text-[#193568]">{selectedDistrict}</strong> · {activeGenderLabel}पदाधिकारी:{' '}
            <strong className="text-[#193568]">{filteredDirectory.totalOfficials}</strong> · {activeGenderLabel}सदस्य:{' '}
            <strong className="text-[#193568]">
              {isLoadingMembers ? '...' : filteredDirectory.totalMembers}
            </strong>{' '}
            · तालुके: <strong className="text-[#193568]">{filteredDirectory.totalTalukas}</strong>
          </div>
          {isSearching && (
            <button
              type="button"
              onClick={() => setContactSearch('')}
              className="text-xs font-semibold text-[#193568] hover:underline cursor-pointer"
            >
              शोध पुसा
            </button>
          )}
        </div>
      </div>

      {/* SECTION 1: Ranked Office Bearers (Starting from राज्य प्रतिनिधी) */}
      <div>
        <div className="px-3.5 sm:px-4 py-2.5 bg-[#f5f7fa] border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-bold text-[#193568] flex items-center gap-1.5">
            <Users className="w-4 h-4 text-[#c88a1e] shrink-0" />
            <span>
              {activeGenderLabel
                ? `${activeGenderLabel}पदाधिकारी यादी (रँकनुसार)`
                : 'पदाधिकारी यादी (रँकनुसार · राज्य प्रतिनिधी पासून)'}
            </span>
          </h3>
          <span className="text-xs font-bold text-slate-600 tabular-nums">
            {filteredDirectory.totalOfficials} जण
          </span>
        </div>

        {filteredDirectory.officials.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs sm:text-sm text-slate-500 border-b border-slate-200">
            {isSearching
              ? `'${contactSearch}' या शोधाशी जुळणारा कोणताही ${activeGenderLabel}पदाधिकारी आढळला नाही.`
              : `'${selectedDistrict}' जिल्ह्यामध्ये सध्या कोणताही ${activeGenderLabel}पदाधिकारी नोंदवलेला नाही.`}
          </div>
        ) : (
          <>
            {/* Mobile Zero-Horizontal-Scroll Rows */}
            <div className="md:hidden">
              {filteredDirectory.officials.map((entry) => (
                <MobileContactRow key={entry.id} entry={entry} />
              ))}
            </div>
            {/* Desktop Clean Table */}
            <DesktopContactTable entries={filteredDirectory.officials} />
          </>
        )}
      </div>

      {/* SECTION 2: Remaining Approved Members Grouped Taluka-Wise (Collapsible Accordions) */}
      <div className="border-t-2 border-slate-200">
        <div className="px-3.5 sm:px-4 py-2.5 bg-[#f5f7fa] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-bold text-[#193568] flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-[#c88a1e] shrink-0" />
            <span>
              {activeGenderLabel
                ? `तालुकावार ${activeGenderLabel}सदस्य यादी (केंद्रप्रमुख / सदस्य)`
                : 'तालुकावार सदस्य यादी (सदस्य)'}
            </span>
            <span className="font-normal text-slate-500 tabular-nums">
              · {isLoadingMembers ? 'लोड होत आहे...' : `${filteredDirectory.totalMembers} सदस्य`}
            </span>
          </h3>

          {!isSearching && filteredDirectory.talukaGroups.length > 1 && (
            <button
              type="button"
              onClick={handleToggleAllTalukas}
              className="text-xs font-semibold text-[#193568] hover:underline cursor-pointer"
            >
              {allTalukasExpanded ? 'सर्व तालुके बंद करा' : 'सर्व तालुके उघडा'}
            </button>
          )}
        </div>

        {membersError && (
          <div className="px-4 py-3 bg-rose-50 border-b border-rose-200 text-xs sm:text-sm text-rose-700 font-semibold">
            {membersError}
          </div>
        )}

        {isLoadingMembers ? (
          <div className="p-4 space-y-2.5">
            {[1, 2, 3].map((row) => (
              <div
                key={row}
                className="h-12 rounded-lg bg-slate-100 animate-pulse border border-slate-200/70"
              />
            ))}
          </div>
        ) : filteredDirectory.talukaGroups.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs sm:text-sm text-slate-500">
            {isSearching
              ? `'${contactSearch}' या शोधाशी जुळणारा कोणताही ${activeGenderLabel}सदस्य आढळला नाही.`
              : `'${selectedDistrict}' जिल्ह्यामध्ये पदाधिकाऱ्यांव्यतिरिक्त इतर ${activeGenderLabel}मंजूर सदस्य अद्याप उपलब्ध नाहीत.`}
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {filteredDirectory.talukaGroups.map((group) => {
              const isOpen = isSearching || Boolean(expandedTalukas[group.taluka]);
              return (
                <div key={group.taluka}>
                  <button
                    type="button"
                    onClick={() => toggleTaluka(group.taluka)}
                    aria-expanded={isOpen}
                    className="w-full min-h-[50px] px-3.5 sm:px-4 py-2.5 bg-white hover:bg-slate-50 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                  >
                    <div className="min-w-0 flex items-baseline gap-2">
                      <span className="font-bold text-[#193568] text-sm sm:text-[15px] truncate">
                        ता. {group.taluka}
                      </span>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        · {group.members.length} सदस्य
                      </span>
                    </div>
                    <span className="text-slate-500 shrink-0">
                      {isOpen ? (
                        <ChevronUp className="w-5 h-5 text-[#193568]" />
                      ) : (
                        <ChevronDown className="w-5 h-5" />
                      )}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="border-t border-slate-200/80 bg-slate-50/40">
                      {/* Mobile Zero-Horizontal-Scroll Rows */}
                      <div className="md:hidden">
                        {group.members.map((entry) => (
                          <MobileContactRow key={entry.id} entry={entry} />
                        ))}
                      </div>
                      {/* Desktop Clean Table */}
                      <DesktopContactTable entries={group.members} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
