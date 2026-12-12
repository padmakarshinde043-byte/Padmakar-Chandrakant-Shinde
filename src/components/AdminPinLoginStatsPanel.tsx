import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  KeyRound,
  RefreshCw,
  Search,
  MapPin,
  Users,
  CheckCircle2,
  Download,
  ChevronDown,
  ChevronUp,
  Smartphone,
  Building2,
  AlertCircle,
  Clock,
  Activity,
} from 'lucide-react';
import { getAuthHeaders } from '../api/sqlBridge';
import {
  DistrictPinLoginStatsSummary,
  DistrictPinLoginRow,
  PinLoginMemberDetail,
  buildDistrictPinStatsCsv,
  UNKNOWN_DISTRICT_LABEL,
} from '../utils/memberPinStats';
import {
  toEnglishDigits,
  formatDateWithEnglishDigits,
  formatTimeOnly,
} from '../utils/formatters';

type FilterMode = 'all' | 'active' | 'zero';
type SortMode = 'pin_desc' | 'district_asc' | 'members_desc';

function formatTimestampEn(iso?: string): string {
  if (!iso || !String(iso).trim()) return '—';
  const d = formatDateWithEnglishDigits(iso);
  const t = formatTimeOnly(iso);
  if (d && t) return `${d}, ${t}`;
  return toEnglishDigits(d || iso);
}

