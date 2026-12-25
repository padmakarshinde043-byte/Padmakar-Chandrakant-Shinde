import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Laptop,
  Search,
  RefreshCw,
  Download,
  Trash2,
  Link2,
  Copy,
  Check,
  AlertCircle,
  Users,
  ExternalLink,
} from 'lucide-react';
import {
  IT_WING_36_DISTRICTS,
  IT_WING_SKILLS,
  ItWingRegistration,
  normalizeItWingList,
} from '../utils/itWing';
import { exportItWingExcel } from '../utils/excelExporter';
import { getAuthHeaders } from '../api/sqlBridge';
import { formatDateWithEnglishDigits, toEnglishDigits } from '../utils/formatters';

interface AdminItWingPanelProps {
  onOpenDirectForm?: () => void;
}

export const AdminItWingPanel: React.FC<AdminItWingPanelProps> = ({ onOpenDirectForm }) => {
  const [items, setItems] = useState<ItWingRegistration[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorText, setErrorText] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [districtFilter, setDistrictFilter] = useState<string>('');
  const [skillFilter, setSkillFilter] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string>('');
  const [deletingId, setDeletingId] = useState<string>('');

  const directShareUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      const origin = window.location.origin;
      if (origin.includes('localhost') || origin.includes('127.0.0.1')) {
        return `${origin}/it-wing`;
      }
    }
    return 'https://mahasangh.in/it-wing';
  }, []);

  const loadRegistrations = useCallback(async () => {
    setIsLoading(true);
    setErrorText('');
    try {
      const res = await fetch('/api/admin/it-wing', {
        credentials: 'include',
        cache: 'no-store',
        headers: { ...getAuthHeaders() },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success') {
        setErrorText(data?.message || 'आयटी विभाग नोंदणी यादी लोड करता आली नाही.');
        return;
      }
      setItems(normalizeItWingList(data.items));
    } catch {
      setErrorText('सर्व्हरशी संपर्क साधताना तांत्रिक अडचण आली.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRegistrations();
  }, [loadRegistrations]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (districtFilter && item.district !== districtFilter) return false;
      if (skillFilter && !item.skills.includes(skillFilter)) return false;
      if (!q) return true;
      const hay = [
        item.fullName,
        item.whatsappMobile,
        item.district,
        item.talukaAndCenter,
        item.specialWorkOrLink,
        item.facebookFollowers,
        item.instagramFollowers,
        item.whatsappChannelInfo,
        item.youtubeChannelInfo,
        ...item.skills,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, districtFilter, skillFilter, searchQuery]);

  const stats = useMemo(() => {
    const districtSet = new Set<string>();
    let laptopYes = 0;
    for (const item of items) {
      if (item.district) districtSet.add(item.district);
      if (item.hasLaptopOrComputer === 'होय') laptopYes += 1;
    }
    return {
      total: items.length,
      districtsCount: districtSet.size,
      laptopYes,
    };
  }, [items]);

  const handleCopyShareLink = async () => {
    const text = 'https://mahasangh.in/it-wing';
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleDeleteEntry = async (id: string) => {
    setDeletingId(id);
    setErrorText('');
    try {
      const res = await fetch(`/api/admin/it-wing/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: { ...getAuthHeaders() },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success') {
        setErrorText(data?.message || 'नोंदणी हटविताना अडचण आली.');
        return;
      }
      setItems(normalizeItWingList(data.items));
      setConfirmDeleteId('');
    } catch {
      setErrorText('नोंदणी हटविताना नेटवर्क अडचण आली.');
    } finally {
      setDeletingId('');
    }
  };

  const handleDownloadExcel = () => {
    const filterParts = [districtFilter, skillFilter].filter(Boolean);
    exportItWingExcel(filteredItems, {
      filterLabel: filterParts.length > 0 ? filterParts.join(' · ') : undefined,
    });
  };

  return (
    <section
      aria-labelledby="admin-it-wing-title"
      className="bg-white p-4 sm:p-6 rounded-2xl border border-[#e7ded1] shadow-xs space-y-5 allow-copy"
    >
      {/* Header & Shareable Direct Link */}
      <div className="border-b border-[#e7ded1] pb-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#193568]">
            <Laptop className="w-4 h-4 text-[#df6b16] shrink-0" />
            <span>राज्य आयटी विभाग (थेट लिंक फॉर्म डेटा)</span>
          </div>
          <h3 id="admin-it-wing-title" className="text-lg font-extrabold text-[#0b1e36]">
            राज्य आयटी टीम नोंदणी यादी व एक्सेल डाउनलोड
          </h3>
          <p className="text-xs text-[#607184]">
            राज्याध्यक्ष श्री. राजेंद्र खैरनार सर यांच्या सूचनेनुसार समांतर आयटी यंत्रणेसाठी प्राप्त अर्जांची संपूर्ण यादी.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadRegistrations()}
            disabled={isLoading}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#0b1e36] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>रिफ्रेश</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadExcel}
            disabled={filteredItems.length === 0}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>एक्सेल डाउनलोड (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* Shareable Direct URL Box */}
      <div className="bg-[#fbf8f2] border border-[#e7ded1] rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#0b1e36]">
            <Link2 className="w-3.5 h-3.5 text-[#df6b16] shrink-0" />
            <span>आयटी विभाग थेट लिंक (फक्त लिंकद्वारे उघडणारे पान):</span>
          </div>
          <div className="text-xs sm:text-sm font-mono font-bold text-[#193568] truncate select-all">
            https://mahasangh.in/it-wing
          </div>
          {directShareUrl !== 'https://mahasangh.in/it-wing' && (
            <div className="text-[11px] font-mono text-slate-500 truncate">
              Preview: {directShareUrl}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#193568] hover:bg-[#0b1e36] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-300" />
                <span>लिंक कॉपी झाली</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>लिंक कॉपी करा</span>
              </>
            )}
          </button>
          {onOpenDirectForm && (
            <button
              type="button"
              onClick={onOpenDirectForm}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 text-[#193568] border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[#df6b16]" />
              <span>फॉर्म पहा</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-[#fbf8f2] border border-[#e7ded1] px-4 py-3">
          <div className="text-xs font-bold text-[#607184]">एकूण प्राप्त नोंदणी</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#0b1e36] mt-0.5">
            {toEnglishDigits(stats.total)}
          </div>
        </div>
        <div className="rounded-xl bg-[#fbf8f2] border border-[#e7ded1] px-4 py-3">
          <div className="text-xs font-bold text-[#607184]">सहभागी जिल्हे</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#193568] mt-0.5">
            {toEnglishDigits(stats.districtsCount)} / 36
          </div>
        </div>
        <div className="rounded-xl bg-[#fbf8f2] border border-[#e7ded1] px-4 py-3">
          <div className="text-xs font-bold text-[#607184]">लॅपटॉप / संगणक उपलब्ध</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-0.5">
            {toEnglishDigits(stats.laptopYes)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="नाव, मोबाईल, तालुका शोधा..."
            aria-label="आयटी विभाग नोंदणी शोधा"
            className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-medium text-[#0b1e36] focus:outline-none focus:border-[#193568]"
          />
        </div>

        <select
          value={districtFilter}
          onChange={(e) => setDistrictFilter(e.target.value)}
          aria-label="जिल्हा निवडा"
          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold text-[#0b1e36] bg-white focus:outline-none focus:border-[#193568]"
        >
          <option value="">सर्व जिल्हे ({toEnglishDigits(items.length)})</option>
          {IT_WING_36_DISTRICTS.map((dist) => (
            <option key={dist} value={dist}>
              {dist}
            </option>
          ))}
        </select>

        <select
          value={skillFilter}
          onChange={(e) => setSkillFilter(e.target.value)}
          aria-label="कौशल्य निवडा"
          className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-xs sm:text-sm font-semibold text-[#0b1e36] bg-white focus:outline-none focus:border-[#193568]"
        >
          <option value="">सर्व तांत्रिक कौशल्ये</option>
          {IT_WING_SKILLS.map((sk) => (
            <option key={sk} value={sk}>
              {sk}
            </option>
          ))}
        </select>
      </div>

      {errorText && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-center gap-2 text-xs sm:text-sm font-semibold text-rose-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorText}</span>
        </div>
      )}

      {/* Results List / Table */}
      {isLoading ? (
        <div className="py-10 text-center text-sm font-bold text-slate-500">
          आयटी विभाग नोंदणी लोड होत आहेत...
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-10 px-4 text-center rounded-xl bg-[#fbf8f2] border border-[#e7ded1] space-y-2">
          <Users className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-[#0b1e36]">
            {items.length === 0
              ? 'अद्याप आयटी विभागासाठी कोणतीही नोंदणी प्राप्त झालेली नाही.'
              : 'निवडलेल्या फिल्टरनुसार कोणतीही नोंदणी आढळली नाही.'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto rounded-xl border border-[#e7ded1]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#193568] text-white">
                  <th className="py-3 px-3 font-bold whitespace-nowrap">अ.क्र.</th>
                  <th className="py-3 px-3 font-bold">नाव व जिल्हा</th>
                  <th className="py-3 px-3 font-bold whitespace-nowrap">WhatsApp नंबर</th>
                  <th className="py-3 px-3 font-bold">तालुका व केंद्र</th>
                  <th className="py-3 px-3 font-bold">तांत्रिक कौशल्ये, सोशल मीडिया व विशेष काम</th>
                  <th className="py-3 px-3 font-bold whitespace-nowrap">लॅपटॉप</th>
                  <th className="py-3 px-3 font-bold whitespace-nowrap">दिनांक</th>
                  <th className="py-3 px-3 font-bold text-center whitespace-nowrap">कृती</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-[#fbf8f2]/70 align-top">
                    <td className="py-3 px-3 font-mono tabular-nums font-bold text-slate-500">
                      {toEnglishDigits(idx + 1)}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#0b1e36] text-sm">{item.fullName}</div>
                      <div className="text-slate-600 mt-0.5">{item.district}</div>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums font-bold text-[#193568] whitespace-nowrap">
                      {toEnglishDigits(item.whatsappMobile)}
                    </td>
                    <td className="py-3 px-3 text-slate-700 max-w-[180px]">
                      {item.talukaAndCenter}
                    </td>
                    <td className="py-3 px-3 text-slate-700 max-w-[300px] space-y-1">
                      <div className="font-medium text-[#0b1e36] leading-snug">
                        {item.skills.join(' · ')}
                      </div>
                      {(item.facebookFollowers || item.instagramFollowers) && (
                        <div className="text-[11px] text-[#193568] font-semibold break-words">
                          {item.facebookFollowers && `FB फॉलोवर्स: ${toEnglishDigits(item.facebookFollowers)}`}
                          {item.facebookFollowers && item.instagramFollowers ? ' · ' : ''}
                          {item.instagramFollowers && `IG फॉलोवर्स: ${toEnglishDigits(item.instagramFollowers)}`}
                        </div>
                      )}
                      {item.whatsappChannelInfo && (
                        <div className="text-[11px] text-emerald-800 font-medium break-words">
                          WhatsApp चॅनल: {toEnglishDigits(item.whatsappChannelInfo)}
                        </div>
                      )}
                      {item.youtubeChannelInfo && (
                        <div className="text-[11px] text-rose-800 font-medium break-words">
                          YouTube चॅनल: {toEnglishDigits(item.youtubeChannelInfo)}
                        </div>
                      )}
                      {item.specialWorkOrLink && (
                        <div className="text-[11px] text-slate-600 break-words">
                          विशेष काम: {item.specialWorkOrLink}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-bold whitespace-nowrap">
                      <span
                        className={
                          item.hasLaptopOrComputer === 'होय'
                            ? 'text-emerald-700'
                            : 'text-slate-600'
                        }
                      >
                        {item.hasLaptopOrComputer}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {formatDateWithEnglishDigits(item.createdAt)}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      {confirmDeleteId === item.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleDeleteEntry(item.id)}
                            disabled={deletingId === item.id}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
                          >
                            {deletingId === item.id ? '...' : 'खात्री'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId('')}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                          >
                            रद्द
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label={`${item.fullName} नोंदणी हटवा`}
                          className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {filteredItems.map((item, idx) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#fbf8f2] border border-[#e7ded1] p-4 space-y-2.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-[#0b1e36]">
                      {toEnglishDigits(idx + 1)}. {item.fullName}
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      {item.district} · {item.talukaAndCenter}
                    </div>
                  </div>
                  <div className="font-mono font-bold text-[#193568] shrink-0">
                    {toEnglishDigits(item.whatsappMobile)}
                  </div>
                </div>

                <div className="text-[#0b1e36] font-medium leading-relaxed">
                  कौशल्ये: {item.skills.join(' · ')}
                </div>

                {(item.facebookFollowers || item.instagramFollowers) && (
                  <div className="text-[#193568] font-semibold break-words">
                    {item.facebookFollowers && `FB फॉलोवर्स: ${toEnglishDigits(item.facebookFollowers)}`}
                    {item.facebookFollowers && item.instagramFollowers ? ' · ' : ''}
                    {item.instagramFollowers && `IG फॉलोवर्स: ${toEnglishDigits(item.instagramFollowers)}`}
                  </div>
                )}

                {item.whatsappChannelInfo && (
                  <div className="text-emerald-800 font-medium break-words">
                    WhatsApp चॅनल: {toEnglishDigits(item.whatsappChannelInfo)}
                  </div>
                )}

                {item.youtubeChannelInfo && (
                  <div className="text-rose-800 font-medium break-words">
                    YouTube चॅनल: {toEnglishDigits(item.youtubeChannelInfo)}
                  </div>
                )}

                {item.specialWorkOrLink && (
                  <div className="text-slate-600 break-words">
                    विशेष काम: {item.specialWorkOrLink}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e7ded1]">
                  <div className="text-slate-600">
                    लॅपटॉप: <strong>{item.hasLaptopOrComputer}</strong> ·{' '}
                    <span className="font-mono">
                      {formatDateWithEnglishDigits(item.createdAt)}
                    </span>
                  </div>

                  {confirmDeleteId === item.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteEntry(item.id)}
                        disabled={deletingId === item.id}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                      >
                        खात्री
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId('')}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                      >
                        रद्द
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="px-2.5 py-1.5 rounded-lg text-rose-700 bg-rose-50 border border-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>हटवा</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
};
