import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Phone,
  Laptop,
  Send,
  Check,
  Globe,
  RefreshCw,
} from 'lucide-react';
import {
  IT_WING_36_DISTRICTS,
  IT_WING_SKILLS,
  IT_WING_CONSENT_STATEMENT,
  ItWingFieldName,
  ItWingRegistration,
  LaptopAvailability,
  validateItWingSubmission,
} from '../utils/itWing';
import { ORG_DETAILS } from '../data/mahasanghData';
import { toEnglishDigits } from '../utils/formatters';

interface ItWingFormTabProps {
  onGoHome: () => void;
}

export const ItWingFormTab: React.FC<ItWingFormTabProps> = ({ onGoHome }) => {
  const [fullName, setFullName] = useState('');
  const [whatsappMobile, setWhatsappMobile] = useState('');
  const [district, setDistrict] = useState('');
  const [talukaAndCenter, setTalukaAndCenter] = useState('');
  const [skills, setSkills] = useState<string[]>([]);
  const [facebookFollowers, setFacebookFollowers] = useState('');
  const [instagramFollowers, setInstagramFollowers] = useState('');
  const [whatsappChannelInfo, setWhatsappChannelInfo] = useState('');
  const [youtubeChannelInfo, setYoutubeChannelInfo] = useState('');
  const [specialWorkOrLink, setSpecialWorkOrLink] = useState('');
  const [hasLaptopOrComputer, setHasLaptopOrComputer] = useState<LaptopAvailability | ''>('');
  const [consentAgreed, setConsentAgreed] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ItWingFieldName, string>>>({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRecord, setSubmittedRecord] = useState<ItWingRegistration | null>(null);
  const [logoFallback, setLogoFallback] = useState(false);

  const clearFieldError = (field: ItWingFieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleToggleSkill = (skill: string) => {
    setSkills((prev) =>
      prev.includes(skill) ? prev.filter((item) => item !== skill) : [...prev, skill]
    );
    clearFieldError('skills');
  };

  const handleResetForm = () => {
    setFullName('');
    setWhatsappMobile('');
    setDistrict('');
    setTalukaAndCenter('');
    setSkills([]);
    setFacebookFollowers('');
    setInstagramFollowers('');
    setWhatsappChannelInfo('');
    setYoutubeChannelInfo('');
    setSpecialWorkOrLink('');
    setHasLaptopOrComputer('');
    setConsentAgreed(false);
    setFieldErrors({});
    setSubmitError('');
    setSubmittedRecord(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    const validated = validateItWingSubmission({
      fullName,
      whatsappMobile,
      district,
      talukaAndCenter,
      skills,
      facebookFollowers,
      instagramFollowers,
      whatsappChannelInfo,
      youtubeChannelInfo,
      specialWorkOrLink,
      hasLaptopOrComputer,
      consentAgreed,
    });

    if (!validated.ok) {
      setFieldErrors(validated.fieldErrors);
      setSubmitError(validated.message);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/it-wing/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validated.data),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.status !== 'success' || !data?.registration) {
        if (data?.fieldErrors && typeof data.fieldErrors === 'object') {
          setFieldErrors(data.fieldErrors);
        }
        setSubmitError(
          data?.message || 'नोंदणी सबमिट करताना अडचण आली. कृपया पुन्हा प्रयत्न करा.'
        );
        return;
      }

      setSubmittedRecord(data.registration as ItWingRegistration);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSubmitError('नेटवर्क जोडणीत अडचण आली. कृपया इंटरनेट तपासून पुन्हा प्रयत्न करा.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fbf8f2] text-[#0b1e36] flex flex-col overflow-x-hidden allow-copy">
      {/* Official Mahasangh Header Bar */}
      <header className="sticky top-0 z-30 bg-[#0b1e36] text-white border-b border-[#efb24b]/60 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white p-0.5 border border-[#efb24b] shrink-0 overflow-hidden flex items-center justify-center">
              {!logoFallback ? (
                <img
                  src="/logo-opt.webp"
                  alt="महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ अधिकृत मानचिन्ह"
                  className="w-full h-full object-contain rounded-full"
                  onError={(e) => {
                    const img = e.currentTarget;
                    if (!img.dataset.retried) {
                      img.dataset.retried = '1';
                      img.src = '/logo.png';
                    } else {
                      setLogoFallback(true);
                    }
                  }}
                />
              ) : (
                <span className="text-xs font-extrabold text-[#0b1e36]">महासंघ</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-extrabold text-white truncate">
                {ORG_DETAILS.name}
              </div>
              <div className="flex items-center gap-2 text-[11px] sm:text-xs text-amber-200/90 truncate">
                <span>राज्य आयटी विभाग</span>
                <span aria-hidden="true" className="hidden sm:inline">
                  ·
                </span>
                <span className="hidden sm:inline">नोंदणी क्र. {ORG_DETAILS.registrationNo}</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoHome}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>मुख्यपृष्ठ</span>
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
        {/* Compact Official Appeal Card */}
        <section
          aria-labelledby="it-wing-heading"
          className="bg-[#0b1e36] text-white rounded-2xl border border-[#1e3a5f] shadow-md p-4 sm:p-5 space-y-3.5"
        >
          <div className="border-b border-white/15 pb-2.5">
            <h1
              id="it-wing-heading"
              className="text-lg sm:text-xl font-extrabold leading-snug text-white [text-wrap:balance]"
            >
              केंद्र प्रमुख अधिकारी महासंघ, महाराष्ट्र राज्य — आयटी विभाग
            </h1>
          </div>

          <div className="space-y-1.5 text-[13px] sm:text-sm leading-relaxed text-slate-100">
            <p className="font-bold text-[#efb24b]">सप्रेम नमस्कार,</p>
            <p>
              <strong className="text-white">राज्याध्यक्ष श्री. राजेंद्र खैरनार सर</strong> यांच्या
              सूचनेनुसार, आपातकालीन परिस्थितीमध्ये संपर्काकरिता राज्यभर एक पर्यायी समांतर (Parallel)
              यंत्रणा उभारण्यासाठी आणि महासंघाची डिजिटल ताकद वाढविण्यासाठी{' '}
              <strong className="text-white">&apos;राज्य आयटी टीम&apos;</strong> ची बांधणी सुरू करत आहोत.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-0.5">
            <div className="rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 space-y-1.5">
              <h2 className="text-xs sm:text-sm font-extrabold text-[#efb24b]">उद्देश</h2>
              <ol className="space-y-1 text-xs sm:text-[13px] text-slate-100 leading-snug">
                <li className="flex items-start gap-2">
                  <span className="font-mono text-[#efb24b] font-bold shrink-0">०१.</span>
                  <span>केंद्र प्रमुखांसाठी डिजिटल सुविधा उपलब्ध करून देणे.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-[#efb24b] font-bold shrink-0">०२.</span>
                  <span>सोशल मीडियावर महासंघाचे मजबूत नेटवर्क तयार करणे.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono text-[#efb24b] font-bold shrink-0">०३.</span>
                  <span>आपल्यातील तांत्रिक ज्ञानाचा महासंघाच्या प्रगतीसाठी वापर करणे.</span>
                </li>
              </ol>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 flex flex-col justify-center space-y-1">
              <div className="text-sm sm:text-[15px] font-extrabold text-orange-400 tracking-wide">
                पदमाकर चंद्रकांत शिंदे
              </div>
              <div className="text-xs sm:text-[13px] text-slate-200 leading-snug">
                राज्यप्रमुख आयटी सेल, केंद्रप्रमुख व अधिकारी महासंघ, महाराष्ट्र राज्य
              </div>
              <a
                href="tel:7219123699"
                className="inline-flex items-center gap-1.5 font-mono text-xs sm:text-sm font-bold text-[#efb24b] hover:text-amber-300 pt-0.5 w-fit"
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>7219123699</span>
              </a>
            </div>
          </div>
        </section>

        {/* Form OR Submission Confirmation */}
        {submittedRecord ? (
          <section
            aria-live="polite"
            className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-slate-100 pb-5">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h2 className="text-xl font-extrabold text-[#0b1e36]">
                  राज्य आयटी विभाग नोंदणी यशस्वी झाली!
                </h2>
                <p className="text-sm text-slate-600">
                  आपली माहिती महासंघाच्या राज्य आयटी विभागाकडे सुरक्षितरीत्या जतन करण्यात आली आहे.
                </p>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                <dt className="text-xs font-bold text-slate-500">पूर्ण नाव</dt>
                <dd className="font-bold text-[#0b1e36] mt-0.5">{submittedRecord.fullName}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                <dt className="text-xs font-bold text-slate-500">मोबाईल नंबर (WhatsApp)</dt>
                <dd className="font-mono font-bold text-[#0b1e36] mt-0.5">
                  {toEnglishDigits(submittedRecord.whatsappMobile)}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                <dt className="text-xs font-bold text-slate-500">जिल्हा</dt>
                <dd className="font-bold text-[#0b1e36] mt-0.5">{submittedRecord.district}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                <dt className="text-xs font-bold text-slate-500">तालुका व केंद्राचे नाव</dt>
                <dd className="font-bold text-[#0b1e36] mt-0.5">{submittedRecord.talukaAndCenter}</dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1] sm:col-span-2">
                <dt className="text-xs font-bold text-slate-500">निवडलेली तांत्रिक कौशल्ये</dt>
                <dd className="font-semibold text-[#0b1e36] mt-1">
                  {submittedRecord.skills.join(' · ')}
                </dd>
              </div>
              {submittedRecord.facebookFollowers && (
                <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                  <dt className="text-xs font-bold text-slate-500">फेसबुक पेज फॉलोवर्स</dt>
                  <dd className="font-bold text-[#0b1e36] mt-0.5">
                    {toEnglishDigits(submittedRecord.facebookFollowers)}
                  </dd>
                </div>
              )}
              {submittedRecord.instagramFollowers && (
                <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                  <dt className="text-xs font-bold text-slate-500">इंस्टाग्राम पेज फॉलोवर्स</dt>
                  <dd className="font-bold text-[#0b1e36] mt-0.5">
                    {toEnglishDigits(submittedRecord.instagramFollowers)}
                  </dd>
                </div>
              )}
              {submittedRecord.whatsappChannelInfo && (
                <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                  <dt className="text-xs font-bold text-slate-500">व्हाट्सअप चॅनल व फॉलोवर्स</dt>
                  <dd className="font-bold text-[#0b1e36] mt-0.5 break-words">
                    {toEnglishDigits(submittedRecord.whatsappChannelInfo)}
                  </dd>
                </div>
              )}
              {submittedRecord.youtubeChannelInfo && (
                <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                  <dt className="text-xs font-bold text-slate-500">युट्यूब चॅनल व सबस्क्रायबर्स</dt>
                  <dd className="font-bold text-[#0b1e36] mt-0.5 break-words">
                    {toEnglishDigits(submittedRecord.youtubeChannelInfo)}
                  </dd>
                </div>
              )}
              <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                <dt className="text-xs font-bold text-slate-500">लॅपटॉप / संगणक उपलब्धता</dt>
                <dd className="font-bold text-[#0b1e36] mt-0.5">
                  {submittedRecord.hasLaptopOrComputer}
                </dd>
              </div>
              <div className="p-3.5 rounded-xl bg-[#fbf8f2] border border-[#e7ded1]">
                <dt className="text-xs font-bold text-slate-500">नोंदणी संदर्भ क्रमांक</dt>
                <dd className="font-mono text-xs font-bold text-[#193568] mt-0.5">
                  {submittedRecord.id}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={handleResetForm}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#fbf8f2] hover:bg-[#f2ece0] text-[#0b1e36] border border-[#d6cbb9] text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                <span>नवीन नोंदणी भरा</span>
              </button>
              <button
                type="button"
                onClick={onGoHome}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#193568] hover:bg-[#0b1e36] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <Globe className="w-4 h-4 text-[#efb24b]" />
                <span>महासंघाच्या मुख्यपृष्ठावर जा</span>
              </button>
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            noValidate
            className="bg-white rounded-2xl border border-[#e7ded1] shadow-sm p-5 sm:p-7 space-y-5"
          >
            <div className="border-b border-slate-100 pb-3.5">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0b1e36]">
                राज्य आयटी टीम सहभाग नोंदणी अर्ज
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                तंत्रज्ञानाची आवड असणाऱ्या इच्छुक केंद्र प्रमुखांनी आपली माहिती खालील सर्व रकान्यांमध्ये अचूक भरावी.
              </p>
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 flex items-start gap-2.5 text-sm text-rose-900"
              >
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <span className="font-semibold">{submitError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* 1. पूर्ण नाव */}
              <div>
                <label
                  htmlFor="it-wing-full-name"
                  className="block text-sm font-bold text-[#0b1e36] mb-1.5"
                >
                  १. पूर्ण नाव <span className="text-rose-600">*</span>
                </label>
                <input
                  id="it-wing-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    clearFieldError('fullName');
                  }}
                  placeholder="तुमचे संपूर्ण नाव लिहा"
                  maxLength={140}
                  required
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-sm font-medium text-[#0b1e36] bg-white focus:outline-none focus:ring-2 focus:ring-[#193568]/25 ${
                    fieldErrors.fullName
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-[#193568]'
                  }`}
                />
                {fieldErrors.fullName && (
                  <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.fullName}</p>
                )}
              </div>

              {/* 2. मोबाईल नंबर (WhatsApp) */}
              <div>
                <label
                  htmlFor="it-wing-whatsapp"
                  className="block text-sm font-bold text-[#0b1e36] mb-1.5"
                >
                  २. मोबाईल नंबर (WhatsApp) <span className="text-rose-600">*</span>
                </label>
                <input
                  id="it-wing-whatsapp"
                  type="tel"
                  inputMode="numeric"
                  value={whatsappMobile}
                  onChange={(e) => {
                    setWhatsappMobile(e.target.value);
                    clearFieldError('whatsappMobile');
                  }}
                  placeholder="उदा. 98XXXXXXXX (१० अंकी नंबर)"
                  maxLength={15}
                  required
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-sm font-mono font-semibold text-[#0b1e36] bg-white focus:outline-none focus:ring-2 focus:ring-[#193568]/25 ${
                    fieldErrors.whatsappMobile
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-[#193568]'
                  }`}
                />
                {fieldErrors.whatsappMobile && (
                  <p className="text-xs font-semibold text-rose-600 mt-1">
                    {fieldErrors.whatsappMobile}
                  </p>
                )}
              </div>

              {/* 3. जिल्हा (Dropdown - ३६ जिल्ह्यांची यादी) */}
              <div>
                <label
                  htmlFor="it-wing-district"
                  className="block text-sm font-bold text-[#0b1e36] mb-1.5"
                >
                  ३. जिल्हा (३६ जिल्ह्यांची यादी) <span className="text-rose-600">*</span>
                </label>
                <select
                  id="it-wing-district"
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    clearFieldError('district');
                  }}
                  required
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-sm font-semibold text-[#0b1e36] bg-white focus:outline-none focus:ring-2 focus:ring-[#193568]/25 ${
                    fieldErrors.district
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-[#193568]'
                  }`}
                >
                  <option value="">-- जिल्हा निवडा --</option>
                  {IT_WING_36_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
                {fieldErrors.district && (
                  <p className="text-xs font-semibold text-rose-600 mt-1">{fieldErrors.district}</p>
                )}
              </div>

              {/* 4. तालुका व केंद्राचे नाव */}
              <div>
                <label
                  htmlFor="it-wing-taluka-center"
                  className="block text-sm font-bold text-[#0b1e36] mb-1.5"
                >
                  ४. तालुका व केंद्राचे नाव <span className="text-rose-600">*</span>
                </label>
                <input
                  id="it-wing-taluka-center"
                  type="text"
                  value={talukaAndCenter}
                  onChange={(e) => {
                    setTalukaAndCenter(e.target.value);
                    clearFieldError('talukaAndCenter');
                  }}
                  placeholder="उदा. तालुका - चांदवड, केंद्र - वडनेरभैरव"
                  maxLength={180}
                  required
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-sm font-medium text-[#0b1e36] bg-white focus:outline-none focus:ring-2 focus:ring-[#193568]/25 ${
                    fieldErrors.talukaAndCenter
                      ? 'border-rose-400 focus:border-rose-500'
                      : 'border-slate-300 focus:border-[#193568]'
                  }`}
                />
                {fieldErrors.talukaAndCenter && (
                  <p className="text-xs font-semibold text-rose-600 mt-1">
                    {fieldErrors.talukaAndCenter}
                  </p>
                )}
              </div>
            </div>

            {/* 5. तुमच्याकडे कोणते कौशल्य आहे? (Checkboxes) */}
            <fieldset className="space-y-2.5">
              <legend className="block text-sm font-bold text-[#0b1e36]">
                ५. तुमच्याकडे कोणते कौशल्य आहे? (योग्य पर्याय निवडा){' '}
                <span className="text-rose-600">*</span>
              </legend>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {IT_WING_SKILLS.map((skill) => {
                  const checked = skills.includes(skill);
                  return (
                    <label
                      key={skill}
                      className={`min-h-[48px] flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-[#193568]/5 border-[#193568] text-[#0b1e36]'
                          : 'bg-[#fbf8f2]/70 border-[#e7ded1] hover:border-slate-300 text-slate-800'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleToggleSkill(skill)}
                        className="mt-0.5 w-4 h-4 rounded accent-[#193568] shrink-0 cursor-pointer"
                      />
                      <span className="text-sm font-semibold leading-snug">{skill}</span>
                    </label>
                  );
                })}
              </div>
              {fieldErrors.skills && (
                <p className="text-xs font-semibold text-rose-600">{fieldErrors.skills}</p>
              )}
            </fieldset>

            {/* 6. सोशल मीडिया पेज व चॅनेल माहिती (वापरत असल्यास - ऐच्छिक) */}
            <div className="space-y-3.5 rounded-xl bg-[#fbf8f2]/70 border border-[#e7ded1] p-4 sm:p-5">
              <div className="text-sm font-bold text-[#0b1e36]">
                ६. सोशल मीडिया पेज व चॅनल माहिती{' '}
                <span className="text-slate-500 font-normal">(वापरत असल्यास - ऐच्छिक)</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="it-wing-fb-followers"
                    className="block text-xs sm:text-sm font-bold text-[#0b1e36] mb-1.5"
                  >
                    फेसबुक वापरत असल्यास आपल्या पेजचे फॉलोवर्स संख्या
                  </label>
                  <input
                    id="it-wing-fb-followers"
                    type="text"
                    value={facebookFollowers}
                    onChange={(e) => setFacebookFollowers(e.target.value)}
                    placeholder="उदा. 2500"
                    maxLength={60}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#193568] focus:outline-none focus:ring-2 focus:ring-[#193568]/25 text-sm font-medium text-[#0b1e36] bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="it-wing-ig-followers"
                    className="block text-xs sm:text-sm font-bold text-[#0b1e36] mb-1.5"
                  >
                    इंस्टाग्राम वापरत असल्यास इंस्टाग्राम पेजचे फॉलोवर संख्या
                  </label>
                  <input
                    id="it-wing-ig-followers"
                    type="text"
                    value={instagramFollowers}
                    onChange={(e) => setInstagramFollowers(e.target.value)}
                    placeholder="उदा. 1800"
                    maxLength={60}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#193568] focus:outline-none focus:ring-2 focus:ring-[#193568]/25 text-sm font-medium text-[#0b1e36] bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="it-wing-wa-channel"
                    className="block text-xs sm:text-sm font-bold text-[#0b1e36] mb-1.5"
                  >
                    व्हाट्सअप चॅनल असल्यास व्हाट्सअप चॅनलचे नाव व फॉलोवर संख्या
                  </label>
                  <input
                    id="it-wing-wa-channel"
                    type="text"
                    value={whatsappChannelInfo}
                    onChange={(e) => setWhatsappChannelInfo(e.target.value)}
                    placeholder="उदा. शिक्षण अपडेट्स - 3200 फॉलोवर्स"
                    maxLength={200}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#193568] focus:outline-none focus:ring-2 focus:ring-[#193568]/25 text-sm font-medium text-[#0b1e36] bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="it-wing-yt-channel"
                    className="block text-xs sm:text-sm font-bold text-[#0b1e36] mb-1.5"
                  >
                    युट्यूब चॅनल असल्यास युट्यूब चॅनलचे नाव व सबस्क्रायबर्स संख्या
                  </label>
                  <input
                    id="it-wing-yt-channel"
                    type="text"
                    value={youtubeChannelInfo}
                    onChange={(e) => setYoutubeChannelInfo(e.target.value)}
                    placeholder="उदा. शाळा डिजिटल - 5000 सबस्क्रायबर्स"
                    maxLength={200}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#193568] focus:outline-none focus:ring-2 focus:ring-[#193568]/25 text-sm font-medium text-[#0b1e36] bg-white"
                  />
                </div>
              </div>
            </div>

            {/* 7. तुमचे एखादे विशेष तांत्रिक काम किंवा अनुभव (ऐच्छिक) */}
            <div>
              <label
                htmlFor="it-wing-special-work"
                className="block text-sm font-bold text-[#0b1e36] mb-1.5"
              >
                ७. तुमचे एखादे विशेष तांत्रिक काम किंवा अनुभव असल्यास थोडक्यात लिहा / लिंक द्या.{' '}
                <span className="text-slate-500 font-normal">(ऐच्छिक)</span>
              </label>
              <textarea
                id="it-wing-special-work"
                rows={3}
                value={specialWorkOrLink}
                onChange={(e) => setSpecialWorkOrLink(e.target.value)}
                placeholder="तुम्ही तयार केलेले ब्लॉग, वेबसाईट, अ‍ॅप, YouTube चॅनेल, पोस्टर किंवा इतर तांत्रिक कामाची माहिती / लिंक येथे द्या..."
                maxLength={600}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#193568] focus:outline-none focus:ring-2 focus:ring-[#193568]/25 text-sm font-medium text-[#0b1e36] bg-white"
              />
            </div>

            {/* 8. उपलब्ध साधन: लॅपटॉप / संगणक आहे का? */}
            <fieldset className="space-y-2.5">
              <legend className="flex items-center gap-2 text-sm font-bold text-[#0b1e36]">
                <Laptop className="w-4 h-4 text-[#193568] shrink-0" />
                <span>
                  ८. उपलब्ध साधन: लॅपटॉप / संगणक आहे का? <span className="text-rose-600">*</span>
                </span>
              </legend>
              <div className="grid grid-cols-2 gap-3 max-w-md">
                {(['होय', 'नाही'] as const).map((choice) => {
                  const selected = hasLaptopOrComputer === choice;
                  return (
                    <label
                      key={choice}
                      className={`min-h-[46px] flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border text-sm font-bold cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#193568] text-white border-[#193568]'
                          : 'bg-[#fbf8f2]/70 text-[#0b1e36] border-[#e7ded1] hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="hasLaptopOrComputer"
                        value={choice}
                        checked={selected}
                        onChange={() => {
                          setHasLaptopOrComputer(choice);
                          clearFieldError('hasLaptopOrComputer');
                        }}
                        className="sr-only"
                      />
                      {selected && <Check className="w-4 h-4 text-[#efb24b] shrink-0" />}
                      <span>{choice}</span>
                    </label>
                  );
                })}
              </div>
              {fieldErrors.hasLaptopOrComputer && (
                <p className="text-xs font-semibold text-rose-600">
                  {fieldErrors.hasLaptopOrComputer}
                </p>
              )}
            </fieldset>

            {/* 9. सहमती */}
            <div className="rounded-xl bg-[#fbf8f2] border border-[#e7ded1] p-4 space-y-2">
              <div className="text-sm font-bold text-[#0b1e36]">
                ९. सहमती <span className="text-rose-600">*</span>
              </div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  id="it-wing-consent"
                  type="checkbox"
                  checked={consentAgreed}
                  onChange={(e) => {
                    setConsentAgreed(e.target.checked);
                    clearFieldError('consentAgreed');
                  }}
                  className="mt-1 w-4 h-4 rounded accent-[#193568] shrink-0 cursor-pointer"
                />
                <span className="text-sm text-[#0b1e36] leading-relaxed">
                  <strong className="font-extrabold">सहमत आहे</strong> — &ldquo;
                  {IT_WING_CONSENT_STATEMENT}&rdquo;
                </span>
              </label>
              {fieldErrors.consentAgreed && (
                <p className="text-xs font-semibold text-rose-600">{fieldErrors.consentAgreed}</p>
              )}
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                * सर्व आवश्यक माहिती अचूक भरल्याची खात्री करा.
              </p>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[48px] px-7 py-3 rounded-xl bg-[#193568] hover:bg-[#0b1e36] text-white text-sm sm:text-base font-extrabold shadow-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                <Send className="w-4 h-4 text-[#efb24b]" />
                <span>{isSubmitting ? 'नोंदणी होत आहे...' : 'नोंदणी सबमिट करा'}</span>
              </button>
            </div>
          </form>
        )}
      </main>

      <footer className="border-t border-[#e7ded1] bg-white py-4 px-4 text-center text-xs text-slate-600">
        <span>{ORG_DETAILS.name}</span>
        <span className="mx-2" aria-hidden="true">
          ·
        </span>
        <span>राज्य आयटी विभाग</span>
      </footer>
    </div>
  );
};
