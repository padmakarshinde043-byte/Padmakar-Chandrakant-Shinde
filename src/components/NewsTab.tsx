import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Calendar, Tag, ArrowRight, X, Search, FileText, RefreshCw, ChevronRight, ShieldCheck, Megaphone, Image as ImageIcon, ExternalLink, Layers } from 'lucide-react';
import { NewsItem, GovOrder, INITIAL_GOV_ORDERS, INITIAL_GR_SECTIONS, INITIAL_NEWS } from '../data/mahasanghData';
import { toEnglishDigits } from '../utils/formatters';
import { sortNewsDescending, parseNewsDateMs } from '../firebase';
import { optimizeCloudinaryImageUrl } from '../utils/imageOptimize';
import {
  ALL_GR_SECTION_KEY,
  UNCATEGORIZED_GR_SECTION_KEY,
  computeGrSectionCounts,
  filterGovOrdersBySectionAndSearch,
  isSafeGovOrderUrl,
  mergeEffectiveGrSections,
} from '../utils/grSections';

interface NewsTabProps {
  mode?: 'news' | 'circulars';
  newsList: NewsItem[];
  govOrders: GovOrder[];
  govOrderSections?: string[];
  selectedNews: NewsItem | null;
  setSelectedNews: (news: NewsItem | null) => void;
  onRefreshNews?: () => Promise<void>;
  isRefreshing?: boolean;
}

