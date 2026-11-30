import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Plus,
  Search,
  Calendar,
  Printer,
  Download,
  Edit3,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  Building,
  UserCheck,
  ArrowLeft,
} from 'lucide-react';
import { toEnglishDigits } from '../utils/formatters';
import { getAuthHeaders } from '../api/sqlBridge';
import { MAHARASHTRA_36_DISTRICTS } from '../data/rkMaharashtraData';

export interface LetterpadEntry {
  id: string;
  district: string;
  serialNo: number;
  outwardYear: number;
  outwardNumber: string;
  recipientType: string;
  recipientName: string;
  subject: string;
  letterDate: string;
  createdAt: string;
  updatedAt: string;
}

interface LetterpadManagementTabProps {
  district: string; // If empty or 'सर्व जिल्हे', allows multi-district viewing for state president / super admin
  isSuperOrStatePresident: boolean;
  onBackToDirectory?: () => void;
  onToast: (msg: string, type?: 'success' | 'error') => void;
}

const RECIPIENT_PRESETS = [
  'मुख्य कार्यकारी अधिकारी',
  'शिक्षणाधिकारी (प्राथमिक)',
  'शिक्षणाधिकारी (माध्यमिक)',
  'गटशिक्षणाधिकारी',
  'प्राचार्य, डायट',
  'इतर',
];