export const AdminPinLoginStatsPanel: React.FC = () => {
  const [stats, setStats] = useState<DistrictPinLoginStatsSummary | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('pin_desc');
  const [expandedDistrict, setExpandedDistrict] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/member-pin-stats', {
        method: 'GET',
        credentials: 'include',
        headers: {
          ...getAuthHeaders(),
        },
        cache: 'no-store',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.status !== 'success') {
        throw new Error(
          json?.message || 'जिल्हानिहाय पिन लॉगिन माहिती लोड करताना अडचण आली.'
        );
      }
      setStats({
        generatedAt: String(json.generatedAt || new Date().toISOString()),
        totalApprovedMembers: Number(json.totalApprovedMembers || 0),
        totalPinCreatedUsers: Number(json.totalPinCreatedUsers || 0),
        totalLoginsCount: Number(json.totalLoginsCount || 0),
        totalKendraSyncedUsers: Number(json.totalKendraSyncedUsers || 0),
        activeDistrictsCount: Number(json.activeDistrictsCount || 0),
        totalDistrictsCount: Number(json.totalDistrictsCount || 34),
        districts: Array.isArray(json.districts) ? json.districts : [],
        users: Array.isArray(json.users) ? json.users : [],
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'डेटा लोड करताना त्रुटी आली.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const usersByDistrict = useMemo(() => {
    const map = new Map<string, PinLoginMemberDetail[]>();
    if (!stats) return map;
    for (const u of stats.users) {
      const key = u.district || UNKNOWN_DISTRICT_LABEL;
      const arr = map.get(key) || [];
      arr.push(u);
      map.set(key, arr);
    }
    return map;
  }, [stats]);

  const cleanSearch = toEnglishDigits(searchQuery).trim().toLowerCase();

  const matchingMemberSearch = useMemo(() => {
    if (!stats || !cleanSearch) return [];
    return stats.users.filter((u) => {
      const haystack = [
        u.fullName,
        u.phone,
        u.memberNumber,
        u.district,
        u.taluka,
        u.centerName,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(cleanSearch);
    });
  }, [stats, cleanSearch]);

  const filteredDistricts = useMemo(() => {
    if (!stats) return [];
    let list = [...stats.districts];

    if (filterMode === 'active') {
      list = list.filter((d) => d.pinUsersCount > 0);
    } else if (filterMode === 'zero') {
      list = list.filter((d) => d.pinUsersCount === 0);
    }

    if (cleanSearch) {
      const matchingDistrictNames = new Set(matchingMemberSearch.map((u) => u.district));
      list = list.filter(
        (d) =>
          d.district.toLowerCase().includes(cleanSearch) ||
          matchingDistrictNames.has(d.district)
      );
    }

    list.sort((a, b) => {
      if (sortMode === 'district_asc') {
        return a.district.localeCompare(b.district, 'mr');
      }
      if (sortMode === 'members_desc') {
        if (b.approvedMembersCount !== a.approvedMembersCount) {
          return b.approvedMembersCount - a.approvedMembersCount;
        }
        return b.pinUsersCount - a.pinUsersCount;
      }
      if (b.pinUsersCount !== a.pinUsersCount) {
        return b.pinUsersCount - a.pinUsersCount;
      }
      if (b.approvedMembersCount !== a.approvedMembersCount) {
        return b.approvedMembersCount - a.approvedMembersCount;
      }
      return a.district.localeCompare(b.district, 'mr');
    });

    return list;
  }, [stats, filterMode, sortMode, cleanSearch, matchingMemberSearch]);

  const overallAdoptionPercent = useMemo(() => {
    if (!stats || stats.totalApprovedMembers <= 0) return 0;
    return Math.min(
      100,
      Math.round((stats.totalPinCreatedUsers / stats.totalApprovedMembers) * 100)
    );
  }, [stats]);

  const handleDownloadCsv = () => {
    if (!stats) return;
    const csv = buildDistrictPinStatsCsv(stats);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const today = new Date().toISOString().slice(0, 10);
    a.download = `District_PIN_Login_Stats_${today}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const toggleExpandDistrict = (district: string) => {
    setExpandedDistrict((prev) => (prev === district ? null : district));
  };

  return (
    <div className="bg-white p-4 sm:p-6 rounded-2xl border border-[#e7ded1] shadow-xs space-y-5">
      {/* Header */}
      <div className="border-b border-[#e7ded1] pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#193568] bg-[#eef4ff] border border-blue-200 px-2.5 py-1 rounded-md mb-1.5">
            <KeyRound className="w-3.5 h-3.5 text-[#df6b16]" />
            <span>Super Admin Live Analytics</span>
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-[#0b1e36]">
            जिल्हानिहाय 4-अंकी PIN व लॉगिन अहवाल
          </h3>
          <p className="text-xs text-[#607184] mt-0.5">
            केंद्रप्रमुख सुविधा केंद्रामध्ये आतापर्यंत कोणत्या जिल्ह्यातून किती सदस्यांनी 4-अंकी PIN तयार करून लॉगिन केले आहे याची अद्ययावत माहिती.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={!stats || isLoading}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-[#0b1e36] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#193568]" />
            <span>CSV डाउनलोड</span>
          </button>

          <button
            type="button"
            onClick={() => void loadStats()}
            disabled={isLoading}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0b1e36] hover:bg-[#193568] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 text-[#efb24b] ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'लोड होत आहे...' : 'माहिती रिफ्रेश करा'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs sm:text-sm flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-xl bg-gradient-to-br from-[#0b1e36] to-[#193568] text-white border border-[#efb24b]/40 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-bold text-[#efb24b]">एकूण PIN लॉगिन सदस्य</span>
            <KeyRound className="w-4 h-4 text-[#efb24b] shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums">
            {stats ? toEnglishDigits(stats.totalPinCreatedUsers) : '—'}
          </div>
          <p className="text-[11px] text-slate-300 mt-1 font-mono">
            {stats
              ? `मंजूर ${toEnglishDigits(stats.totalApprovedMembers)} पैकी (${toEnglishDigits(overallAdoptionPercent)}%)`
              : 'मोजणी सुरू आहे...'}
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-bold text-[#607184]">सक्रिय जिल्हे</span>
            <MapPin className="w-4 h-4 text-[#df6b16] shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#0b1e36] font-mono tabular-nums">
            {stats
              ? `${toEnglishDigits(stats.activeDistrictsCount)} / ${toEnglishDigits(stats.totalDistrictsCount)}`
              : '—'}
          </div>
          <p className="text-[11px] text-[#607184] mt-1">
            किमान 1 PIN लॉगिन झालेले जिल्हे
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-bold text-[#607184]">एकूण पोर्टल लॉगिन</span>
            <Activity className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#0b1e36] font-mono tabular-nums">
            {stats ? toEnglishDigits(stats.totalLoginsCount) : '—'}
          </div>
          <p className="text-[11px] text-[#607184] mt-1">
            सर्व सदस्यांच्या एकूण लॉगिन नोंदी
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-bold text-[#607184]">केंद्र / शाळा सिंक</span>
            <Building2 className="w-4 h-4 text-[#193568] shrink-0" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[#0b1e36] font-mono tabular-nums">
            {stats ? toEnglishDigits(stats.totalKendraSyncedUsers) : '—'}
          </div>
          <p className="text-[11px] text-[#607184] mt-1">
            क्लाउडवर शाळा यादी जतन केलेले
          </p>
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-[#fbf8f2] border border-[#e7ded1] rounded-xl p-3 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="जिल्हा, सदस्य नाव, मोबाईल क्रमांक किंवा केंद्र शोधा..."
            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#193568]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5 text-xs font-bold">
            {(
              [
                { id: 'all', label: 'सर्व जिल्हे' },
                { id: 'active', label: 'लॉगिन झालेले' },
                { id: 'zero', label: 'लॉगिन शून्य' },
              ] as Array<{ id: FilterMode; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  filterMode === tab.id
                    ? 'bg-[#0b1e36] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="क्रमवारी निवडा"
            className="px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-xl text-[#0b1e36] focus:outline-none focus:border-[#193568]"
          >
            <option value="pin_desc">सर्वाधिक PIN लॉगिन प्रथम</option>
            <option value="district_asc">जिल्हा नाव (अ–ज्ञ)</option>
            <option value="members_desc">मंजूर सदस्य संख्येनुसार</option>
          </select>
        </div>
      </div>

      {/* Direct Member Search Results when user enters a name/mobile/center */}
      {cleanSearch && matchingMemberSearch.length > 0 && (
        <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs sm:text-sm font-bold text-[#0b1e36] flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#193568]" />
              <span>शोधलेल्या माहितीशी जुळणारे PIN लॉगिन सदस्य ({toEnglishDigits(matchingMemberSearch.length)})</span>
            </h4>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {matchingMemberSearch.slice(0, 12).map((u) => (
              <MemberRowCard key={u.phone} user={u} />
            ))}
          </div>
        </div>
      )}

      {/* District Table */}
      <div className="overflow-x-auto border border-[#e7ded1] rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#0b1e36] text-white text-xs font-bold">
              <th className="py-3 px-3 w-12 text-center">अ.क्र.</th>
              <th className="py-3 px-3">जिल्हा</th>
              <th className="py-3 px-3 text-center">PIN लॉगिन सदस्य</th>
              <th className="py-3 px-3 text-center hidden sm:table-cell">मंजूर सदस्य</th>
              <th className="py-3 px-3 hidden md:table-cell">प्रमाण (%)</th>
              <th className="py-3 px-3 text-center hidden lg:table-cell">एकूण लॉगिन</th>
              <th className="py-3 px-3 text-center hidden sm:table-cell">केंद्र सिंक</th>
              <th className="py-3 px-3 hidden xl:table-cell">शेवटचे लॉगिन</th>
              <th className="py-3 px-3 text-right">तपशील</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e7ded1] text-xs sm:text-sm">
            {isLoading && !stats ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-[#607184]">
                  जिल्हानिहाय आकडेवारी लोड होत आहे...
                </td>
              </tr>
            ) : filteredDistricts.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-10 text-center text-[#607184]">
                  निवडलेल्या फिल्टरनुसार कोणताही जिल्हा आढळला नाही.
                </td>
              </tr>
            ) : (
              filteredDistricts.map((row: DistrictPinLoginRow, idx: number) => {
                const isExpanded = expandedDistrict === row.district;
                const districtUsers = usersByDistrict.get(row.district) || [];
                const hasActivity = row.pinUsersCount > 0;

                return (
                  <React.Fragment key={row.district}>
                    <tr
                      className={`transition-colors ${
                        isExpanded
                          ? 'bg-amber-50/70'
                          : hasActivity
                          ? 'bg-white hover:bg-slate-50'
                          : 'bg-slate-50/50 hover:bg-slate-100/60'
                      }`}
                    >
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-xs text-[#607184]">
                        {toEnglishDigits(idx + 1)}
                      </td>
                      <td className="py-3 px-3 font-bold text-[#0b1e36]">
                        <div className="flex items-center gap-2">
                          <span>{row.district}</span>
                        </div>
                        <div className="sm:hidden text-[11px] font-normal text-[#607184] mt-0.5 font-mono">
                          मंजूर: {toEnglishDigits(row.approvedMembersCount)} | सिंक: {toEnglishDigits(row.kendraSetupCount)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-flex items-center justify-center min-w-[44px] px-2.5 py-1 rounded-full text-xs font-extrabold font-mono tabular-nums ${
                            hasActivity
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-slate-100 text-slate-500 border border-slate-200'
                          }`}
                        >
                          {toEnglishDigits(row.pinUsersCount)}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-[#334155] hidden sm:table-cell">
                        {toEnglishDigits(row.approvedMembersCount)}
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell min-w-[140px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                row.adoptionPercent >= 50
                                  ? 'bg-emerald-600'
                                  : row.adoptionPercent > 0
                                  ? 'bg-[#df6b16]'
                                  : 'bg-slate-300'
                              }`}
                              style={{ width: `${Math.max(0, Math.min(100, row.adoptionPercent))}%` }}
                            />
                          </div>
                          <span className="text-[11px] font-mono tabular-nums text-[#475569] w-9 text-right">
                            {toEnglishDigits(row.adoptionPercent)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-[#334155] hidden lg:table-cell">
                        {toEnglishDigits(row.totalLoginsCount)}
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums text-[#193568] hidden sm:table-cell">
                        {toEnglishDigits(row.kendraSetupCount)}
                      </td>
                      <td className="py-3 px-3 text-xs font-mono text-[#475569] hidden xl:table-cell whitespace-nowrap">
                        {formatTimestampEn(row.latestActivityAt)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {districtUsers.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => toggleExpandDistrict(row.district)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-colors cursor-pointer ${
                              isExpanded
                                ? 'bg-[#0b1e36] text-[#efb24b]'
                                : 'bg-[#eef4ff] hover:bg-[#193568] text-[#193568] hover:text-white border border-blue-200'
                            }`}
                          >
                            <span>सदस्य ({toEnglishDigits(districtUsers.length)})</span>
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        )}
                      </td>
                    </tr>

                    {isExpanded && districtUsers.length > 0 && (
                      <tr className="bg-[#fbf8f2]">
                        <td colSpan={9} className="p-3 sm:p-4">
                          <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h5 className="text-xs sm:text-sm font-bold text-[#0b1e36] flex items-center gap-1.5">
                                <Users className="w-4 h-4 text-[#df6b16]" />
                                <span>
                                  {row.district} जिल्ह्यातील PIN बनवून लॉगिन केलेले सदस्य ({toEnglishDigits(districtUsers.length)})
                                </span>
                              </h5>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              {districtUsers.map((u) => (
                                <MemberRowCard key={u.phone} user={u} />
                              ))}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {stats && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#607184] pt-1">
          <span className="inline-flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>शेवटचे अद्यतन: {formatTimestampEn(stats.generatedAt)}</span>
          </span>
          <span>
            प्रदर्शित जिल्हे: <strong className="font-mono text-[#0b1e36]">{toEnglishDigits(filteredDistricts.length)}</strong>
          </span>
        </div>
      )}
    </div>
  );
};

