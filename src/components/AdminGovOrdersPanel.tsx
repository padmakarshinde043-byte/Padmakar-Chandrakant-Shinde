import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  FileText,
  FolderPlus,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { GovOrder } from '../data/mahasanghData';
import {
  deleteGovOrderFromFirestore,
  fetchGovOrders,
  fetchGovOrderSections,
  saveGovOrderSections,
  saveGovOrderToFirestore,
} from '../firebase';
import { CloudinaryConfig, uploadGrFileToServerDisk } from '../utils/cloudinary';
import { toEnglishDigits } from '../utils/formatters';
import {
  ALL_GR_SECTION_KEY,
  UNCATEGORIZED_GR_SECTION_KEY,
  addGrSection,
  computeGrSectionCounts,
  deleteGrSection,
  filterGovOrdersBySectionAndSearch,
  isSafeGovOrderUrl,
  mergeEffectiveGrSections,
  normalizeGrSectionName,
  renameGrSection,
  reorderGrSections,
} from '../utils/grSections';

interface ConfirmDialogRequest {
  title: string;
  message: string;
  confirmLabel: string;
  isDanger?: boolean;
  onConfirm: () => Promise<void> | void;
}

interface AdminGovOrdersPanelProps {
  govOrders: GovOrder[];
  setGovOrders: React.Dispatch<React.SetStateAction<GovOrder[]>>;
  govOrderSections: string[];
  setGovOrderSections: React.Dispatch<React.SetStateAction<string[]>>;
  cloudinaryConfig: CloudinaryConfig;
  onRequestConfirm: (req: ConfirmDialogRequest) => void;
  onFeedback: (text: string, type: 'success' | 'error') => void;
}

