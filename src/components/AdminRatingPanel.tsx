import React, { useEffect, useMemo, useState } from 'react';
import {
  Star,
  RefreshCw,
  Trash2,
  MessageSquareText,
  Smartphone,
  Monitor,
  Search,
  SlidersHorizontal,
  Power,
  Save,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  FeedbackAggregateSummary,
  PollPopupConfig,
  WebsiteFeedbackRecord,
  computeFeedbackSummary,
  createDefaultPollPopupConfig,
} from '../utils/feedbackAnalytics';
import { formatDateWithEnglishDigits, formatTimeOnly, toEnglishDigits } from '../utils/formatters';

interface AdminRatingPanelProps {
  items: WebsiteFeedbackRecord[];
  summary: FeedbackAggregateSummary;
  pollConfig?: PollPopupConfig;
  isSuperAdmin?: boolean;
  isLoading: boolean;
  onRefresh: () => void;
  onDelete: (id: string) => Promise<void> | void;
  onSavePollConfig?: (next: PollPopupConfig, launchAsNewPoll: boolean) => Promise<PollPopupConfig | void>;
}

const StarDisplay: React.FC<{ value: number; size?: 'sm' | 'md' }> = ({
  value,
  size = 'sm',
}) => {
  const filled = Math.round(value);
  const iconCls = size === 'md' ? 'w-5 h-5' : 'w-3.5 h-3.5';
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value.toFixed(1)} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${iconCls} ${
            n <= filled ? 'fill-[#FBB03B] text-[#d98a0b]' : 'fill-transparent text-slate-300'
          }`}
        />
      ))}
    </span>
  );
};

export const AdminRatingPanel: React.FC<AdminRatingPanelProps> = ({
  items,
  pollConfig,
  isSuperAdmin = false,
  isLoading,
  onRefresh,
  onDelete,
  onSavePollConfig,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'suggestions'>('all');
  const [pollScope, setPollScope] = useState<'current' | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Editable Poll Config state (Super Admin only)
  const [draftConfig, setDraftConfig] = useState<PollPopupConfig>(() =>
    pollConfig ? pollConfig : createDefaultPollPopupConfig()
  );
  const [isEditorOpen, setIsEditorOpen] = useState(true);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configMessage, setConfigMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (pollConfig) {
      setDraftConfig(pollConfig);
    }
  }, [pollConfig]);

  const activeConfig = pollConfig || draftConfig;

  const scopedItems = useMemo(() => {
    if (pollScope === 'current') {
      return items.filter(
        (item) => (item.pollVersion || 1) === activeConfig.pollVersion
      );
    }
    return items;
  }, [items, pollScope, activeConfig.pollVersion]);

  const scopedSummary = useMemo(
    () => computeFeedbackSummary(scopedItems, activeConfig.criteria),
    [scopedItems, activeConfig.criteria]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedItems.filter((item) => {
      if (filterMode === 'suggestions' && !item.suggestion?.trim()) {
        return false;
      }
      if (q) {
        const hay = `${item.suggestion || ''} ${item.pollTitle || ''} ${item.pagePath || ''} ${item.deviceType || ''}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [scopedItems, filterMode, searchQuery]);

  const handleDeleteClick = async (id: string) => {
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveConfig = async (launchAsNewPoll: boolean, overrideConfig?: PollPopupConfig) => {
    if (!onSavePollConfig) return;
    const targetConfig = overrideConfig || draftConfig;
    if (!targetConfig.criteria.some((c) => c.enabled)) {
      setConfigMessage({
        type: 'error',
        text: 'कृपया किमान एक प्रश्न तरी चालू (Enabled) ठेवा.',
      });
      return;
    }

    setIsSavingConfig(true);
    setConfigMessage(null);
    try {
      const saved = await onSavePollConfig(
        launchAsNewPoll ? { ...targetConfig, enabled: true } : targetConfig,
        launchAsNewPoll
      );
      if (saved) {
        setDraftConfig(saved);
      }
      setConfigMessage({
        type: 'success',
        text: launchAsNewPoll
          ? `नवीन पोल (आवृत्ती ${toEnglishDigits((saved?.pollVersion || targetConfig.pollVersion + 1))}) लाँच झाला! आता सर्व वापरकर्त्यांना हा नवीन पोल दिसेल.`
          : targetConfig.enabled
          ? 'पोल पॉप-अप सेटिंग्ज सेव्ह केल्या (स्थिती: चालू).'
          : 'पोल पॉप-अप यशस्वीरित्या बंद (OFF) केला आहे.',
      });
    } catch (err: any) {
      setConfigMessage({
        type: 'error',
        text: err?.message || 'पोल सेटिंग्ज सेव्ह करताना अडचण आली.',
      });
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleQuickToggleEnabled = async () => {
    const next = { ...draftConfig, enabled: !draftConfig.enabled };
    setDraftConfig(next);
    await handleSaveConfig(false, next);
  };

  const handleResetToDefaultQuestions = () => {
    const def = createDefaultPollPopupConfig();
    setDraftConfig((prev) => ({
      ...def,
      enabled: prev.enabled,
      pollVersion: prev.pollVersion,
    }));
    setConfigMessage(null);
  };

  const enabledCriteria = activeConfig.criteria.filter((c) => c.enabled);
  const displayedCriteria = enabledCriteria.length > 0 ? enabledCriteria : activeConfig.criteria;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg sm:text-xl font-bold text-[#0F254B] flex items-center gap-2">
            <Star className="w-5 h-5 fill-[#FBB03B] text-[#d98a0b] shrink-0" />
            <span>वेबसाइट POLLS व अभिप्राय व्यवस्थापन</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            पॉप-अप पोल चालू/बंद करा, कोणत्याही नवीन विषयाचे प्रश्न बदला आणि संकलित मते पहा.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={handleQuickToggleEnabled}
              disabled={isSavingConfig}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold border transition-colors cursor-pointer disabled:opacity-60 ${
                draftConfig.enabled
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-300'
              }`}
            >
              <Power className="w-4 h-4 shrink-0" />
              <span>{draftConfig.enabled ? 'पॉप-अप: चालू (ON)' : 'पॉप-अप: बंद (OFF)'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-1.5 bg-[#0F254B] hover:bg-[#193568] text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-lg transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 text-[#FBB03B] ${isLoading ? 'animate-spin' : ''}`} />
            <span>रिफ्रेश करा</span>
          </button>
        </div>
      </div>

      {/* Super Admin Poll Control & Question Editor */}
      {isSuperAdmin && onSavePollConfig && (
        <div className="bg-white rounded-xl border border-[#e7ded1] shadow-2xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 bg-[#0b1e36] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#efb24b]" />
              <h4 className="text-sm sm:text-base font-bold">
                पोल पॉप-अप नियंत्रण व प्रश्न संपादन (Super Admin)
              </h4>
              <span className="px-2 py-0.5 rounded-md bg-white/10 text-[#efb24b] font-mono text-[11px] font-bold">
                पोल आवृत्ती #{toEnglishDigits(draftConfig.pollVersion)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsEditorOpen((prev) => !prev)}
              className="text-xs font-bold text-[#efb24b] hover:underline cursor-pointer"
            >
              {isEditorOpen ? 'सेटिंग्ज लपवा' : 'सेटिंग्ज उघडा'}
            </button>
          </div>

          {isEditorOpen && (
            <div className="p-4 sm:p-5 space-y-4 bg-[#fbf8f2]/50">
              {configMessage && (
                <div
                  className={`p-3 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 border ${
                    configMessage.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {configMessage.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{configMessage.text}</span>
                </div>
              )}

              {/* Title, Subtitle & Suggestion Prompt */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#0F254B] mb-1">
                    पॉप-अप / पोल मुख्य शीर्षक
                  </label>
                  <input
                    type="text"
                    maxLength={140}
                    value={draftConfig.title}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="उदा. नवीन विषयावर महासंघ पोल"
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0F254B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0F254B] mb-1">
                    उपशीर्षक / सूचना ओळ
                  </label>
                  <input
                    type="text"
                    maxLength={260}
                    value={draftConfig.subtitle}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, subtitle: e.target.value }))
                    }
                    placeholder="उदा. कृपया आपले अमूल्य मत नोंदवा..."
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0F254B]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0F254B] mb-1">
                  लेखी अभिप्राय बॉक्समधील प्रश्न / सूचना (Placeholder)
                </label>
                <input
                  type="text"
                  maxLength={220}
                  value={draftConfig.suggestionPlaceholder}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({
                      ...prev,
                      suggestionPlaceholder: e.target.value,
                    }))
                  }
                  placeholder="तुमच्या काही महत्त्वाच्या सूचना असल्यास येथे लिहा..."
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#0F254B]"
                />
              </div>

              {/* 5 Configurable Question Slots */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-[#0F254B]">
                    पोलचे प्रश्न (किमान 1 व कमाल 5 प्रश्न चालू ठेवू शकता):
                  </label>
                  <button
                    type="button"
                    onClick={handleResetToDefaultQuestions}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#193568] hover:text-[#df6b16] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>मूळ वेबसाइट रेटिंग प्रश्न भरा</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {draftConfig.criteria.map((c, idx) => (
                    <div
                      key={c.key}
                      className={`p-2.5 sm:p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center gap-2.5 transition-colors ${
                        c.enabled
                          ? 'bg-white border-slate-200'
                          : 'bg-slate-100/70 border-slate-200/70 opacity-75'
                      }`}
                    >
                      <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={c.enabled}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setDraftConfig((prev) => ({
                              ...prev,
                              criteria: prev.criteria.map((item) =>
                                item.key === c.key ? { ...item, enabled: checked } : item
                              ),
                            }));
                          }}
                          className="w-4 h-4 accent-[#0F254B] cursor-pointer"
                        />
                        <span className="text-xs font-extrabold text-[#0F254B] font-mono">
                          प्रश्न {toEnglishDigits(idx + 1)}
                        </span>
                      </label>

                      <input
                        type="text"
                        maxLength={180}
                        disabled={!c.enabled}
                        value={c.labelMr}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftConfig((prev) => ({
                            ...prev,
                            criteria: prev.criteria.map((item) =>
                              item.key === c.key ? { ...item, labelMr: val } : item
                            ),
                          }));
                        }}
                        placeholder={`प्रश्न ${toEnglishDigits(idx + 1)} मजकूर...`}
                        className="flex-1 min-w-0 px-3 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F254B] disabled:bg-slate-100"
                      />

                      <input
                        type="text"
                        maxLength={28}
                        disabled={!c.enabled}
                        value={c.shortLabelMr}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftConfig((prev) => ({
                            ...prev,
                            criteria: prev.criteria.map((item) =>
                              item.key === c.key ? { ...item, shortLabelMr: val } : item
                            ),
                          }));
                        }}
                        placeholder="तक्ता शॉर्ट नाव"
                        title="तक्त्यातील स्तंभाचे लहान नाव"
                        className="w-full sm:w-36 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#0F254B] disabled:bg-slate-100"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Save / Launch Actions */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200">
                <p className="text-[11px] text-slate-600">
                  टीप: प्रश्न बदलल्यावर <strong>“नवीन पोल म्हणून लाँच करा”</strong> दाबल्यास ज्यांनी आधीचे रेटिंग दिले होते त्यांनाही हा नवीन पोल दिसेल.
                </p>

                <div className="flex flex-wrap items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => void handleSaveConfig(false)}
                    disabled={isSavingConfig}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F254B] hover:bg-[#193568] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5 text-[#efb24b]" />
                    <span>{isSavingConfig ? 'सेव्ह होत आहे...' : 'सेटिंग्ज सेव्ह करा'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSaveConfig(true)}
                    disabled={isSavingConfig}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#df6b16] hover:bg-[#c85c0e] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>नवीन पोल म्हणून लाँच करा</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">एकूण सरासरी रेटिंग</p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-3xl font-black font-mono tabular-nums text-[#0F254B]">
                {scopedSummary.totalResponses > 0 ? scopedSummary.overallAverage.toFixed(2) : '0.00'}
              </span>
              <span className="text-sm font-semibold text-slate-400 font-mono">/ 5.0</span>
            </div>
            <div className="mt-1.5">
              <StarDisplay value={scopedSummary.overallAverage} size="md" />
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center">
            <Star className="w-6 h-6 fill-[#FBB03B] text-[#d98a0b]" />
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">एकूण प्राप्त मते</p>
            <p className="mt-1 text-3xl font-black font-mono tabular-nums text-[#0F254B]">
              {toEnglishDigits(scopedSummary.totalResponses)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {pollScope === 'current'
                ? `सध्याचा पोल (#${toEnglishDigits(activeConfig.pollVersion)})`
                : 'सर्व पोल आवृत्त्यांचे संकलित मत'}
            </p>
          </div>
          <div className="text-right space-y-0.5 text-xs font-mono tabular-nums text-slate-600">
            {[5, 4, 3, 2, 1].map((s) => (
              <div key={s} className="flex items-center justify-end gap-1.5">
                <span>{s}★</span>
                <span className="w-6 text-right font-bold text-[#0F254B]">
                  {scopedSummary.starDistribution[s as 1 | 2 | 3 | 4 | 5]}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">लेखी सूचना / उत्तरे</p>
            <p className="mt-1 text-3xl font-black font-mono tabular-nums text-[#0F254B]">
              {toEnglishDigits(scopedSummary.withSuggestionsCount)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              एकूण प्रतिसादांपैकी{' '}
              <span className="font-mono font-bold text-[#0F254B]">
                {scopedSummary.totalResponses > 0
                  ? Math.round((scopedSummary.withSuggestionsCount / scopedSummary.totalResponses) * 100)
                  : 0}
                %
              </span>{' '}
              मध्ये लेखी मजकूर
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-[#0F254B]">
            <MessageSquareText className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Criteria Breakdown */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
        <h4 className="text-sm sm:text-base font-bold text-[#0F254B] mb-3.5">
          प्रश्नानुसार संकलित निकाल (Poll Criteria Breakdown)
        </h4>
        <div className="space-y-3">
          {scopedSummary.criteria
            .filter((c) => c.enabled || c.ratedCount > 0)
            .map((c, idx) => {
              const pct = Math.min(100, Math.max(0, (c.average / 5) * 100));
              return (
                <div key={c.key} className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-bold text-[#0F254B]">
                      {toEnglishDigits(idx + 1)}. {toEnglishDigits(c.labelMr)}
                      {!c.enabled && (
                        <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                          निष्क्रिय
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-2.5 font-mono tabular-nums">
                      <StarDisplay value={c.average} />
                      <span className="font-extrabold text-[#0F254B] w-10 text-right">
                        {c.ratedCount > 0 ? c.average.toFixed(2) : '0.00'}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({toEnglishDigits(c.ratedCount)} मते)
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#0F254B] to-[#FBB03B] transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
        </div>
      </div>

      {/* Individual Feedback / Poll Responses Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setPollScope('all')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  pollScope === 'all'
                    ? 'bg-[#0F254B] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0F254B]'
                }`}
              >
                सर्व मते ({toEnglishDigits(items.length)})
              </button>
              <button
                type="button"
                onClick={() => setPollScope('current')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  pollScope === 'current'
                    ? 'bg-[#0F254B] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0F254B]'
                }`}
              >
                सध्याचा पोल #{toEnglishDigits(activeConfig.pollVersion)}
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filterMode === 'all'
                    ? 'bg-white text-[#0F254B] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F254B]'
                }`}
              >
                सर्व ({toEnglishDigits(scopedItems.length)})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('suggestions')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filterMode === 'suggestions'
                    ? 'bg-white text-[#0F254B] shadow-xs'
                    : 'text-slate-600 hover:text-[#0F254B]'
                }`}
              >
                केवळ लेखी ({toEnglishDigits(scopedSummary.withSuggestionsCount)})
              </button>
            </div>
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="सूचना किंवा पोल विषय शोधा..."
              className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-lg border border-slate-300 focus:border-[#0F254B] focus:outline-none"
            />
          </div>
        </div>

        {isLoading && items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">अभिप्राय लोड होत आहेत...</div>
        ) : filteredItems.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <p className="text-sm font-bold text-[#0F254B]">अद्याप कोणतेही मत नोंदवलेले नाही.</p>
            <p className="text-xs text-slate-500">
              वेबसाइटवरील वापरकर्त्यांनी पोलमध्ये मत नोंदवताच ते येथे संकलित स्वरूपात दिसतील.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-2.5 px-3 whitespace-nowrap">दिनांक / वेळ</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">सरासरी</th>
                  {displayedCriteria.map((c) => (
                    <th key={c.key} className="py-2.5 px-2 text-center whitespace-nowrap">
                      {toEnglishDigits(c.shortLabelMr)}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 min-w-[220px]">सूचना / उत्तर</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">कृती</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const valByKey: Record<string, number> = {
                    design: item.designRating,
                    navigation: item.navigationRating,
                    speed: item.speedRating,
                    mobile: item.mobileRating,
                    overall: item.overallRating,
                  };
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition-colors align-top">
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 font-mono tabular-nums text-xs">
                        <div className="font-semibold text-[#0F254B]">
                          {formatDateWithEnglishDigits(item.createdAt)}
                        </div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <span>{formatTimeOnly(item.createdAt)}</span>
                          <span>·</span>
                          {item.deviceType === 'mobile' ? (
                            <Smartphone className="w-3 h-3 inline text-slate-400" />
                          ) : (
                            <Monitor className="w-3 h-3 inline text-slate-400" />
                          )}
                          <span>· v{toEnglishDigits(item.pollVersion || 1)}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono font-extrabold tabular-nums text-[#0F254B]">
                          {item.averageRating.toFixed(1)} / 5
                        </div>
                        <StarDisplay value={item.averageRating} />
                      </td>
                      {displayedCriteria.map((c) => {
                        const v = valByKey[c.key] || 0;
                        return (
                          <td
                            key={c.key}
                            className="py-3 px-2 text-center font-mono tabular-nums font-bold text-[#0F254B]"
                          >
                            {v > 0 ? `${v}★` : '—'}
                          </td>
                        );
                      })}
                      <td className="py-3 px-3 text-slate-700 leading-relaxed">
                        {item.pollTitle && (
                          <span className="inline-block mb-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-900">
                            {toEnglishDigits(item.pollTitle)}
                          </span>
                        )}
                        {item.suggestion ? (
                          <p className="whitespace-pre-wrap break-words">{item.suggestion}</p>
                        ) : (
                          <span className="text-slate-400 italic text-xs block">लेखी सूचना नाही</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleDeleteClick(item.id)}
                          disabled={deletingId === item.id}
                          aria-label="अभिप्राय हटवा"
                          title="अभिप्राय हटवा"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-red-700 hover:bg-red-50 border border-transparent hover:border-red-200 transition-colors disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>हटवा</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminRatingPanel;