export const NewsTab: React.FC<NewsTabProps> = ({
  mode = 'news',
  newsList,
  govOrders,
  govOrderSections = INITIAL_GR_SECTIONS,
  selectedNews,
  setSelectedNews,
  onRefreshNews,
  isRefreshing,
}) => {
  const isCircularsMode = mode === 'circulars';
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGrSection, setSelectedGrSection] = useState<string>(ALL_GR_SECTION_KEY);
  const modalBodyRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!selectedNews) return;
    if (modalBodyRef.current) {
      modalBodyRef.current.scrollTop = 0;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedNews(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedNews, setSelectedNews]);

  // पहिला विभाग (Section 1 Filters: सर्व, अधिकृत घोषणा, अधिकृत वृत्त, संघटना वृत्त, अभिनंदन, टॅगलाईन फोटो)
  const section1Categories = ['सर्व', 'अधिकृत घोषणा', 'अधिकृत वृत्त', 'संघटना घडामोडी', 'संघटना वृत्त', 'अभिनंदन', 'टॅगलाईन फोटो'];
  const [sec1Category, setSec1Category] = useState('सर्व');

  // Ensure newsList is never empty and is always sorted newest selected publishDate first
  const safeNewsList = useMemo(() => {
    const raw = newsList && newsList.length > 0 ? newsList : INITIAL_NEWS;
    return sortNewsDescending(raw);
  }, [newsList]);

  // पहिला विभाग: बातम्या, अधिकृत घोषणा व संघटना घडामोडी
  const section1Items = safeNewsList.filter((item) => {
    if (!item) return false;
    if (item.category === 'शासन निर्णय') return false; // belongs to Section 2

    const matchesCat = sec1Category === 'सर्व' || item.category === sec1Category;
    const term = (searchTerm || '').trim().toLowerCase();
    if (!term) return matchesCat;

    const title = (item.title || '').toLowerCase();
    const summary = (item.summary || '').toLowerCase();
    const content = (item.content || '').toLowerCase();
    return matchesCat && (title.includes(term) || summary.includes(term) || content.includes(term));
  });

  // दुसरा विभाग: अधिकृत शासन निर्णय व परिपत्रके (govOrders + newsList चे शासन निर्णय + defaults)
  const combinedGovOrders = useMemo(() => {
    const list: GovOrder[] = [...(govOrders && govOrders.length > 0 ? govOrders : INITIAL_GOV_ORDERS)];
    const existingTitles = new Set(list.map((g) => g.title.trim().toLowerCase()));

    // Incorporate any news items with category 'शासन निर्णय'
    safeNewsList.forEach((news) => {
      if (news && news.category === 'शासन निर्णय') {
        const cleanTitle = (news.title || '').trim().toLowerCase();
        if (!existingTitles.has(cleanTitle)) {
          list.push({
            id: news.id,
            title: news.title,
            date: news.publishDate || news.date || '2026-11-01',
            type: 'शासन निर्णय',
            summary: news.summary || news.content,
            fileUrl: news.imageUrl,
            createdAt: news.createdAt || new Date().toISOString(),
          });
          existingTitles.add(cleanTitle);
        }
      }
    });

    return list;
  }, [govOrders, safeNewsList]);

  const effectiveGrSections = useMemo(
    () => mergeEffectiveGrSections(govOrderSections, combinedGovOrders),
    [govOrderSections, combinedGovOrders]
  );

  const grSectionCounts = useMemo(
    () => computeGrSectionCounts(effectiveGrSections, combinedGovOrders),
    [effectiveGrSections, combinedGovOrders]
  );

  useEffect(() => {
    if (
      selectedGrSection !== ALL_GR_SECTION_KEY &&
      selectedGrSection !== UNCATEGORIZED_GR_SECTION_KEY &&
      !effectiveGrSections.includes(selectedGrSection)
    ) {
      setSelectedGrSection(ALL_GR_SECTION_KEY);
    }
  }, [effectiveGrSections, selectedGrSection]);

  const section2Items = useMemo(() => {
    return filterGovOrdersBySectionAndSearch(combinedGovOrders, selectedGrSection, searchTerm).sort((a, b) => {
      const diff =
        (parseNewsDateMs(b.date) || new Date(b.createdAt || 0).getTime()) -
        (parseNewsDateMs(a.date) || new Date(a.createdAt || 0).getTime());
      if (diff !== 0) return diff;
      return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    });
  }, [combinedGovOrders, selectedGrSection, searchTerm]);

  return (
    <div className="bg-[#f3f6fb] pt-3 pb-8 sm:pt-4 sm:pb-10 text-slate-800">
      {/* Page Header */}
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 mb-4">
        <div className="border-b border-slate-200 pb-3 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <span className="text-xs sm:text-sm uppercase tracking-widest font-bold text-amber-700">
              {isCircularsMode ? 'शासन निर्णय व परिपत्रके संदर्भ दालन' : 'संघटना प्रसिद्धी दालन'}
            </span>
            <h1 className="font-serifDevanagari text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#0b1e36] mt-1">
              {isCircularsMode ? 'शासन निर्णय व परिपत्रके' : 'बातम्या'}
            </h1>
            <p className="text-base text-slate-700 mt-2 max-w-2xl leading-relaxed">
              {isCircularsMode
                ? 'सदस्यांच्या माहिती व संदर्भासाठी महाराष्ट्र शासन व शालेय शिक्षण विभागाचे सार्वजनिक शासन निर्णय (GR) व परिपत्रके.'
                : 'राज्यातील केंद्रप्रमुख व विस्तार अधिकाऱ्यांच्या कामकाजाशी संबंधित बातम्या, घोषणा आणि संघटना घडामोडी.'}
            </p>
          </div>

          {/* Search Box & Refresh Button */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={isCircularsMode ? 'शासन निर्णय किंवा परिपत्रक शोधा...' : 'बातमी किंवा शब्द शोधा...'}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full text-sm pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-amber-500 shadow-2xs"
              />
            </div>
            {onRefreshNews && (
              <button
                onClick={onRefreshNews}
                disabled={isRefreshing}
                className="p-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-medium transition-colors disabled:opacity-50 shadow-2xs cursor-pointer"
                title="ताजी माहिती लोड करा"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-amber-600' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 space-y-8">
        {/* =========================================================================
            १. महासंघ बातम्या, अधिकृत घोषणा व संघटना घडामोडी (केवळ बातम्या सब-मेनूमध्ये)
        ========================================================================= */}
        {!isCircularsMode && (
        <section className="mhs-glossy-white p-5 sm:p-7 rounded-[26px]">
          {/* Section 1 Header: Clear, Bold & Distinct */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-200/80">
            <div>
              <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-amber-300/60 via-amber-500/85 to-amber-300/60 mb-2" />
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold mb-1">
                <Megaphone className="w-3.5 h-3.5 text-amber-600" />
                <span>विभाग १</span>
              </div>
              <h2 className="font-serifDevanagari text-xl sm:text-2xl font-black text-[#0b1e36] tracking-tight">
                १. महासंघ बातम्या व संघटना घडामोडी
              </h2>
              <p className="text-base text-slate-600 mt-1">
                महासंघाच्या अधिकृत घोषणा, बैठका व राज्यस्तरीय संघटनात्मक घडामोडी.
              </p>
            </div>

            {/* Section 1 Filter Tabs: सर्व, अधिकृत घोषणा, संघटना घडामोडी */}
            <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-slate-100/80 border border-slate-200 rounded-2xl shadow-inner shrink-0">
              {section1Categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSec1Category(cat)}
                  className={`text-xs sm:text-sm font-bold px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                    sec1Category === cat
                      ? 'bg-[#0b1e36] text-amber-300 shadow-xs'
                      : 'text-slate-600 hover:text-[#0b1e36] hover:bg-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Section 1 Cards Grid */}
          <div className="mt-5">
            {section1Items.length === 0 ? (
              <div className="p-6 text-center text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-sm sm:text-base">
                या वर्गात सध्या कोणतीही बातमी उपलब्ध नाही.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {section1Items.map((news, index) => {
                  const imgUrl = news.imageUrl || news.image;
                  const isPhotoOnly = !news.content || news.content.trim() === '';
                  const capsuleClass = ['mhs-glossy-sky', 'mhs-glossy-amber', 'mhs-glossy-emerald'][index % 3];
                  return (
                    <article
                      key={news.id ? `${news.id}-${index}` : `news-s1-${index}`}
                      onClick={() => setSelectedNews(news)}
                      className={`${capsuleClass} mhs-card-interactive rounded-[22px] cursor-pointer flex flex-col justify-between overflow-hidden group`}
                    >
                      <div>
                        {imgUrl && (
                          <div className="w-full h-44 bg-slate-900/5 relative overflow-hidden border-b border-slate-200/80">
                            <img
                              src={optimizeCloudinaryImageUrl(imgUrl, 640)}
                              alt={news.title}
                              className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-300"
                              loading="lazy"
                              decoding="async"
                            />
                            <div className="absolute top-2.5 right-2.5 bg-black/80 text-white text-xs font-bold px-2.5 py-0.5 rounded-md flex items-center gap-1 shadow-sm">
                              <ImageIcon className="w-3 h-3 text-amber-400" />
                              <span>छायाचित्र</span>
                            </div>
                          </div>
                        )}

                        <div className="p-4 sm:p-5">
                          <div className="flex items-center justify-between text-xs sm:text-sm text-slate-500 mb-2">
                            <span className="font-bold text-amber-800 bg-amber-100/70 border border-amber-200 px-2 py-0.5 rounded">
                              {news.category}
                            </span>
                            <span className="font-mono text-slate-600">{toEnglishDigits(news.date)}</span>
                          </div>

                          <h3 className="font-serifDevanagari text-lg sm:text-xl font-bold text-[#0b1e36] group-hover:text-amber-800 transition-colors line-clamp-2 leading-snug">
                            {toEnglishDigits(news.title)}
                          </h3>

                          {news.summary && (
                            <p className="text-base text-slate-700 mt-2 line-clamp-3 leading-relaxed">
                              {toEnglishDigits(news.summary)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-4 py-2.5 bg-slate-100/70 group-hover:bg-amber-50/50 border-t border-slate-200/60 flex items-center justify-between text-sm font-bold text-amber-800 group-hover:text-amber-900 transition-colors">
                        <span>{isPhotoOnly ? '📷 फोटो पहा' : 'सविस्तर वाचा'}</span>
                        <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>
        )}

        {/* =========================================================================
            २. अधिकृत शासन निर्णय व परिपत्रके व कॉपीराईट धोरण (केवळ शासन निर्णय सब-मेनूमध्ये)
        ========================================================================= */}
        {isCircularsMode && (
        <>
        {/* Compact Non-Government Disclaimer & Official Government / Court Source Links (Google Play Policy Compliance) */}
        <section
          aria-label="Disclaimer and Official Sources"
          className="mb-4 bg-amber-50/90 border border-amber-300 rounded-xl px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-2xs space-y-1.5"
        >
          <p className="text-[11px] sm:text-xs text-slate-800 leading-snug">
            <ShieldCheck className="w-3.5 h-3.5 text-amber-800 inline-block mr-1 -mt-0.5" />
            <strong className="text-[#0b1e36]">Disclaimer:</strong> This app/website does <strong>NOT</strong> represent any government or judicial entity (independent platform of Maharashtra State Federation of Centre Heads and Officers). All GRs, circulars, and court orders below are for informational reference from official portals.
          </p>

          <div className="pt-1.5 border-t border-amber-200/80 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs">
            <span className="font-bold text-[#0b1e36]">Official Sources:</span>
            <a
              href="https://gr.maharashtra.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              title="Maharashtra Govt GR Portal"
              className="inline-flex items-center gap-1 text-[#193568] hover:text-amber-800 underline font-semibold"
            >
              <ExternalLink className="w-3 h-3 text-amber-700 shrink-0" />
              <span>gr.maharashtra.gov.in</span>
            </a>
            <span className="text-amber-400" aria-hidden="true">·</span>
            <a
              href="https://maharashtra.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              title="Government of Maharashtra"
              className="inline-flex items-center gap-1 text-[#193568] hover:text-amber-800 underline font-semibold"
            >
              <ExternalLink className="w-3 h-3 text-amber-700 shrink-0" />
              <span>maharashtra.gov.in</span>
            </a>
            <span className="text-amber-400" aria-hidden="true">·</span>
            <a
              href="https://www.sci.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              title="Supreme Court of India"
              className="inline-flex items-center gap-1 text-[#193568] hover:text-amber-800 underline font-semibold"
            >
              <ExternalLink className="w-3 h-3 text-amber-700 shrink-0" />
              <span>sci.gov.in (Supreme Court)</span>
            </a>
            <span className="text-amber-400" aria-hidden="true">·</span>
            <a
              href="https://judgments.ecourts.gov.in"
              target="_blank"
              rel="noopener noreferrer"
              title="eCourts Official Judgments Portal (High Court of Bombay & High Courts)"
              className="inline-flex items-center gap-1 text-[#193568] hover:text-amber-800 underline font-semibold"
            >
              <ExternalLink className="w-3 h-3 text-amber-700 shrink-0" />
              <span>judgments.ecourts.gov.in (High Courts)</span>
            </a>
          </div>
        </section>

        <section className="mhs-glossy-white p-5 sm:p-7 rounded-[26px]">
          {/* Section 2 Header: Clear, Bold & Distinct */}
          <div className="pb-4 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-emerald-300/60 via-emerald-600/80 to-emerald-300/60 mb-2" />
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold mb-1">
                <FileText className="w-3.5 h-3.5 text-emerald-600" />
                <span>संदर्भ विभाग</span>
              </div>
              <h2 className="font-serifDevanagari text-xl sm:text-2xl font-black text-[#0b1e36] tracking-tight">
                शासन निर्णय (GR) व परिपत्रके (माहितीसाठी)
              </h2>
              <p className="text-base text-slate-600 mt-1">
                अधिकृत शासकीय पोर्टलवरून सदस्यांच्या सोयीसाठी संकलित केलेले सार्वजनिक शासन निर्णय व परिपत्रके.
              </p>
            </div>

            <div className="text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-xl bg-emerald-100/80 border border-emerald-200 text-emerald-900 self-start sm:self-auto font-mono">
              {selectedGrSection === ALL_GR_SECTION_KEY
                ? `एकूण निर्णय: ${section2Items.length}`
                : `दाखवलेले निर्णय: ${section2Items.length} / ${grSectionCounts.total}`}
            </div>
          </div>

          {/* =================================================================
              प्रमुख जीआर सेक्शन कॅप्सूल बार (वरती ठळकपणे एका बाजूला एक)
             ================================================================= */}
          {effectiveGrSections.length > 0 && (
            <div className="mt-5 p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-50 via-white to-emerald-50/60 border-2 border-slate-200 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#df6b16] shrink-0" />
                  <span className="text-xs sm:text-sm font-extrabold text-[#0b1e36] tracking-wide">
                    विषयानुसार जीआर सेक्शन निवडा
                  </span>
                </div>
                {selectedGrSection !== ALL_GR_SECTION_KEY && (
                  <button
                    type="button"
                    onClick={() => setSelectedGrSection(ALL_GR_SECTION_KEY)}
                    className="text-xs font-bold text-[#df6b16] hover:text-[#b45309] underline cursor-pointer"
                  >
                    सर्व जीआर पहा
                  </button>
                )}
              </div>

              <div
                role="tablist"
                aria-label="शासन निर्णय सेक्शन"
                data-testid="gr-section-capsules"
                className="flex flex-wrap items-center gap-2.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedGrSection === ALL_GR_SECTION_KEY}
                  onClick={() => setSelectedGrSection(ALL_GR_SECTION_KEY)}
                  className={`inline-flex items-center gap-2 rounded-full px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer ${
                    selectedGrSection === ALL_GR_SECTION_KEY
                      ? 'bg-[#0b1e36] text-amber-300 border-[#0b1e36] shadow-md ring-2 ring-amber-400/50'
                      : 'bg-white text-[#0b1e36] border-slate-300 hover:border-[#0b1e36] hover:bg-slate-50 shadow-2xs'
                  }`}
                >
                  <span>सर्व जीआर</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-mono font-black ${
                      selectedGrSection === ALL_GR_SECTION_KEY
                        ? 'bg-amber-400 text-[#0b1e36]'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {grSectionCounts.total}
                  </span>
                </button>

                {effectiveGrSections.map((sec) => {
                  const isActive = selectedGrSection === sec;
                  const count = grSectionCounts.bySection[sec] || 0;
                  return (
                    <button
                      key={sec}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedGrSection(sec)}
                      className={`inline-flex items-center gap-2 rounded-full px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#0b1e36] text-amber-300 border-[#0b1e36] shadow-md ring-2 ring-amber-400/50'
                          : 'bg-white text-[#0b1e36] border-emerald-300/90 hover:border-emerald-700 hover:bg-emerald-50/70 shadow-2xs'
                      }`}
                    >
                      <span>{sec}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-mono font-black ${
                          isActive
                            ? 'bg-amber-400 text-[#0b1e36]'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}

                {grSectionCounts.uncategorized > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={selectedGrSection === UNCATEGORIZED_GR_SECTION_KEY}
                    onClick={() => setSelectedGrSection(UNCATEGORIZED_GR_SECTION_KEY)}
                    className={`inline-flex items-center gap-2 rounded-full px-4 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer ${
                      selectedGrSection === UNCATEGORIZED_GR_SECTION_KEY
                        ? 'bg-[#0b1e36] text-amber-300 border-[#0b1e36] shadow-md ring-2 ring-amber-400/50'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-slate-500 hover:bg-slate-50 shadow-2xs'
                    }`}
                  >
                    <span>इतर जीआर</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-mono font-black ${
                        selectedGrSection === UNCATEGORIZED_GR_SECTION_KEY
                          ? 'bg-amber-400 text-[#0b1e36]'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {grSectionCounts.uncategorized}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Active Section Indicator Banner */}
          {selectedGrSection !== ALL_GR_SECTION_KEY && (
            <div className="mt-4 px-4 py-2.5 rounded-xl bg-[#0b1e36]/5 border border-[#0b1e36]/15 flex items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-extrabold text-[#0b1e36]">
                निवडलेला सेक्शन:{' '}
                <span className="text-emerald-800">
                  {selectedGrSection === UNCATEGORIZED_GR_SECTION_KEY ? 'इतर जीआर' : selectedGrSection}
                </span>
              </div>
              <span className="text-xs font-mono font-bold text-slate-600">
                {section2Items.length} जीआर
              </span>
            </div>
          )}

          {/* Section 2 Cards Grid */}
          <div className="mt-5" data-testid="gr-orders-grid">
            {section2Items.length === 0 ? (
              <div className="p-8 text-center text-slate-600 bg-slate-50 rounded-xl border border-dashed border-slate-300 space-y-2">
                <p className="text-sm sm:text-base font-bold text-[#0b1e36]">
                  या सेक्शनमध्ये सध्या कोणताही शासन निर्णय उपलब्ध नाही.
                </p>
                {selectedGrSection !== ALL_GR_SECTION_KEY && (
                  <button
                    type="button"
                    onClick={() => setSelectedGrSection(ALL_GR_SECTION_KEY)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0b1e36] text-amber-300 text-xs font-bold hover:bg-[#17366d] cursor-pointer"
                  >
                    <span>सर्व शासन निर्णय पहा</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {section2Items.map((go, index) => {
                  const candidateUrl = go.driveUrl || go.fileUrl;
                  const safeUrl = isSafeGovOrderUrl(candidateUrl) ? candidateUrl : undefined;
                  const grCapsuleClass = ['mhs-glossy-emerald', 'mhs-glossy-sky', 'mhs-glossy-amber'][index % 3];
                  return (
                    <article
                      key={go.id ? `${go.id}-${index}` : `go-s2-${index}`}
                      className={`${grCapsuleClass} mhs-card-interactive rounded-[22px] flex flex-col justify-between overflow-hidden group`}
                    >
                      <div className="p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-slate-500 mb-2">
                          <span className="font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded flex items-center gap-1">
                            <FileText className="w-3 h-3 text-emerald-700" />
                            {go.type}
                          </span>
                          <span className="font-mono text-slate-600">{toEnglishDigits(go.date)}</span>
                        </div>

                        {go.section && (
                          <div className="mb-2">
                            <span className="inline-block text-[11px] font-extrabold text-[#0b1e36] bg-amber-100/90 border border-amber-300 px-2.5 py-0.5 rounded-full">
                              {go.section}
                            </span>
                          </div>
                        )}

                        <h3 className="font-serifDevanagari text-lg sm:text-xl font-bold text-[#0b1e36] group-hover:text-emerald-800 transition-colors line-clamp-2 leading-snug">
                          {toEnglishDigits(go.title)}
                        </h3>

                        {go.summary && (
                          <p className="text-base text-slate-700 mt-2 line-clamp-3 leading-relaxed">
                            {toEnglishDigits(go.summary)}
                          </p>
                        )}
                      </div>

                      {safeUrl ? (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-2.5 bg-emerald-50/70 group-hover:bg-emerald-100/70 border-t border-emerald-200/60 flex items-center justify-between text-sm font-bold text-emerald-800 group-hover:text-emerald-950 transition-colors"
                        >
                          <span>📄 फाइल / लिंक पहा</span>
                          <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                        </a>
                      ) : (
                        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200/70 flex items-center justify-between text-sm font-semibold text-slate-500">
                          <span>अद्याप फाइल उपलब्ध नाही</span>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        </>
        )}
      </div>

      {/* Read News / View Photo Modal (सविस्तर बातमी व वर फोटो) — Rendered via Portal directly in document.body so it stays centered on mobile & above Header */}
      {selectedNews && typeof document !== 'undefined' && createPortal(
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedNews(null);
          }}
          className="mhs-modal-enter fixed inset-0 z-[120] bg-black/80 flex items-center justify-center p-2.5 sm:p-4"
        >
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] max-h-[90dvh] flex flex-col overflow-hidden relative">
            <div className="p-4 sm:p-5 bg-[#0b1e36] text-white flex items-center justify-between shrink-0 shadow-md">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-5 h-5 text-amber-400 shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-amber-300 truncate">
                  {selectedNews.category} · {toEnglishDigits(selectedNews.date)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="text-white bg-white/15 hover:bg-red-600 p-1.5 rounded-full transition-colors cursor-pointer shrink-0 ml-2"
                title="बंद करा"
                aria-label="बंद करा"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div ref={modalBodyRef} className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-4 flex-1">
              {/* वर फोटो (Photo on Top) */}
              {(selectedNews.imageUrl || selectedNews.image) && (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900/5 shadow-xs">
                  <img
                    src={optimizeCloudinaryImageUrl(selectedNews.imageUrl || selectedNews.image, 1100)}
                    alt={selectedNews.title}
                    className="w-full max-h-[440px] object-contain mx-auto bg-slate-950/5"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="p-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs sm:text-sm text-slate-700">
                    <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                      <span>अधिकृत छायाचित्र / परिपत्रक</span>
                    </span>
                    <a
                      href={selectedNews.imageUrl || selectedNews.image}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-amber-800 hover:text-amber-950 font-bold underline flex items-center gap-1 text-xs sm:text-sm"
                    >
                      <span>मोठ्या आकारात पहा</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}

              {/* खाली बातमी शीर्षक व मजकूर */}
              <h2 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#0b1e36] leading-snug">
                {toEnglishDigits(selectedNews.title)}
              </h2>

              {selectedNews.summary && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm sm:text-base font-semibold text-amber-900 leading-relaxed">
                  {toEnglishDigits(selectedNews.summary)}
                </div>
              )}

              {selectedNews.content && (
                <div className="text-base text-slate-700 leading-relaxed space-y-3 whitespace-pre-line font-normal">
                  {toEnglishDigits(selectedNews.content)}
                </div>
              )}
            </div>

            <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
              <span className="text-[11px] text-slate-500 font-mono truncate mr-2">
                {selectedNews.id}
              </span>
              <button
                type="button"
                onClick={() => setSelectedNews(null)}
                className="bg-[#0b1e36] hover:bg-[#132f52] text-white text-xs sm:text-sm font-bold px-5 py-2 rounded-lg shrink-0 cursor-pointer"
              >
                बंद करा
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