const MemberRowCard: React.FC<{ user: PinLoginMemberDetail }> = ({ user }) => {
  return (
    <div className="p-3 rounded-xl bg-white border border-[#e7ded1] flex flex-col justify-between gap-2 shadow-2xs">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-xs sm:text-sm text-[#0b1e36] truncate">
            {user.fullName}
          </p>
          <p className="text-[11px] text-[#475569] mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1 font-mono font-bold text-[#193568]">
              <Smartphone className="w-3 h-3" />
              {toEnglishDigits(user.phone)}
            </span>
            {user.memberNumber && (
              <span className="font-mono text-[#607184]">• {toEnglishDigits(user.memberNumber)}</span>
            )}
          </p>
        </div>

        <span
          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 inline-flex items-center gap-1 ${
            user.hasKendraSetup
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-slate-100 text-slate-600 border border-slate-200'
          }`}
        >
          {user.hasKendraSetup && <CheckCircle2 className="w-3 h-3" />}
          <span>{user.hasKendraSetup ? 'शाळा सिंक' : 'फक्त लॉगिन'}</span>
        </span>
      </div>

      <div className="text-[11px] text-[#607184] flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-100">
        <span className="truncate">
          {user.district}
          {user.taluka ? ` • ता. ${user.taluka}` : ''}
          {user.centerName ? ` • केंद्र ${user.centerName}` : ''}
        </span>
        <span className="font-mono text-[#0b1e36] shrink-0">
          लॉगिन: {toEnglishDigits(user.loginCount)} | {formatTimestampEn(user.lastLoginAt || user.pinCreatedAt)}
        </span>
      </div>
    </div>
  );
};