export const LetterpadManagementTab: React.FC<LetterpadManagementTabProps> = ({
  district,
  isSuperOrStatePresident,
  onBackToDirectory,
  onToast,
}) => {
  const [entries, setEntries] = useState<LetterpadEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Form states for New Outward Entry
  const [selectedDistrict, setSelectedDistrict] = useState<string>(
    district && district !== 'सर्व जिल्हे' ? district : 'बीड'
  );
  const [recipientType, setRecipientType] = useState<string>('मुख्य कार्यकारी अधिकारी');
  const [customRecipientName, setCustomRecipientName] = useState<string>('');
  const [subject, setSubject] = useState<string>('');
  const [letterDate, setLetterDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Edit State
  const [editingEntry, setEditingEntry] = useState<LetterpadEntry | null>(null);
  const [editRecipientType, setEditRecipientType] = useState<string>('');
  const [editCustomName, setEditCustomName] = useState<string>('');
  const [editSubject, setEditSubject] = useState<string>('');
  const [editLetterDate, setEditLetterDate] = useState<string>('');
  const [isUpdating, setIsUpdating] = useState<boolean>(false);

  // Centralized filter states (for State President / Super Admin)
  const [filterDistrict, setFilterDistrict] = useState<string>('सर्व जिल्हे');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const fetchEntries = async () => {
    setIsLoading(true);
    setErrorMsg('');
    try {
      const targetQuery =
        isSuperOrStatePresident && filterDistrict && filterDistrict !== 'सर्व जिल्हे'
          ? `?district=${encodeURIComponent(filterDistrict)}`
          : !isSuperOrStatePresident && district && district !== 'सर्व जिल्हे'
            ? `?district=${encodeURIComponent(district)}`
            : '';

      const res = await fetch(`/api/db/letterpad-entries${targetQuery}`, {
        credentials: 'include',
        cache: 'no-store',
        headers: { ...getAuthHeaders() },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.status === 'success' && Array.isArray(data.items)) {
        setEntries(data.items);
      } else {
        setErrorMsg(data?.message || 'जावक नोंदी लोड करताना अडचण आली.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'नेटवर्क त्रुटी');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchEntries();
  }, [district, filterDistrict, isSuperOrStatePresident]);

  // Next outward number preview for active district
  const nextOutwardNumberPreview = useMemo(() => {
    const targetDist = isSuperOrStatePresident ? selectedDistrict : district;
    const currentYear = letterDate ? parseInt(letterDate.slice(0, 4), 10) : new Date().getFullYear();
    const distEntries = entries.filter((e) => !targetDist || e.district === targetDist);
    const maxSerial = distEntries.reduce((m, e) => Math.max(m, Number(e.serialNo || 0)), 0);
    const nextSerial = maxSerial + 1;
    return `${String(nextSerial).padStart(3, '0')}/${currentYear}`;
  }, [entries, selectedDistrict, district, letterDate, isSuperOrStatePresident]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeDist = isSuperOrStatePresident ? selectedDistrict : district;
    if (!activeDist) {
      onToast('कृपया जिल्हा निवडा.', 'error');
      return;
    }
    const finalRecipient =
      recipientType === 'इतर' ? customRecipientName.trim() : recipientType;
    if (!finalRecipient) {
      onToast('कृपया निवेदन कोणास द्यावयाचे आहे ते निवडा किंवा नाव लिहा.', 'error');
      return;
    }
    if (!subject.trim()) {
      onToast('कृपया निवेदनाचा विषय प्रविष्ट करा.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/db/letterpad-entries', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          district: activeDist,
          recipientType: recipientType === 'इतर' ? 'इतर' : recipientType,
          recipientName: finalRecipient,
          subject: subject.trim(),
          letterDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success' || !data?.item) {
        onToast(data?.message || 'जावक नोंद जतन करता आली नाही.', 'error');
        return;
      }

      setSubject('');
      setCustomRecipientName('');
      await fetchEntries();
      onToast(`नवीन जावक क्रमांक ${data.item.outwardNumber} यशस्वीरीत्या जनरेट झाला!`, 'success');
    } catch (err: any) {
      onToast(err?.message || 'त्रुटी आली.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenEdit = (entry: LetterpadEntry) => {
    setEditingEntry(entry);
    const isPreset = RECIPIENT_PRESETS.includes(entry.recipientType);
    setEditRecipientType(isPreset ? entry.recipientType : 'इतर');
    setEditCustomName(isPreset ? entry.recipientName : entry.recipientName || entry.recipientType);
    setEditSubject(entry.subject);
    setEditLetterDate(entry.letterDate);
  };

  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    const finalRecipient =
      editRecipientType === 'इतर' ? editCustomName.trim() : editRecipientType;
    if (!finalRecipient || !editSubject.trim()) {
      onToast('कृपया सर्व आवश्यक माहिती भरा.', 'error');
      return;
    }

    setIsUpdating(true);
    try {
      const res = await fetch(`/api/db/letterpad-entries/${editingEntry.id}`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          recipientType: editRecipientType === 'इतर' ? 'इतर' : editRecipientType,
          recipientName: finalRecipient,
          subject: editSubject.trim(),
          letterDate: editLetterDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success') {
        onToast(data?.message || 'नोंद अद्ययावत करता आली नाही.', 'error');
        return;
      }

      setEditingEntry(null);
      await fetchEntries();
      onToast('जावक नोंद यशस्वीरीत्या अद्ययावत झाली!', 'success');
    } catch (err: any) {
      onToast(err?.message || 'त्रुटी आली.', 'error');
    } finally {
      setIsUpdating(false);
    }
  };

  // Filtered entries list
  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (!isSuperOrStatePresident && district && district !== 'सर्व जिल्हे' && e.district !== district) {
        return false;
      }
      if (isSuperOrStatePresident && filterDistrict && filterDistrict !== 'सर्व जिल्हे' && e.district !== filterDistrict) {
        return false;
      }
      if (startDate && e.letterDate < startDate) return false;
      if (endDate && e.letterDate > endDate) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const haystack = `${e.outwardNumber} ${e.district} ${e.recipientType} ${e.recipientName} ${e.subject} ${e.letterDate}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [entries, district, filterDistrict, isSuperOrStatePresident, startDate, endDate, searchQuery]);

  // District-wise summary for State President / Super Admin
  const districtSummaryMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of entries) {
      map.set(e.district, (map.get(e.district) || 0) + 1);
    }
    return map;
  }, [entries]);

  // Clean A4 Black & White PDF Print Window
  const handlePrintA4Bw = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      onToast('팝업 (Popup) ब्लॉक केले आहे. कृपया अलाऊ करा.', 'error');
      return;
    }

    const titleText = isSuperOrStatePresident
      ? filterDistrict && filterDistrict !== 'सर्व जिल्हे'
        ? `${filterDistrict} जिल्हा जावक नोंदवही`
        : 'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ — केंद्रीय जावक नोंदवही'
      : `${district} जिल्हा जावक नोंदवही`;

    const rowsHtml = filteredEntries
      .map(
        (e, idx) => `
        <tr>
          <td style="text-align:center; padding:6px; border:1px solid #000;">${idx + 1}</td>
          <td style="text-align:center; padding:6px; border:1px solid #000; font-family:monospace; font-weight:bold;">${e.outwardNumber}</td>
          <td style="text-align:center; padding:6px; border:1px solid #000;">${e.letterDate}</td>
          <td style="padding:6px; border:1px solid #000;">${e.district}</td>
          <td style="padding:6px; border:1px solid #000;">${e.recipientName || e.recipientType}</td>
          <td style="padding:6px; border:1px solid #000;">${e.subject}</td>
        </tr>
      `
      )
      .join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html lang="mr">
      <head>
        <meta charset="UTF-8">
        <title>${titleText}</title>
        <style>
          @page { size: A4 portrait; margin: 15mm; }
          body { font-family: 'Nandan', 'Noto Sans Devanagari', Arial, sans-serif; color: #000; background: #fff; margin: 0; padding: 20px; font-size: 13px; line-height: 1.4; }
          .header { text-align: center; border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 15px; }
          h2 { margin: 0 0 5px 0; font-size: 18px; font-weight: bold; }
          p { margin: 0 0 10px 0; font-size: 13px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th { background: #f0f0f0 !important; color: #000 !important; border: 1px solid #000; padding: 8px 6px; font-size: 12.5px; text-align: center; }
          td { color: #000 !important; font-size: 12px; vertical-align: middle; }
          .footer { margin-top: 30px; display: flex; justify-content: space-between; font-size: 12px; font-weight: bold; }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ</h2>
          <p><strong>${titleText}</strong> (एकूण नोंदी: ${filteredEntries.length})</p>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 40px;">अ.क्र.</th>
              <th style="width: 90px;">जावक क्रमांक</th>
              <th style="width: 90px;">दिनांक</th>
              <th style="width: 100px;">जिल्हा</th>
              <th style="width: 140px;">प्राप्तकर्ता / अधिकारी</th>
              <th>निवेदनाचा विषय</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="6" style="text-align:center; padding:20px; border:1px solid #000;">कोणतीही नोंद आढळली नाही.</td></tr>'}
          </tbody>
        </table>
        <div class="footer">
          <div>जिल्हाध्यक्ष / पदाधिकारी सही</div>
          <div>राज्याध्यक्ष सही</div>
        </div>
        <script>
          window.onload = function() { window.print(); };
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Marathi Excel (.xlsx) Export
  const handleExportExcel = async () => {
    try {
      const XLSX = await import('xlsx-js-style');
      const data: any[][] = [
        ['महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ — जावक नोंदवही अहवाल'],
        [`फिल्टर / जिल्हा: ${isSuperOrStatePresident ? filterDistrict : district} | एकूण नोंदी: ${filteredEntries.length}`],
        [],
        ['अ.क्र.', 'जावक क्रमांक', 'दिनांक', 'जिल्हा', 'प्राप्तकर्ता / अधिकारी', 'निवेदनाचा विषय', 'नोंदणी दिनांक'],
      ];

      filteredEntries.forEach((e, idx) => {
        data.push([
          idx + 1,
          e.outwardNumber,
          e.letterDate,
          e.district,
          e.recipientName || e.recipientType,
          e.subject,
          e.createdAt ? e.createdAt.slice(0, 10) : '',
        ]);
      });

      const ws = XLSX.utils.aoa_to_sheet(data);

      // Styling headers & title
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 6 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: 6 } },
      ];

      ws['A1'].s = {
        font: { name: 'Nirmala UI', sz: 14, bold: true, color: { rgb: '193568' } },
        alignment: { horizontal: 'center', vertical: 'center' },
      };
      ws['A2'].s = {
        font: { name: 'Nirmala UI', sz: 11, bold: true, color: { rgb: '475569' } },
        alignment: { horizontal: 'center', vertical: 'center' },
      };

      for (let c = 0; c <= 6; c++) {
        const cellRef = XLSX.utils.encode_cell({ r: 3, c });
        if (ws[cellRef]) {
          ws[cellRef].s = {
            font: { name: 'Nirmala UI', sz: 11, bold: true, color: { rgb: 'FFFFFF' } },
            fill: { fgColor: { rgb: '193568' } },
            alignment: { horizontal: 'center', vertical: 'center' },
            border: {
              top: { style: 'thin', color: { rgb: '000000' } },
              bottom: { style: 'thin', color: { rgb: '000000' } },
              left: { style: 'thin', color: { rgb: '000000' } },
              right: { style: 'thin', color: { rgb: '000000' } },
            },
          };
        }
      }

      ws['!cols'] = [{ wch: 6 }, { wch: 15 }, { wch: 12 }, { wch: 14 }, { wch: 25 }, { wch: 45 }, { wch: 14 }];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'जावक नोंदवही');
      const filename = `Mahasangh_Letterpad_Outward_Register_${isSuperOrStatePresident ? filterDistrict : district}.xlsx`;
      XLSX.writeFile(wb, filename);
      onToast('मराठी Excel फाईल यशस्वीरीत्या डाऊनलोड झाली!', 'success');
    } catch (err: any) {
      onToast('Excel डाऊनलोड करताना त्रुटी आली: ' + (err?.message || ''), 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Banner & Navigation */}
      <div className="bg-[#193568] text-white rounded-xl border border-[#11254a] px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-4 border-[#efb24b]">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#efb24b]" />
            <h2 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-white">
              लेटर पॅड मॅनेजमेंट (जावक नोंदवही)
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-200 mt-1">
            {isSuperOrStatePresident
              ? 'केंद्रीय व जिल्हावार जावक पत्रव्यवहार व्यवस्थापन आणि मराठी Excel / PDF अहवाल'
              : `'${district}' जिल्ह्याची स्वयंचलित जावक नोंदवही (001/2026 पासून पुढे सुरू)`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBackToDirectory && (
            <button
              type="button"
              onClick={onBackToDirectory}
              className="min-h-[40px] px-3.5 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <ArrowLeft className="w-4 h-4 text-[#efb24b]" />
              <span>परत जा</span>
            </button>
          )}
          <button
            type="button"
            onClick={fetchEntries}
            disabled={isLoading}
            className="min-h-[40px] px-3.5 bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#efb24b] ${isLoading ? 'animate-spin' : ''}`} />
            <span>ताजे करा</span>
          </button>
        </div>
      </div>

      {/* SECTION 1: New Outward Entry Form (For District President or State President) */}
      <div className="bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden">
        <div className="bg-slate-100 px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm sm:text-base font-bold text-[#193568] flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#df6b16]" />
            <span>नवीन जावक क्रमांक नोंदवा</span>
          </h3>
          <div className="text-xs font-bold text-slate-700 bg-white px-3 py-1 rounded-md border border-slate-300 shadow-xs tabular-nums">
            पुढील संभाव्य जावक क्र.: <span className="text-[#df6b16]">{nextOutwardNumberPreview}</span>
          </div>
        </div>

        <form onSubmit={handleCreateSubmit} className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* District Selector (If State President) */}
            {isSuperOrStatePresident && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  जिल्हा निवडा:
                </label>
                <select
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-[#193568] focus:outline-none focus:border-[#193568] cursor-pointer"
                >
                  {MAHARASHTRA_36_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Recipient Dropdown */}
            <div className={isSuperOrStatePresident ? '' : 'sm:col-span-2'}>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                निवेदन कोणास द्यावयाचे आहे? (प्राप्तकर्ता):
              </label>
              <select
                value={recipientType}
                onChange={(e) => setRecipientType(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-800 focus:outline-none focus:border-[#193568] cursor-pointer"
              >
                {RECIPIENT_PRESETS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {/* Custom Recipient Name Input (If 'इतर') */}
            {recipientType === 'इतर' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  इतर अधिकारी / कार्यालय नाव लिहा:
                </label>
                <input
                  type="text"
                  required
                  placeholder="उदा. जिल्हाधिकारी / माननीय मंत्री महोदय"
                  value={customRecipientName}
                  onChange={(e) => setCustomRecipientName(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#193568]"
                />
              </div>
            )}

            {/* Letter Date */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                दिनांक:
              </label>
              <input
                type="date"
                required
                value={letterDate}
                onChange={(e) => setLetterDate(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold tabular-nums focus:outline-none focus:border-[#193568]"
              />
            </div>
          </div>

          {/* Subject */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              निवेदन / पत्राचा विषय:
            </label>
            <textarea
              rows={2}
              required
              placeholder="पत्रानुसार निवेदनाचा सविस्तर विषय येथे टाईप करा..."
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full p-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#193568]"
            />
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[46px] px-6 bg-[#df6b16] hover:bg-[#c2590d] text-white font-bold rounded-lg text-sm inline-flex items-center gap-2 cursor-pointer transition-colors shadow-sm disabled:opacity-60"
            >
              <Plus className="w-4 h-4" />
              <span>{isSubmitting ? 'जनरेट होत आहे...' : 'जावक क्रमांक जनरेट करा'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* SECTION 2: Outward Register Table & Centralized Filters */}
      <div className="bg-white rounded-xl border border-slate-300 shadow-sm overflow-hidden">
        {/* Filter Bar */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-[#193568]">
                जावक नोंदवही यादी ({filteredEntries.length} नोंदी)
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrintA4Bw}
                className="min-h-[40px] px-3.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                title="साधी ब्लॅक अँड व्हाईट A4 PDF प्रिंट घ्या"
              >
                <Printer className="w-4 h-4 text-[#193568]" />
                <span>A4 B&W PDF प्रिंट</span>
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                className="min-h-[40px] px-3.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shadow-xs"
                title="मराठी Excel फाईल डाऊनलोड करा"
              >
                <Download className="w-4 h-4 text-white" />
                <span>मराठी Excel डाऊनलोड</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-12 gap-3 pt-1">
            {isSuperOrStatePresident && (
              <div className="lg:col-span-3">
                <select
                  value={filterDistrict}
                  onChange={(e) => setFilterDistrict(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-[#193568] focus:outline-none focus:border-[#193568] cursor-pointer"
                >
                  <option value="सर्व जिल्हे">सर्व जिल्हे (एकत्रित)</option>
                  {MAHARASHTRA_36_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d} {districtSummaryMap.get(d) ? `(${districtSummaryMap.get(d)})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={isSuperOrStatePresident ? 'lg:col-span-5' : 'sm:col-span-2'}>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="जावक क्र., अधिकारी, किंवा विषय शोधा..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full min-h-[40px] pl-9 pr-8 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-[#193568]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="lg:col-span-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold tabular-nums focus:outline-none focus:border-[#193568]"
                title="प्रारंभ दिनांक"
              />
            </div>
            <div className="lg:col-span-2">
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold tabular-nums focus:outline-none focus:border-[#193568]"
                title="अखेर दिनांक"
              />
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="p-4 bg-rose-50 border-b border-rose-200 text-xs sm:text-sm text-rose-700 font-semibold">
            {errorMsg}
          </div>
        )}

        {isLoading ? (
          <div className="p-8 text-center text-xs text-slate-500">माहिती लोड होत आहे...</div>
        ) : filteredEntries.length === 0 ? (
          <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
            कोणतीही जावक नोंद आढळली नाही. वर दिलेल्या फॉर्ममधून पहिली नोंद तयार करा.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-700">
                  <th className="py-2.5 px-3 w-14 text-center">अ.क्र.</th>
                  <th className="py-2.5 px-3 w-32">जावक क्रमांक</th>
                  <th className="py-2.5 px-3 w-28 text-center">दिनांक</th>
                  {isSuperOrStatePresident && <th className="py-2.5 px-3 w-28">जिल्हा</th>}
                  <th className="py-2.5 px-3 w-48">प्राप्तकर्ता / अधिकारी</th>
                  <th className="py-2.5 px-3">निवेदनाचा विषय</th>
                  <th className="py-2.5 px-3 w-24 text-center">कृती</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.map((e, idx) => (
                  <tr key={e.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-3 text-center text-xs font-bold text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-[#193568] tabular-nums">
                      {e.outwardNumber}
                    </td>
                    <td className="py-2.5 px-3 text-center text-xs font-semibold text-slate-600 tabular-nums">
                      {e.letterDate}
                    </td>
                    {isSuperOrStatePresident && (
                      <td className="py-2.5 px-3 font-semibold text-slate-800 text-xs sm:text-sm">
                        {e.district}
                      </td>
                    )}
                    <td className="py-2.5 px-3 font-bold text-slate-800 text-xs sm:text-sm">
                      {e.recipientName || e.recipientType}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700 text-xs sm:text-sm leading-snug">
                      {e.subject}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(e)}
                        className="min-h-[36px] px-2.5 bg-slate-100 hover:bg-[#193568] hover:text-white text-[#193568] rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                        title="विषय किंवा प्राप्तकर्ता दुरुस्त करा"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>दुरुस्त</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* EDIT MODAL */}
      {editingEntry && (
        <div className="fixed inset-0 z-[9999] w-screen h-[100dvh] overflow-y-auto overscroll-contain bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-300 shadow-2xl max-w-lg w-full overflow-hidden flex flex-col">
            <div className="bg-[#193568] text-white px-5 py-3.5 flex items-center justify-between border-b-2 border-[#efb24b]">
              <h3 className="font-serifDevanagari text-base font-bold">
                जावक नोंद दुरुस्त करा · {editingEntry.outwardNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="text-slate-200 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateSubmit} className="p-5 space-y-4">
              <div className="text-xs text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                जिल्हा: <strong className="text-slate-800">{editingEntry.district}</strong> · जावक क्रमांक{' '}
                <strong className="text-[#193568] font-mono">{editingEntry.outwardNumber}</strong> हा ऑडिट सुरक्षिततेमुळे बदलता येणार नाही.
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  निवेदन कोणास द्यावयाचे आहे? (प्राप्तकर्ता):
                </label>
                <select
                  value={editRecipientType}
                  onChange={(e) => setEditRecipientType(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm font-bold text-slate-800 focus:outline-none focus:border-[#193568] cursor-pointer"
                >
                  {RECIPIENT_PRESETS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              {editRecipientType === 'इतर' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    इतर अधिकारी / कार्यालय नाव लिहा:
                  </label>
                  <input
                    type="text"
                    required
                    value={editCustomName}
                    onChange={(e) => setEditCustomName(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#193568]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">दिनांक:</label>
                <input
                  type="date"
                  required
                  value={editLetterDate}
                  onChange={(e) => setEditLetterDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm font-bold tabular-nums focus:outline-none focus:border-[#193568]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">निवेदनाचा विषय:</label>
                <textarea
                  rows={3}
                  required
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="w-full p-3 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#193568]"
                />
              </div>

              <div className="pt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEntry(null)}
                  className="flex-1 py-2.5 border border-slate-300 rounded-lg font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  रद्द करा
                </button>
                <button
                  type="submit"
                  disabled={isUpdating}
                  className="flex-1 py-2.5 bg-[#193568] hover:bg-[#11254a] text-white rounded-lg font-bold cursor-pointer disabled:opacity-60"
                >
                  {isUpdating ? 'अद्ययावत होत आहे...' : 'बदल जतन करा'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
