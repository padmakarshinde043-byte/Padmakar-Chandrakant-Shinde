import React, { useEffect, useMemo, useState } from 'react';
import {
  Contact,
  Download,
  Share2,
  RefreshCw,
  Search,
  Check,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Phone,
  Users,
} from 'lucide-react';
import { Leader, MAHARASHTRA_DISTRICTS } from '../data/mahasanghData';
import { OfficialMember } from '../data/rkMaharashtraData';
import { fetchOfficials } from '../services/rkFirebaseService';
import { toEnglishDigits } from '../utils/formatters';
import {
  VCF_CATEGORIES,
  VcfCategoryKey,
  VcfContactEntry,
  buildVcfContactsPool,
  buildVcfFilename,
  generateVcfContent,
} from '../utils/vcfGenerator';

interface AdminVcfGeneratorPanelProps {
  dynamicLeaders: Leader[];
}

export const AdminVcfGeneratorPanel: React.FC<AdminVcfGeneratorPanelProps> = ({
  dynamicLeaders,
}) => {
  const [officialsList, setOfficialsList] = useState<OfficialMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategories, setSelectedCategories] = useState<VcfCategoryKey[]>([
    'district_presidents',
  ]);
  const [districtFilter, setDistrictFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [includeMiddleName, setIncludeMiddleName] = useState<boolean>(false);
  const [excludePlaceholders, setExcludePlaceholders] = useState<boolean>(true);
  const [excludedMobiles, setExcludedMobiles] = useState<Set<string>>(new Set());
  const [showMissingSection, setShowMissingSection] = useState<boolean>(false);
  const [actionMessage, setActionMessage] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const loadOfficials = async (forceRefresh = false) => {
    setIsLoading(true);
    try {
      const list = await fetchOfficials(forceRefresh);
      if (Array.isArray(list)) {
        setOfficialsList(list);
      }
    } catch (err) {
      console.warn('Error loading officials for VCF generator:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOfficials(false);
  }, []);

  const pool = useMemo(() => {
    return buildVcfContactsPool({
      dynamicLeaders,
      officials: officialsList,
      selectedCategories,
      districtFilter,
      includeMiddleName,
      excludePlaceholders,
    });
  }, [
    dynamicLeaders,
    officialsList,
    selectedCategories,
    districtFilter,
    includeMiddleName,
    excludePlaceholders,
  ]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return pool.contacts;
    const qDigits = toEnglishDigits(q).replace(/\D/g, '');
    return pool.contacts.filter((c) => {
      const text = `${c.formattedContactName} ${c.roleTitle} ${c.locationLabel} ${c.district} ${c.taluka} ${c.mobile10}`.toLowerCase();
      if (text.includes(q)) return true;
      if (qDigits.length >= 3 && c.mobile10.includes(qDigits)) return true;
      return false;
    });
  }, [pool.contacts, searchQuery]);

  const selectedContactsToExport = useMemo(() => {
    return filteredContacts.filter((c) => !excludedMobiles.has(c.mobile10));
  }, [filteredContacts, excludedMobiles]);

  const toggleCategory = (key: VcfCategoryKey) => {
    setActionMessage(null);
    setSelectedCategories((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const selectOnlyCategory = (key: VcfCategoryKey) => {
    setActionMessage(null);
    setSelectedCategories([key]);
  };

  const selectAllCategories = () => {
    setActionMessage(null);
    setSelectedCategories(VCF_CATEGORIES.map((c) => c.key));
  };

  const clearAllCategories = () => {
    setActionMessage(null);
    setSelectedCategories([]);
  };

  const selectCoreExecutivePreset = () => {
    setActionMessage(null);
    setSelectedCategories([
      'district_presidents',
      'district_secretaries',
      'state_karyadhyaksha',
      'district_karyadhyaksha',
      'state_executive',
      'women_wing',
      'treasurers',
    ]);
  };

  const togglePerson = (mobile10: string) => {
    setExcludedMobiles((prev) => {
      const next = new Set(prev);
      if (next.has(mobile10)) next.delete(mobile10);
      else next.add(mobile10);
      return next;
    });
  };

  const toggleAllVisiblePersons = () => {
    const allVisibleSelected =
      filteredContacts.length > 0 &&
      filteredContacts.every((c) => !excludedMobiles.has(c.mobile10));

    setExcludedMobiles((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const c of filteredContacts) next.add(c.mobile10);
      } else {
        for (const c of filteredContacts) next.delete(c.mobile10);
      }
      return next;
    });
  };

  const triggerVcfDownload = (contactsToExport: VcfContactEntry[], filename: string): Blob => {
    const vcfText = generateVcfContent(contactsToExport);
    const blob = new Blob([vcfText], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return blob;
  };

  const handleDownloadVcf = () => {
    if (selectedContactsToExport.length === 0) {
      setActionMessage({
        type: 'error',
        text: 'डाऊनलोड करण्यासाठी किमान एक वैध मोबाईल नंबर असलेला पदाधिकारी निवडा.',
      });
      return;
    }

    const filename = buildVcfFilename(selectedCategories, districtFilter);
    triggerVcfDownload(selectedContactsToExport, filename);
    setActionMessage({
      type: 'success',
      text: `${toEnglishDigits(String(selectedContactsToExport.length))} पदाधिकाऱ्यांची "${filename}" फाईल यशस्वीरित्या डाऊनलोड झाली. आता ही फाईल WhatsApp द्वारे कोणालाही पाठवता येईल.`,
    });
  };

  const handleShareVcf = async () => {
    if (selectedContactsToExport.length === 0) {
      setActionMessage({
        type: 'error',
        text: 'शेअर करण्यासाठी किमान एक वैध मोबाईल नंबर असलेला पदाधिकारी निवडा.',
      });
      return;
    }

    const filename = buildVcfFilename(selectedCategories, districtFilter);
    const vcfText = generateVcfContent(selectedContactsToExport);
    const file = new File([vcfText], filename, { type: 'text/vcard' });

    const nav = typeof navigator !== 'undefined' ? navigator : undefined;
    if (nav && typeof nav.share === 'function') {
      const canShareFiles =
        typeof nav.canShare !== 'function' || nav.canShare({ files: [file] });
      if (canShareFiles) {
        try {
          await nav.share({
            title: 'महासंघ पदाधिकारी कॉन्टॅक्ट यादी (VCF)',
            text: `महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ — ${toEnglishDigits(String(selectedContactsToExport.length))} पदाधिकाऱ्यांचे कॉन्टॅक्ट्स (फक्त १ क्लिकवर सर्व नंबर मोबाईलमध्ये सेव करा).`,
            files: [file],
          });
          setActionMessage({
            type: 'success',
            text: 'VCF फाईल शेअर करण्यासाठी उघडली आहे.',
          });
          return;
        } catch (err: any) {
          if (err?.name === 'AbortError') return;
        }
      }
    }

    // Desktop / non-WebShare fallback: download VCF directly and guide user
    triggerVcfDownload(selectedContactsToExport, filename);
    setActionMessage({
      type: 'info',
      text: `फाईल "${filename}" डाऊनलोड झाली आहे. डेस्कटॉपवरून ती थेट WhatsApp Web मध्ये अटॅच करून पाठवा — समोरचा सदस्य त्यावर क्लिक करताच सर्व ${toEnglishDigits(String(selectedContactsToExport.length))} नंबर एकाच वेळी सेव होतील.`,
    });
  };

  const sampleContact = selectedContactsToExport[0] || pool.contacts[0] || null;
  const allVisibleChecked =
    filteredContacts.length > 0 &&
    filteredContacts.every((c) => !excludedMobiles.has(c.mobile10));

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white border border-[#e7ded1] rounded-2xl p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#df6b16]">
              सुपर ॲडमिन · कॉन्टॅक्ट व्हिकार्ड निर्यात प्रणाली
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#0b1e36] flex items-center gap-2.5">
              <Contact className="w-6 h-6 text-[#193568] shrink-0" />
              <span>व्हीसीएफ जनरेटर (VCF Generator)</span>
            </h2>
            <p className="text-xs sm:text-sm text-[#607184] max-w-2xl">
              जिल्हाध्यक्ष, जिल्हा सचिव, कार्याध्यक्ष, राज्य व महिला कार्यकारिणी किंवा कोषाध्यक्ष यांची स्वतंत्र किंवा एकत्रित VCF फाईल तयार करा. ही फाईल WhatsApp वर पाठवल्यास एका क्लिकमध्ये सर्व नंबर मोबाईलमध्ये सेव होतात.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => loadOfficials(true)}
              disabled={isLoading}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-[#d6cfc2] bg-[#fbf8f2] hover:bg-[#f2ece0] text-[#0b1e36] text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              <span>डेटा ताजा करा</span>
            </button>

            <button
              type="button"
              onClick={handleShareVcf}
              disabled={selectedContactsToExport.length === 0}
              className="min-h-[40px] px-4 py-2 rounded-lg border border-emerald-600 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Share2 className="w-4 h-4" />
              <span>WhatsApp / शेअर करा</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadVcf}
              disabled={selectedContactsToExport.length === 0}
              className="min-h-[40px] px-5 py-2 rounded-lg bg-[#193568] hover:bg-[#0b1e36] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4 text-[#efb24b]" />
              <span className="tabular-nums">
                VCF डाऊनलोड करा ({toEnglishDigits(String(selectedContactsToExport.length))})
              </span>
            </button>
          </div>
        </div>

        {/* Contact Naming Formula Banner */}
        <div className="mt-4 pt-4 border-t border-[#e7ded1] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
          <div className="text-[#102a43]">
            <span className="font-bold text-[#0b1e36]">कॉन्टॅक्ट सेव्ह होण्याचे स्वरूप: </span>
            <span className="text-[#607184]">[पदनाम], [जिल्ह्याचे नाव] [प्रथम नाव] [आडनाव] · +91 मोबाईल नंबर</span>
          </div>
          {sampleContact && (
            <div className="font-mono tabular-nums text-[#0b1e36] bg-[#fbf8f2] border border-[#e7ded1] rounded-lg px-3 py-1.5">
              उदा: <span className="font-bold">{sampleContact.formattedContactName}</span> · {sampleContact.e164Phone}
            </div>
          )}
        </div>

        {actionMessage && (
          <div
            role="status"
            className={`mt-4 p-3 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 ${
              actionMessage.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : actionMessage.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            {actionMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            )}
            <span>{actionMessage.text}</span>
          </div>
        )}
      </div>

      {/* Category Selection Grid */}
      <div className="bg-white border border-[#e7ded1] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0b1e36]">
              १. पदाधिकाऱ्यांचा संवर्ग निवडा (स्वतंत्र किंवा अनेक गट एकत्र)
            </h3>
            <p className="text-xs text-[#607184]">
              फक्त एका संवर्गाची फाईल हवी असल्यास &quot;फक्त हा गट&quot; निवडा किंवा एकापेक्षा जास्त गटांवर क्लिक करून एकत्रित VCF तयार करा.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={selectCoreExecutivePreset}
              className="px-3 py-1.5 rounded-lg border border-[#d6cfc2] bg-[#fbf8f2] hover:bg-[#f2ece0] text-[#0b1e36] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              मुख्य राज्य व जिल्हा गट निवडा
            </button>
            <button
              type="button"
              onClick={selectAllCategories}
              className="px-3 py-1.5 rounded-lg border border-[#d6cfc2] bg-white hover:bg-[#fbf8f2] text-[#0b1e36] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              सर्व निवडा
            </button>
            <button
              type="button"
              onClick={clearAllCategories}
              className="px-3 py-1.5 rounded-lg border border-[#d6cfc2] bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              सर्व रद्द करा
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {VCF_CATEGORIES.map((cat) => {
            const isSelected = selectedCategories.includes(cat.key);
            const count = pool.categoryCounts[cat.key] || 0;
            return (
              <div
                key={cat.key}
                className={`rounded-xl border p-3.5 transition-colors flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'bg-[#f8faff] border-[#193568] ring-1 ring-[#193568]/20'
                    : 'bg-white border-[#e7ded1] hover:border-[#c9bfae]'
                }`}
              >
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleCategory(cat.key)}
                    aria-label={cat.label}
                    className="mt-0.5 w-4 h-4 rounded accent-[#193568] cursor-pointer shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#0b1e36] leading-snug">
                        {cat.label}
                      </span>
                      <span className="text-xs font-mono font-bold tabular-nums text-[#193568] shrink-0">
                        {toEnglishDigits(String(count))}
                      </span>
                    </div>
                    <p className="text-xs text-[#607184] mt-0.5 leading-relaxed">
                      {cat.description}
                    </p>
                  </div>
                </label>

                <div className="pt-2 border-t border-[#efe9dd] flex items-center justify-between text-[11px]">
                  <span className="text-[#607184] tabular-nums">
                    उपलब्ध नंबर: {toEnglishDigits(String(count))}
                  </span>
                  <button
                    type="button"
                    onClick={() => selectOnlyCategory(cat.key)}
                    className="font-bold text-[#df6b16] hover:text-[#b8520a] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    फक्त हा गट निवडा
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters & Preview Table */}
      <div className="bg-white border border-[#e7ded1] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0b1e36] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#193568]" />
              <span className="tabular-nums">
                २. निवडलेल्या कॉन्टॅक्ट्सची यादी ({toEnglishDigits(String(selectedContactsToExport.length))} / {toEnglishDigits(String(filteredContacts.length))} निवडले)
              </span>
            </h3>
            <p className="text-xs text-[#607184]">
              डुप्लिकेट नंबर आपोआप गाळले आहेत. एखाद्या व्यक्तीचा नंबर वगळायचा असल्यास त्यापुढील टिक काढा.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-[#607184] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="नाव, पद, जिल्हा किंवा नंबर शोधा..."
                aria-label="नाव, पद, जिल्हा किंवा नंबर शोधा"
                className="w-full sm:w-64 pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-[#d6cfc2] bg-white text-[#0b1e36] focus:outline-none focus:border-[#193568]"
              />
            </div>

            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              aria-label="जिल्हा निवडा"
              className="py-2 px-3 text-xs sm:text-sm rounded-lg border border-[#d6cfc2] bg-white text-[#0b1e36] font-semibold focus:outline-none focus:border-[#193568] cursor-pointer"
            >
              <option value="ALL">सर्व ३४ जिल्हे / राज्य</option>
              {MAHARASHTRA_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Format Toggles */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 py-2.5 px-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1] text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold text-[#102a43]">
            <input
              type="checkbox"
              checked={includeMiddleName}
              onChange={(e) => setIncludeMiddleName(e.target.checked)}
              className="w-4 h-4 accent-[#193568] cursor-pointer"
            />
            <span>मधले नाव समाविष्ट करा (बंद ठेवल्यास: प्रथम नाव + आडनाव)</span>
          </label>

          <label className="inline-flex items-center gap-2 cursor-pointer select-none font-semibold text-[#102a43]">
            <input
              type="checkbox"
              checked={excludePlaceholders}
              onChange={(e) => setExcludePlaceholders(e.target.checked)}
              className="w-4 h-4 accent-[#193568] cursor-pointer"
            />
            <span>तात्पुरते / डमी नंबर (उदा. 98000000XX) वगळा</span>
          </label>
        </div>

        {/* Contacts Table */}
        {isLoading && officialsList.length === 0 && dynamicLeaders.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#607184]">
            पदाधिकाऱ्यांची माहिती लोड होत आहे...
          </div>
        ) : selectedCategories.length === 0 ? (
          <div className="py-10 px-4 text-center border border-dashed border-[#d6cfc2] rounded-xl space-y-3">
            <p className="text-sm font-bold text-[#0b1e36]">
              सध्या कोणताही संवर्ग निवडलेला नाही.
            </p>
            <p className="text-xs text-[#607184]">
              वरील यादीतून किमान एक पदाधिकाऱ्यांचा गट निवडा (उदा. सर्व जिल्हाध्यक्ष).
            </p>
            <button
              type="button"
              onClick={() => selectOnlyCategory('district_presidents')}
              className="px-4 py-2 rounded-lg bg-[#193568] text-white text-xs font-bold cursor-pointer"
            >
              सर्व जिल्हाध्यक्ष निवडा
            </button>
          </div>
        ) : filteredContacts.length === 0 ? (
          <div className="py-10 px-4 text-center border border-dashed border-[#d6cfc2] rounded-xl space-y-2">
            <p className="text-sm font-bold text-[#0b1e36]">
              निवडलेल्या निकषानुसार वैध मोबाईल नंबर असलेले पदाधिकारी आढळले नाहीत.
            </p>
            <p className="text-xs text-[#607184]">
              जिल्हा फिल्टर &quot;सर्व ३४ जिल्हे / राज्य&quot; वर ठेवून किंवा शोध शब्द बदलून तपासा.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#e7ded1] rounded-xl">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-[#fbf8f2] border-b border-[#e7ded1] text-[#0b1e36]">
                  <th className="py-2.5 px-3 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allVisibleChecked}
                      onChange={toggleAllVisiblePersons}
                      aria-label="सर्व दृश्य कॉन्टॅक्ट्स निवडा किंवा रद्द करा"
                      className="w-4 h-4 accent-[#193568] cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-3 font-bold w-14">अ.क्र.</th>
                  <th className="py-2.5 px-3 font-bold">मोबाईलमध्ये सेव होणारे नाव</th>
                  <th className="py-2.5 px-3 font-bold">पद व जिल्हा</th>
                  <th className="py-2.5 px-3 font-bold text-right">मोबाईल नंबर</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efe9dd]">
                {filteredContacts.map((c, idx) => {
                  const isChecked = !excludedMobiles.has(c.mobile10);
                  return (
                    <tr
                      key={c.mobile10}
                      className={`transition-colors ${
                        isChecked ? 'bg-white hover:bg-[#fbf8f2]' : 'bg-slate-50/70 opacity-60'
                      }`}
                    >
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => togglePerson(c.mobile10)}
                          aria-label={`${c.formattedContactName} निवडा`}
                          className="w-4 h-4 accent-[#193568] cursor-pointer"
                        />
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#607184]">
                        {toEnglishDigits(String(idx + 1))}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#0b1e36]">
                        {c.formattedContactName}
                      </td>
                      <td className="py-2.5 px-3 text-[#607184]">
                        {c.roleTitle} · {c.locationLabel}
                        {c.taluka ? ` (ता. ${c.taluka})` : ''}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-[#0b1e36]">
                        <span className="inline-flex items-center gap-1 justify-end">
                          <Phone className="w-3.5 h-3.5 text-emerald-600" />
                          {c.e164Phone}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Missing / Unusable Phones Disclosure */}
        {pool.missingContacts.length > 0 && (
          <div className="border border-amber-200 bg-amber-50/60 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowMissingSection((prev) => !prev)}
              aria-expanded={showMissingSection}
              className="w-full px-4 py-3 flex items-center justify-between text-xs sm:text-sm font-bold text-amber-950 hover:bg-amber-100/50 cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-2 tabular-nums">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  निवडलेल्या गटांमधील {toEnglishDigits(String(pool.missingContacts.length))} पदाधिकाऱ्यांचे मोबाईल नंबर अपूर्ण / डमी असल्याने वगळले आहेत
                </span>
              </span>
              {showMissingSection ? (
                <ChevronUp className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 shrink-0" />
              )}
            </button>

            {showMissingSection && (
              <div className="px-4 pb-3 border-t border-amber-200/80 max-h-60 overflow-y-auto">
                <table className="w-full text-left text-xs mt-2">
                  <thead>
                    <tr className="text-amber-900 border-b border-amber-200">
                      <th className="py-1.5 pr-2 font-bold">नाव</th>
                      <th className="py-1.5 px-2 font-bold">पद व जिल्हा</th>
                      <th className="py-1.5 pl-2 font-bold text-right">नोंदलेला नंबर</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-amber-200/60">
                    {pool.missingContacts.map((m) => (
                      <tr key={m.id}>
                        <td className="py-1.5 pr-2 font-semibold text-[#0b1e36]">{m.name}</td>
                        <td className="py-1.5 px-2 text-[#607184]">
                          {m.roleTitle} · {m.locationLabel}
                        </td>
                        <td className="py-1.5 pl-2 text-right font-mono tabular-nums text-amber-900">
                          {m.rawPhone}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Quick bottom reminder for one-click import */}
        {selectedContactsToExport.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 text-xs text-[#607184]">
            <span className="inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
              ही .vcf फाईल WhatsApp वर पाठवल्यावर समोरचा वापरकर्ता फाईलवर क्लिक करून सर्व नंबर थेट मोबाईल Contacts मध्ये सेव करू शकतो.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