export const AdminGovOrdersPanel: React.FC<AdminGovOrdersPanelProps> = ({
  govOrders,
  setGovOrders,
  govOrderSections,
  setGovOrderSections,
  cloudinaryConfig,
  onRequestConfirm,
  onFeedback,
}) => {
  // Section Manager state
  const [newSectionName, setNewSectionName] = useState('');
  const [sectionError, setSectionError] = useState('');
  const [sectionSuccess, setSectionSuccess] = useState('');
  const [isSavingSections, setIsSavingSections] = useState(false);
  const [editingSectionName, setEditingSectionName] = useState<string | null>(null);
  const [editingSectionDraft, setEditingSectionDraft] = useState('');

  // Upload GR form state
  const [goTitle, setGoTitle] = useState('');
  const [goDate, setGoDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [goType, setGoType] = useState<GovOrder['type']>('शासन निर्णय');
  const [goSection, setGoSection] = useState('');
  const [quickInlineSectionName, setQuickInlineSectionName] = useState('');
  const [showQuickInlineSection, setShowQuickInlineSection] = useState(false);
  const [goFileUrl, setGoFileUrl] = useState('');
  const [goDriveUrl, setGoDriveUrl] = useState('');
  const [goSummary, setGoSummary] = useState('');
  const [isUploadingGoFile, setIsUploadingGoFile] = useState(false);
  const [isSavingGo, setIsSavingGo] = useState(false);
  const [goCreatedSuccess, setGoCreatedSuccess] = useState(false);
  const [goError, setGoError] = useState('');

  // Published GR filter & inline section assignment state
  const [selectedFilterSection, setSelectedFilterSection] = useState<string>(ALL_GR_SECTION_KEY);
  const [listSearch, setListSearch] = useState('');
  const [savingOrderId, setSavingOrderId] = useState<string | null>(null);
  const [savedOrderId, setSavedOrderId] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Ensure fresh GRs and sections when entering the GR admin tab
  useEffect(() => {
    let active = true;
    Promise.allSettled([fetchGovOrders(false), fetchGovOrderSections(false)]).then(([ordersRes, sectionsRes]) => {
      if (!active) return;
      if (ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value)) {
        setGovOrders(ordersRes.value);
      }
      if (sectionsRes.status === 'fulfilled' && Array.isArray(sectionsRes.value)) {
        setGovOrderSections(sectionsRes.value);
      }
    });
    return () => {
      active = false;
    };
  }, [setGovOrders, setGovOrderSections]);

  const effectiveSections = useMemo(
    () => mergeEffectiveGrSections(govOrderSections, govOrders),
    [govOrderSections, govOrders]
  );

  const counts = useMemo(
    () => computeGrSectionCounts(effectiveSections, govOrders),
    [effectiveSections, govOrders]
  );

  const filteredOrders = useMemo(
    () => filterGovOrdersBySectionAndSearch(govOrders, selectedFilterSection, listSearch),
    [govOrders, selectedFilterSection, listSearch]
  );

  const handleRefreshAll = async () => {
    setIsRefreshing(true);
    try {
      const [orders, sections] = await Promise.all([fetchGovOrders(true), fetchGovOrderSections(true)]);
      setGovOrders(orders);
      setGovOrderSections(sections);
      onFeedback('जीआर आणि सेक्शन यादी ताजी केली आहे.', 'success');
    } catch (err: any) {
      onFeedback('माहिती रिफ्रेश करता आली नाही: ' + (err?.message || ''), 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  const flashSectionSuccess = (msg: string) => {
    setSectionSuccess(msg);
    window.setTimeout(() => setSectionSuccess(''), 3500);
  };

  const handleAddSection = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSectionError('');
    const result = addGrSection(effectiveSections, newSectionName);
    if (result.error || !result.addedName) {
      setSectionError(result.error || 'सेक्शन जोडता आला नाही.');
      return;
    }

    setIsSavingSections(true);
    try {
      const saved = await saveGovOrderSections(result.sections);
      setGovOrderSections(saved);
      setNewSectionName('');
      if (!goSection) {
        setGoSection(result.addedName);
      }
      flashSectionSuccess(`"${result.addedName}" सेक्शन तयार केला आहे.`);
      onFeedback(`"${result.addedName}" सेक्शन तयार झाला.`, 'success');
    } catch (err: any) {
      setSectionError('सेक्शन सेव्ह करताना त्रुटी आली: ' + (err?.message || ''));
    } finally {
      setIsSavingSections(false);
    }
  };

  const handleQuickAddInlineSection = async () => {
    setGoError('');
    const result = addGrSection(effectiveSections, quickInlineSectionName);
    if (result.error || !result.addedName) {
      setGoError(result.error || 'कृपया वैध सेक्शनचे नाव टाका.');
      return;
    }
    setIsSavingSections(true);
    try {
      const saved = await saveGovOrderSections(result.sections);
      setGovOrderSections(saved);
      setGoSection(result.addedName);
      setQuickInlineSectionName('');
      setShowQuickInlineSection(false);
      onFeedback(`"${result.addedName}" सेक्शन तयार करून निवडला आहे.`, 'success');
    } catch (err: any) {
      setGoError('सेक्शन तयार करताना त्रुटी: ' + (err?.message || ''));
    } finally {
      setIsSavingSections(false);
    }
  };

  const handleConfirmRenameSection = async (oldName: string) => {
    setSectionError('');
    const res = renameGrSection(effectiveSections, govOrders, oldName, editingSectionDraft);
    if (res.error || !res.newName) {
      setSectionError(res.error || 'सेक्शनचे नाव बदलता आले नाही.');
      return;
    }

    setIsSavingSections(true);
    try {
      const saved = await saveGovOrderSections(res.sections, {
        renameFrom: oldName,
        renameTo: res.newName,
      });
      setGovOrderSections(saved);
      setGovOrders(res.orders);
      if (goSection === oldName) setGoSection(res.newName);
      if (selectedFilterSection === oldName) setSelectedFilterSection(res.newName);
      setEditingSectionName(null);
      setEditingSectionDraft('');
      flashSectionSuccess(`सेक्शनचे नाव "${res.newName}" असे बदलले आहे.`);
      onFeedback(`"${oldName}" बदलून "${res.newName}" केले.`, 'success');
    } catch (err: any) {
      setSectionError('नाव बदलताना त्रुटी: ' + (err?.message || ''));
    } finally {
      setIsSavingSections(false);
    }
  };

  const handleReorderSection = async (index: number, direction: 'up' | 'down') => {
    const next = reorderGrSections(effectiveSections, index, direction);
    if (next === effectiveSections) return;
    setIsSavingSections(true);
    setSectionError('');
    try {
      const saved = await saveGovOrderSections(next);
      setGovOrderSections(saved);
    } catch (err: any) {
      setSectionError('क्रम बदलताना त्रुटी: ' + (err?.message || ''));
    } finally {
      setIsSavingSections(false);
    }
  };

  const handleRequestDeleteSection = (targetName: string) => {
    const attachedCount = counts.bySection[targetName] || 0;
    onRequestConfirm({
      title: 'जीआर सेक्शन काढून टाका',
      message:
        attachedCount > 0
          ? `"${targetName}" हा सेक्शन काढायचा आहे का? यातील ${attachedCount} जीआर डिलीट होणार नाहीत — ते 'सर्व जीआर' मध्ये सुरक्षित राहतील.`
          : `"${targetName}" हा सेक्शन काढून टाकायचा आहे का?`,
      confirmLabel: 'सेक्शन काढा',
      isDanger: true,
      onConfirm: async () => {
        setIsSavingSections(true);
        try {
          const res = deleteGrSection(effectiveSections, govOrders, targetName);
          const saved = await saveGovOrderSections(res.sections, { removedSection: targetName });
          setGovOrderSections(saved);
          setGovOrders(res.orders);
          if (goSection === targetName) setGoSection('');
          if (selectedFilterSection === targetName) setSelectedFilterSection(ALL_GR_SECTION_KEY);
          onFeedback(`"${targetName}" सेक्शन काढला आहे.`, 'success');
        } catch (err: any) {
          onFeedback('सेक्शन काढताना त्रुटी: ' + (err?.message || ''), 'error');
        } finally {
          setIsSavingSections(false);
        }
      },
    });
  };

  const handleGoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingGoFile(true);
    setGoError('');
    try {
      const result = await uploadGrFileToServerDisk(file, cloudinaryConfig);
      setGoFileUrl(result.url);
    } catch (err: any) {
      setGoError('फाईल अपलोड अयशस्वी: ' + (err?.message || ''));
    } finally {
      setIsUploadingGoFile(false);
      e.target.value = '';
    }
  };

  const handleCreateGovOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setGoError('');

    const cleanTitle = toEnglishDigits(goTitle.trim());
    if (!cleanTitle) {
      setGoError('कृपया शासन निर्णय / परिपत्रकाचे शीर्षक (Title) टाका.');
      return;
    }

    const cleanDriveUrl = goDriveUrl.trim();
    if (cleanDriveUrl && !isSafeGovOrderUrl(cleanDriveUrl)) {
      setGoError('कृपया वैध Google Drive किंवा https:// लिंक टाका.');
      return;
    }

    const cleanSection = normalizeGrSectionName(goSection);
    const newGovOrder: GovOrder = {
      id: `go-${Date.now()}`,
      title: cleanTitle,
      date: goDate || new Date().toISOString().split('T')[0],
      type: goType,
      ...(cleanSection ? { section: cleanSection } : {}),
      fileUrl: goFileUrl || undefined,
      driveUrl: cleanDriveUrl || undefined,
      summary: toEnglishDigits(goSummary.trim()) || undefined,
      createdAt: new Date().toISOString(),
    };

    setIsSavingGo(true);
    try {
      await saveGovOrderToFirestore(newGovOrder);
      setGovOrders((prev) => [newGovOrder, ...prev]);

      // If section is brand-new, keep section list synced
      if (cleanSection && !effectiveSections.some((s) => s.toLowerCase() === cleanSection.toLowerCase())) {
        const nextSections = [...effectiveSections, cleanSection];
        const saved = await saveGovOrderSections(nextSections);
        setGovOrderSections(saved);
      }

      setGoCreatedSuccess(true);
      setGoTitle('');
      setGoSummary('');
      setGoFileUrl('');
      setGoDriveUrl('');
      setGoDate(new Date().toISOString().split('T')[0]);
      onFeedback('नवीन शासन निर्णय / परिपत्रक प्रसिद्ध झाले.', 'success');
      window.setTimeout(() => setGoCreatedSuccess(false), 4000);
    } catch (err: any) {
      setGoError('जीआर सेव्ह करताना त्रुटी: ' + (err?.message || ''));
    } finally {
      setIsSavingGo(false);
    }
  };

  const handleAssignOrderSection = async (order: GovOrder, nextSectionRaw: string) => {
    const cleanSection = normalizeGrSectionName(nextSectionRaw);
    const updatedOrder: GovOrder = {
      ...order,
      ...(cleanSection ? { section: cleanSection } : { section: undefined }),
    };

    setSavingOrderId(order.id);
    try {
      await saveGovOrderToFirestore(updatedOrder);
      setGovOrders((prev) => prev.map((item) => (item.id === order.id ? updatedOrder : item)));
      setSavedOrderId(order.id);
      window.setTimeout(() => {
        setSavedOrderId((curr) => (curr === order.id ? null : curr));
      }, 2200);
    } catch (err: any) {
      onFeedback('सेक्शन अपडेट करता आला नाही: ' + (err?.message || ''), 'error');
    } finally {
      setSavingOrderId(null);
    }
  };

  const handleDeleteGovOrder = (order: GovOrder) => {
    onRequestConfirm({
      title: 'जीआर / शासन निर्णय काढून टाका',
      message: `"${order.title}" हा जीआर कायमस्वरूपी काढून टाकायचा आहे का?`,
      confirmLabel: 'काढून टाका',
      isDanger: true,
      onConfirm: async () => {
        try {
          await deleteGovOrderFromFirestore(order.id);
          setGovOrders((prev) => prev.filter((go) => go.id !== order.id));
          onFeedback('जीआर काढून टाकला आहे.', 'success');
        } catch (err: any) {
          onFeedback('डिलीट अयशस्वी: ' + (err?.message || ''), 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-gradient-to-r from-[#0b1e36] to-[#17366d] text-white p-5 rounded-2xl shadow-sm">
        <div>
          <h2 className="text-lg sm:text-xl font-black tracking-tight flex items-center gap-2">
            <FileText className="w-5 h-5 text-amber-400 shrink-0" />
            <span>शासन निर्णय (GR) व सेक्शन व्यवस्थापन</span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-200 mt-1">
            सेक्शन तयार करा, जीआर अपलोड करा आणि सर्व शासन निर्णयांचे विषयानुसार सोपे वर्गीकरण करा.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefreshAll}
          disabled={isRefreshing}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>ताजी माहिती लोड करा</span>
        </button>
      </div>

      {/* ===================================================================
          १. जीआर सेक्शन व्यवस्थापन (Create / Rename / Reorder / Delete Sections)
         =================================================================== */}
      <section className="bg-white p-5 sm:p-7 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0b1e36] flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#df6b16]" />
              <span>१. जीआर सेक्शन तयार व व्यवस्थापित करा</span>
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              येथे तयार केलेले सेक्शन वेबसाईटवरील <strong>शासन निर्णय व परिपत्रके</strong> पानावर वरती ठळक कॅप्सूल स्वरूपात एका बाजूला एक दिसतील.
            </p>
          </div>
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-900 self-start sm:self-auto">
            एकूण सेक्शन: {effectiveSections.length}
          </span>
        </div>

        {sectionSuccess && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{sectionSuccess}</span>
          </div>
        )}
        {sectionError && (
          <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{sectionError}</span>
          </div>
        )}

        {/* Add New Section Form */}
        <form onSubmit={handleAddSection} className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1">
            <label htmlFor="gr-new-section-input" className="sr-only">
              नवीन सेक्शनचे नाव
            </label>
            <input
              id="gr-new-section-input"
              type="text"
              value={newSectionName}
              onChange={(e) => {
                setNewSectionName(e.target.value);
                if (sectionError) setSectionError('');
              }}
              placeholder="नवीन सेक्शनचे हेडिंग टाका (उदा. पदोन्नती, बदली धोरण, वेतनश्रेणी, प्रवास भत्ता...)"
              maxLength={120}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0b1e36] focus:ring-2 focus:ring-[#0b1e36]/10"
            />
          </div>
          <button
            type="submit"
            disabled={isSavingSections}
            className="inline-flex items-center justify-center gap-1.5 bg-[#0b1e36] hover:bg-[#17366d] disabled:opacity-50 text-white font-bold px-5 py-2.5 rounded-xl text-sm transition-colors cursor-pointer shrink-0 shadow-xs"
          >
            <FolderPlus className="w-4 h-4 text-amber-300" />
            <span>सेक्शन तयार करा</span>
          </button>
        </form>

        {/* Created Sections List (Capsule preview + Rename / Reorder / Delete) */}
        {effectiveSections.length === 0 ? (
          <div className="p-4 text-center text-xs sm:text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-300">
            अद्याप कोणताही सेक्शन तयार केलेला नाही. वर सेक्शनचे नाव टाकून पहिला सेक्शन तयार करा.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5 pt-1">
            {effectiveSections.map((sec, idx) => {
              const isEditing = editingSectionName === sec;
              const secCount = counts.bySection[sec] || 0;

              if (isEditing) {
                return (
                  <div
                    key={sec}
                    className="inline-flex items-center gap-1.5 bg-amber-50 border-2 border-amber-400 rounded-full px-3 py-1.5 shadow-xs"
                  >
                    <input
                      type="text"
                      value={editingSectionDraft}
                      onChange={(e) => setEditingSectionDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleConfirmRenameSection(sec);
                        } else if (e.key === 'Escape') {
                          setEditingSectionName(null);
                          setEditingSectionDraft('');
                        }
                      }}
                      aria-label={`"${sec}" सेक्शनचे नवीन नाव`}
                      className="text-xs sm:text-sm font-bold text-[#0b1e36] bg-white border border-amber-300 rounded-full px-3 py-1 focus:outline-none w-44 sm:w-56"
                      autoFocus
                    />
                    <button
                      type="button"
                      onClick={() => handleConfirmRenameSection(sec)}
                      disabled={isSavingSections}
                      aria-label={`"${sec}" सेक्शनचे नाव सेव्ह करा`}
                      className="p-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSectionName(null);
                        setEditingSectionDraft('');
                      }}
                      aria-label="नाव बदलणे रद्द करा"
                      className="p-1.5 rounded-full bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              }

              return (
                <div
                  key={sec}
                  className="inline-flex items-center gap-1.5 bg-slate-50 hover:bg-emerald-50/70 border border-slate-300 rounded-full pl-3.5 pr-2 py-1.5 shadow-2xs transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedFilterSection(sec)}
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#0b1e36] hover:text-emerald-800 cursor-pointer"
                    title="या सेक्शनचे जीआर खाली पहा"
                  >
                    <span>{sec}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-mono font-bold">
                      {secCount}
                    </span>
                  </button>

                  <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200">
                    <button
                      type="button"
                      onClick={() => handleReorderSection(idx, 'up')}
                      disabled={idx === 0 || isSavingSections}
                      aria-label={`"${sec}" आधी घ्या`}
                      title="आधी घ्या"
                      className="p-1 rounded-full text-slate-500 hover:text-[#0b1e36] hover:bg-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReorderSection(idx, 'down')}
                      disabled={idx === effectiveSections.length - 1 || isSavingSections}
                      aria-label={`"${sec}" पुढे घ्या`}
                      title="पुढे घ्या"
                      className="p-1 rounded-full text-slate-500 hover:text-[#0b1e36] hover:bg-white disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSectionName(sec);
                        setEditingSectionDraft(sec);
                        setSectionError('');
                      }}
                      aria-label={`"${sec}" सेक्शनचे नाव बदला`}
                      title="नाव बदला"
                      className="p-1 rounded-full text-blue-600 hover:bg-blue-50 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRequestDeleteSection(sec)}
                      disabled={isSavingSections}
                      aria-label={`"${sec}" सेक्शन काढा`}
                      title="सेक्शन काढा"
                      className="p-1 rounded-full text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ===================================================================
          २. नवीन शासन निर्णय / परिपत्रक अपलोड करा (With Easy Section Selection)
         =================================================================== */}
      <section className="bg-white p-5 sm:p-7 rounded-2xl border border-slate-200 shadow-xs">
        <h3 className="text-base sm:text-lg font-extrabold text-[#0b1e36] mb-4 flex items-center gap-2 pb-3 border-b border-slate-100">
          <Upload className="w-5 h-5 text-emerald-600" />
          <span>२. नवीन शासन निर्णय / परिपत्रक अपलोड करा</span>
        </h3>

        {goCreatedSuccess && (
          <div className="mb-4 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm rounded-xl flex items-center gap-2 shadow-2xs font-semibold">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>शासन निर्णय / परिपत्रक यशस्वीरित्या प्रसिद्ध झाले आहे.</span>
          </div>
        )}
        {goError && (
          <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs sm:text-sm rounded-xl flex items-center gap-2 font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{goError}</span>
          </div>
        )}

        <form onSubmit={handleCreateGovOrder} className="space-y-4 text-xs sm:text-sm">
          {/* Quick Section Picker + Dropdown */}
          <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label htmlFor="gr-upload-section-select" className="font-extrabold text-[#0b1e36]">
                सेक्शन निवडा (या जीआरचे वर्गीकरण)
              </label>
              <button
                type="button"
                onClick={() => setShowQuickInlineSection((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0b1e36] bg-white hover:bg-amber-50 border border-slate-300 px-3 py-1 rounded-full cursor-pointer self-start sm:self-auto"
              >
                <Plus className="w-3.5 h-3.5 text-[#df6b16]" />
                <span>{showQuickInlineSection ? 'बंद करा' : 'लगेच नवीन सेक्शन तयार करा'}</span>
              </button>
            </div>

            {/* Capsule Quick Picker */}
            {effectiveSections.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {effectiveSections.map((sec) => {
                  const selected = goSection === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setGoSection(selected ? '' : sec)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold border-2 transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#0b1e36] text-amber-300 border-[#0b1e36] shadow-xs'
                          : 'bg-white text-[#0b1e36] border-slate-300 hover:border-emerald-600'
                      }`}
                    >
                      {selected ? '✓ ' : ''}
                      {sec}
                    </button>
                  );
                })}
              </div>
            )}

            <select
              id="gr-upload-section-select"
              value={goSection}
              onChange={(e) => setGoSection(e.target.value)}
              className="w-full p-2.5 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600 font-semibold text-slate-800"
            >
              <option value="">— सेक्शन निवडा (पर्यायी / सामान्य जीआर) —</option>
              {effectiveSections.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>

            {showQuickInlineSection && (
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <input
                  type="text"
                  value={quickInlineSectionName}
                  onChange={(e) => setQuickInlineSectionName(e.target.value)}
                  placeholder="नवीन सेक्शनचे नाव टाका..."
                  className="flex-1 px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-[#0b1e36]"
                />
                <button
                  type="button"
                  onClick={handleQuickAddInlineSection}
                  disabled={isSavingSections}
                  className="bg-[#df6b16] hover:bg-[#c2590d] text-white font-bold px-4 py-2 rounded-xl text-xs cursor-pointer shrink-0"
                >
                  तयार करून निवडा
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label htmlFor="gr-title-input" className="font-bold text-slate-700 block mb-1">
                जीआरचे शीर्षक (Title) <span className="text-rose-600">*</span>
              </label>
              <input
                id="gr-title-input"
                type="text"
                value={goTitle}
                onChange={(e) => setGoTitle(e.target.value)}
                placeholder="उदा. केंद्रप्रमुख पदोन्नती व सेवाज्येष्ठता शासन निर्णय..."
                className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="gr-type-select" className="font-bold text-slate-700 block mb-1">
                प्रकार (Type)
              </label>
              <select
                id="gr-type-select"
                value={goType}
                onChange={(e) => setGoType(e.target.value as GovOrder['type'])}
                className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600 bg-white"
              >
                <option value="शासन निर्णय">शासन निर्णय (GR)</option>
                <option value="न्यायालयीन आदेश">न्यायालयीन आदेश (Court Order)</option>
                <option value="परिपत्रक">परिपत्रक (Circular)</option>
              </select>
            </div>

            <div>
              <label htmlFor="gr-date-input" className="font-bold text-slate-700 block mb-1">
                प्रसिद्धी दिनांक (Publish Date)
              </label>
              <input
                id="gr-date-input"
                type="date"
                value={goDate}
                onChange={(e) => setGoDate(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="gr-summary-input" className="font-bold text-slate-700 block mb-1">
                थोडक्यात माहिती (पर्यायी)
              </label>
              <textarea
                id="gr-summary-input"
                rows={2}
                value={goSummary}
                onChange={(e) => setGoSummary(e.target.value)}
                placeholder="जीआरबद्दल १-२ ओळीत संक्षिप्त माहिती..."
                className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="gr-file-upload" className="font-bold text-slate-700 block mb-1">
                फाईल अपलोड करा (PDF / Image)
              </label>
              <input
                id="gr-file-upload"
                type="file"
                accept=".pdf,image/*"
                onChange={handleGoFileUpload}
                className="w-full p-2 border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600 bg-slate-50"
              />
              {goFileUrl && (
                <div className="text-emerald-700 font-bold text-xs mt-1.5 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>फाईल अपलोड तयार आहे</span>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="gr-drive-url" className="font-bold text-slate-700 block mb-1">
                Google Drive लिंक (PDF)
              </label>
              <input
                id="gr-drive-url"
                type="url"
                value={goDriveUrl}
                onChange={(e) => setGoDriveUrl(e.target.value)}
                className="w-full p-2.5 border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600"
                placeholder="https://drive.google.com/..."
              />
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={isUploadingGoFile || isSavingGo}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold py-2.5 px-7 rounded-xl text-sm disabled:opacity-50 cursor-pointer shadow-sm transition-colors"
            >
              {isUploadingGoFile ? 'फाईल अपलोड सुरू आहे...' : isSavingGo ? 'प्रसिद्ध होत आहे...' : 'जीआर प्रसिद्ध करा'}
            </button>
          </div>
        </form>
      </section>

      {/* ===================================================================
          ३. प्रकाशित जीआर यादी — सेक्शन कॅप्सूल फिल्टर व १-क्लिक सेक्शन वर्गीकरण
         =================================================================== */}
      <section className="bg-white p-5 sm:p-7 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0b1e36]">
              ३. प्रकाशित शासन निर्णय व सेक्शन वर्गीकरण
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              कोणत्याही सेक्शन कॅप्सूलवर क्लिक करून त्यातील जीआर पहा किंवा प्रत्येक जीआरसमोरून त्याचा सेक्शन बदला.
            </p>
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={listSearch}
              onChange={(e) => setListSearch(e.target.value)}
              placeholder="जीआर शोधा..."
              aria-label="प्रकाशित जीआर शोधा"
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-[#0b1e36]"
            />
          </div>
        </div>

        {/* Section Filter Capsules */}
        <div className="flex flex-wrap items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200">
          <button
            type="button"
            onClick={() => setSelectedFilterSection(ALL_GR_SECTION_KEY)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer ${
              selectedFilterSection === ALL_GR_SECTION_KEY
                ? 'bg-[#0b1e36] text-amber-300 border-[#0b1e36] shadow-xs'
                : 'bg-white text-[#0b1e36] border-slate-300 hover:border-[#0b1e36]'
            }`}
          >
            <span>सर्व जीआर</span>
            <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono bg-black/10">
              {counts.total}
            </span>
          </button>

          {effectiveSections.map((sec) => {
            const isActive = selectedFilterSection === sec;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => setSelectedFilterSection(sec)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#0b1e36] text-amber-300 border-[#0b1e36] shadow-xs'
                    : 'bg-white text-[#0b1e36] border-slate-300 hover:border-emerald-600'
                }`}
              >
                <span>{sec}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-mono ${
                    isActive ? 'bg-amber-400 text-[#0b1e36]' : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  {counts.bySection[sec] || 0}
                </span>
              </button>
            );
          })}

          {counts.uncategorized > 0 && (
            <button
              type="button"
              onClick={() => setSelectedFilterSection(UNCATEGORIZED_GR_SECTION_KEY)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer ${
                selectedFilterSection === UNCATEGORIZED_GR_SECTION_KEY
                  ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                  : 'bg-amber-50 text-amber-900 border-amber-300 hover:border-amber-500'
              }`}
            >
              <span>सेक्शन नसलेले</span>
              <span className="px-1.5 py-0.5 rounded-full text-[11px] font-mono bg-black/10">
                {counts.uncategorized}
              </span>
            </button>
          )}
        </div>

        {/* GR List */}
        {filteredOrders.length === 0 ? (
          <div className="p-6 text-center text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            या सेक्शनमध्ये सध्या कोणताही शासन निर्णय उपलब्ध नाही.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((go) => {
              const targetUrl = go.driveUrl || go.fileUrl;
              const safeUrl = isSafeGovOrderUrl(targetUrl) ? targetUrl : undefined;
              const isSavingThis = savingOrderId === go.id;
              const isSavedThis = savedOrderId === go.id;

              return (
                <div
                  key={go.id}
                  className="p-4 bg-slate-50 hover:bg-white border border-slate-200 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 border border-emerald-200">
                        {go.type}
                      </span>
                      {go.section ? (
                        <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#0b1e36] text-amber-300">
                          {go.section}
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                          सेक्शन निवडलेला नाही
                        </span>
                      )}
                      <span className="text-xs font-mono text-slate-500">{toEnglishDigits(go.date)}</span>
                    </div>

                    <div className="font-bold text-sm sm:text-base text-[#0b1e36] leading-snug">
                      {toEnglishDigits(go.title)}
                    </div>

                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>फाईल / लिंक पहा</span>
                      </a>
                    )}
                  </div>

                  {/* Inline Section Selector + Delete */}
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <select
                        value={go.section || ''}
                        onChange={(e) => handleAssignOrderSection(go, e.target.value)}
                        disabled={isSavingThis}
                        aria-label={`"${go.title}" साठी सेक्शन निवडा`}
                        className="text-xs font-bold px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0b1e36] max-w-[200px]"
                      >
                        <option value="">सेक्शन नाही</option>
                        {effectiveSections.map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}
                          </option>
                        ))}
                      </select>
                      {isSavedThis && (
                        <span className="text-xs font-bold text-emerald-700 whitespace-nowrap">✓ सेव्ह</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteGovOrder(go)}
                      aria-label={`"${go.title}" काढा`}
                      title="काढून टाका"
                      className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
