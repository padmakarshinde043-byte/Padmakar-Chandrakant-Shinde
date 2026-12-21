import React, { useState } from 'react';
import {
  Award,
  Phone,
  Mail,
  MapPin,
  GraduationCap,
  Users,
  ArrowLeft,
  UserPlus,
  Trophy,
  BadgeCheck,
  ExternalLink,
  BookOpen,
  Compass,
  Landmark,
  Quote,
} from 'lucide-react';
import { ORG_DETAILS } from '../data/mahasanghData';

interface FounderProfileTabProps {
  setCurrentTab: (tab: string) => void;
}

type ShowcaseSection = 'all' | 'competitive' | 'eligibility' | 'academic';

interface CompetitiveAchievement {
  index: string;
  title: string;
  year?: string;
  highlight: string;
  detail?: string;
  score?: number;
  outOf?: number;
  featured?: boolean;
}

interface AcademicQualification {
  degree: string;
  institution?: string;
  year?: string;
  result: string;
  percentage?: number;
  status?: 'appearing' | 'grade' | 'score';
}

const COMPETITIVE_ACHIEVEMENTS: readonly CompetitiveAchievement[] = [
  {
    index: '01',
    title: 'शिक्षक भरती CET',
    year: '2008',
    highlight: 'संपूर्ण महाराष्ट्रात 4 था क्रमांक',
    detail: '254 / 300 गुण',
    score: 254,
    outOf: 300,
    featured: true,
  },
  {
    index: '02',
    title: 'केंद्रप्रमुख विभागीय स्पर्धा परीक्षा',
    highlight: 'नाशिक जिल्ह्यात 6 वा · केंद्रप्रमुख निवड',
    detail: '162 / 200 गुण',
    score: 162,
    outOf: 200,
    featured: true,
  },
  {
    index: '03',
    title: 'शिक्षण विस्तार अधिकारी',
    year: '2023',
    highlight: '152 गुण',
    detail: 'स्पर्धा परीक्षा गुणवत्ता कामगिरी',
  },
  {
    index: '04',
    title: 'MPSC निवड — PSI व STI',
    year: '2011 · 2012',
    highlight: 'PSI (2011) निवड',
    detail: 'STI (2012) मध्ये मुख्य परीक्षा पास',
  },
  {
    index: '05',
    title: 'राज्यसेवा मुख्य परीक्षा',
    year: '2012 व 2013',
    highlight: 'सलग पात्र',
    detail: 'राज्यसेवा मुख्य परीक्षेत सलग दोन वेळा पात्रता',
  },
  {
    index: '06',
    title: 'ग्रामसेवक निवड',
    year: '2022',
    highlight: 'IBPS द्वारे निवड',
    detail: 'IBPS स्पर्धा परीक्षेद्वारे निवड',
  },
  {
    index: '07',
    title: 'TAIT परीक्षा',
    year: '2025',
    highlight: '152 / 200 गुण',
    detail: 'शिक्षक अभियोग्यता व बुद्धिमत्ता चाचणी',
    score: 152,
    outOf: 200,
  },
];

const NATIONAL_ELIGIBILITY_CARDS = [
  {
    title: 'NET (शिक्षणशास्त्र)',
    subtitle: 'राष्ट्रीय पात्रता परीक्षा',
    result: 'JRF सह पात्र',
    note: 'उच्च संशोधन व प्राध्यापकीय पात्रतेसाठी सर्वोच्च राष्ट्रीय कामगिरी',
  },
  {
    title: 'SET / PET (शिक्षणशास्त्र)',
    subtitle: 'राज्यस्तरीय पात्रता परीक्षा',
    result: 'उत्तीर्ण',
    note: 'सहायक प्राध्यापक व पीएच.डी. प्रवेश पात्रता परीक्षा उत्तीर्ण',
  },
] as const;

const TET_EXAMS = [
  {
    name: 'CTET',
    label: 'केंद्रीय शिक्षक पात्रता परीक्षा',
    papers: [
      { label: 'Paper-1', score: 119, total: 150 },
      { label: 'Paper-2', score: 128, total: 150 },
    ],
  },
  {
    name: 'TET',
    label: 'महाराष्ट्र राज्य शिक्षक पात्रता परीक्षा',
    papers: [
      { label: 'Paper-1', score: 111, total: 150 },
      { label: 'Paper-2', score: 116, total: 150 },
    ],
  },
] as const;

const ACADEMIC_QUALIFICATIONS: readonly AcademicQualification[] = [
  {
    degree: 'Ph.D. (शिक्षणशास्त्र)',
    result: 'Appearing',
    status: 'appearing',
  },
  {
    degree: 'M.Ed.',
    institution: 'YCMOU',
    year: '2024',
    result: '86.3%',
    percentage: 86.3,
    status: 'score',
  },
  {
    degree: 'M.A. English',
    institution: 'सावित्रीबाई फुले पुणे विद्यापीठ',
    year: '2018',
    result: '78.83%',
    percentage: 78.83,
    status: 'score',
  },
  {
    degree: 'B.Ed.',
    institution: 'गोखले एज्युकेशन सोसायटी, संगमनेर',
    year: '2016',
    result: 'A+',
    status: 'grade',
  },
  {
    degree: 'B.Sc.',
    institution: 'YCMOU',
    result: '83.6%',
    percentage: 83.6,
    status: 'score',
  },
  {
    degree: 'B.A.',
    institution: 'YCMOU',
    year: '2016',
    result: '88.3%',
    percentage: 88.3,
    status: 'score',
  },
  {
    degree: 'D.Ed.',
    institution: 'MSCE, पुणे',
    year: '2008',
    result: '81.83%',
    percentage: 81.83,
    status: 'score',
  },
  {
    degree: '12 वी (Science)',
    result: '86.77%',
    percentage: 86.77,
    status: 'score',
  },
  {
    degree: '10 वी',
    result: '89.44%',
    percentage: 89.44,
    status: 'score',
  },
];

const GRADED_ACADEMIC_BARS = ACADEMIC_QUALIFICATIONS.filter(
  (item): item is AcademicQualification & { percentage: number } =>
    typeof item.percentage === 'number'
);

const SOCIAL_LINKS = [
  {
    id: 'facebook',
    name: 'Facebook',
    marathiLabel: 'फेसबुक प्रोफाईल',
    handle: 'rajendra.khairnar.1690',
    href: 'https://www.facebook.com/rajendra.khairnar.1690',
    capsuleSurface:
      'bg-gradient-to-b from-[#ffffff] via-[#f5f9ff] to-[#e9f1fe] border-[#c8dcfb]',
    accentBar: 'from-[#6ea8fe]/70 via-[#1877f2] to-[#6ea8fe]/70',
    buttonBg:
      'bg-gradient-to-r from-[#1877f2] to-[#115ac2] hover:from-[#166be0] hover:to-[#0d4aa6] shadow-[0_6px_16px_-4px_rgba(24,119,242,0.45)]',
    iconBox:
      'bg-gradient-to-br from-[#1877f2] to-[#0e56bd] text-white shadow-[0_8px_18px_-5px_rgba(24,119,242,0.5)]',
    description: 'संघटनात्मक उपक्रम, अधिकृत घोषणा आणि सार्वजनिक संवाद.',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    marathiLabel: 'इन्स्टाग्राम प्रोफाईल',
    handle: '@rajkhairnar1985',
    href: 'https://www.instagram.com/rajkhairnar1985',
    capsuleSurface:
      'bg-gradient-to-b from-[#ffffff] via-[#fff6f8] to-[#fcecf1] border-[#f2cbd7]',
    accentBar: 'from-[#f09433]/75 via-[#dc2743] to-[#bc1888]/75',
    buttonBg:
      'bg-gradient-to-r from-[#e1602a] via-[#d32c52] to-[#9e2680] hover:opacity-95 shadow-[0_6px_16px_-4px_rgba(211,44,82,0.45)]',
    iconBox:
      'bg-gradient-to-br from-[#f09433] via-[#dc2743] to-[#9e2680] text-white shadow-[0_8px_18px_-5px_rgba(211,44,82,0.5)]',
    description: 'छायाचित्र संग्रह, भेटीगाठी, कार्यशाळा व प्रेरणादायी क्षणचित्रे.',
  },
] as const;

const OrnamentalDivider: React.FC<{ viaClass?: string; className?: string }> = ({
  viaClass = 'via-amber-400/70',
  className = '',
}) => (
  <div
    className={`my-2 flex items-center justify-center gap-3 px-4 sm:px-8 select-none ${className}`}
    aria-hidden="true"
  >
    <div className={`h-px flex-1 bg-gradient-to-r from-transparent ${viaClass} to-slate-300/60`} />
    <div className="flex items-center gap-2 text-[#b8862b] text-[10px]">
      <span>◆</span>
      <span className="w-1.5 h-1.5 rounded-full bg-[#09243f]/35" />
      <span>◆</span>
    </div>
    <div className={`h-px flex-1 bg-gradient-to-l from-transparent ${viaClass} to-slate-300/60`} />
  </div>
);

const FacebookIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={`${className} fill-current`} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
  </svg>
);

const InstagramIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={`${className} fill-current`} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
  </svg>
);

export const FounderProfileTab: React.FC<FounderProfileTabProps> = ({ setCurrentTab }) => {
  const [activeSection, setActiveSection] = useState<ShowcaseSection>('all');
  const [photoFailed, setPhotoFailed] = useState(false);

  const navigate = (tab: string) => {
    setCurrentTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showCompetitive = activeSection === 'all' || activeSection === 'competitive';
  const showEligibility = activeSection === 'all' || activeSection === 'eligibility';
  const showAcademic = activeSection === 'all' || activeSection === 'academic';

  return (
    <div className="bg-gradient-to-b from-[#f4efe4] via-[#faf7f0] to-[#efeae0] min-h-[75vh] pt-3 pb-12 px-3 sm:px-6 text-[#102a43] mhs-tab-enter">
      <article
        itemScope
        itemType="https://schema.org/Person"
        className="max-w-[1180px] mx-auto space-y-7 sm:space-y-9"
      >
        {/* Top Glossy Breadcrumb Capsule Strip */}
        <div className="rounded-2xl bg-gradient-to-b from-white via-[#fffdfa] to-[#f8f4ec] border border-white ring-1 ring-[#e2d7c2] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_6px_18px_-8px_rgba(9,36,63,0.12)] px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#607184]">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="inline-flex items-center gap-1.5 font-bold text-[#09243f] hover:text-[#b45309] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>मुख्यपृष्ठ</span>
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => navigate('about')}
              className="hover:text-[#09243f] font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              आमच्याबद्दल
            </button>
            <span aria-hidden="true">/</span>
            <span className="font-extrabold text-[#09243f]">संस्थापक</span>
          </div>
          <p className="text-xs font-bold text-[#8a5d14] tracking-wide">
            संस्थापक राज्याध्यक्ष अधिकृत परिचय
          </p>
        </div>

        {/* Section 1: Glossy Royal Executive Portrait Capsule */}
        <section className="relative overflow-hidden rounded-[28px] sm:rounded-[34px] bg-gradient-to-br from-[#06182c] via-[#0c2b4e] to-[#153e6f] text-white border border-[#dfb15b]/45 shadow-[inset_0_1px_0_rgba(255,244,214,0.35),0_22px_48px_-14px_rgba(6,24,44,0.52)]">
          {/* Top Glossy Specular Sheen */}
          <div className="h-1 bg-gradient-to-r from-amber-300/30 via-[#f6c453] to-amber-300/30" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-white/[0.08] to-transparent" />

          <div className="relative p-5 sm:p-8 lg:p-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-center">
              {/* Portrait Glossy Frame */}
              <div className="lg:col-span-4 flex flex-col items-center">
                <figure className="relative w-full max-w-[260px] sm:max-w-[288px]">
                  <div className="p-2 rounded-[26px] bg-gradient-to-b from-[#f7cf73] via-[#c79234] to-[#875e15] shadow-[inset_0_1px_0_rgba(255,255,255,0.65),0_18px_36px_-10px_rgba(0,0,0,0.55)]">
                    <div className="rounded-[20px] overflow-hidden bg-[#0e2644] aspect-[4/4.5] flex items-center justify-center ring-1 ring-black/20">
                      {!photoFailed ? (
                        <picture className="w-full h-full">
                          <source srcSet="/president.webp" type="image/webp" />
                          <img
                            src="/president.jpg"
                            alt="श्री. राजेंद्र शिवाजी खैरनार (Rajendra Khairnar) — राज्याध्यक्ष, महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ"
                            title="श्री. राजेंद्र शिवाजी खैरनार (Rajendra Khairnar) — राज्याध्यक्ष, महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ"
                            itemProp="image"
                            width="288"
                            height="324"
                            loading="eager"
                            referrerPolicy="no-referrer"
                            onError={() => setPhotoFailed(true)}
                            className="w-full h-full object-cover object-[center_20%] scale-[1.08]"
                          />
                        </picture>
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-amber-200/90 p-6 text-center">
                          <Award className="w-12 h-12 mb-2 text-[#efb24b]" />
                          <span className="text-sm font-bold">श्री. राजेंद्र शिवाजी खैरनार</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <figcaption className="mt-3.5 text-center">
                    <p className="text-xs font-bold text-[#f7c867] tracking-wide">
                      संस्थापक राज्याध्यक्ष · महाराष्ट्र राज्य
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
                      नोंदणी क्र. {ORG_DETAILS.registrationNo}
                    </p>
                  </figcaption>
                </figure>
              </div>

              {/* Executive Nameplate, Contacts & Glossy Sub-Capsules */}
              <div className="lg:col-span-8 text-center lg:text-left space-y-5">
                <div className="space-y-2">
                  <p
                    itemProp="jobTitle"
                    className="text-xs sm:text-sm font-bold text-[#f7c867] tracking-wide"
                  >
                    {ORG_DETAILS.founderPresident.role} · State President
                  </p>
                  <h1
                    itemProp="name"
                    className="font-serifDevanagari text-3xl sm:text-4xl lg:text-[42px] font-black text-white leading-[1.16] drop-shadow-xs [text-wrap:balance]"
                  >
                    {ORG_DETAILS.founderPresident.name}
                  </h1>
                  <p className="text-sm sm:text-base font-medium text-amber-100/90 tracking-wide">
                    Shri Rajendra Shivaji Khairnar (Rajendra Khairnar)
                  </p>
                  <div
                    itemProp="worksFor"
                    itemScope
                    itemType="https://schema.org/Organization"
                    className="pt-1 text-slate-200"
                  >
                    <p itemProp="name" className="text-base sm:text-lg font-bold text-white">
                      {ORG_DETAILS.name}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                      Maharashtra Rajya Kendrapramukh Va Adhikari Mahasangh · 34 जिल्हे · 350+ तालुके
                    </p>
                  </div>
                </div>

                {/* Glossy Action & Social Capsule Buttons */}
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                  <a
                    href={`tel:+91${ORG_DETAILS.founderPresident.phone}`}
                    itemProp="telephone"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#f8c864] to-[#e09d2c] hover:from-[#ffd47a] hover:to-[#ebaa38] text-[#09243f] font-extrabold text-sm px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_8px_18px_-6px_rgba(239,178,75,0.55)] transition-all whitespace-nowrap tabular-nums mhs-btn-press"
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span>+91 {ORG_DETAILS.founderPresident.phone}</span>
                  </a>
                  <a
                    href={`mailto:${ORG_DETAILS.email}`}
                    itemProp="email"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-white/15 to-white/5 hover:from-white/25 hover:to-white/10 text-white border border-white/25 font-semibold text-sm px-4 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] transition-all whitespace-nowrap mhs-btn-press"
                  >
                    <Mail className="w-4 h-4 text-[#f7c867] shrink-0" />
                    <span className="truncate max-w-[220px] sm:max-w-none">{ORG_DETAILS.email}</span>
                  </a>
                  <a
                    href="https://www.facebook.com/rajendra.khairnar.1690"
                    target="_blank"
                    rel="noopener noreferrer"
                    itemProp="sameAs"
                    title="फेसबुक प्रोफाईल (Facebook Profile)"
                    aria-label="फेसबुक प्रोफाईल"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#2985ff] to-[#1360c7] hover:opacity-95 text-white font-semibold text-sm px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_8px_18px_-6px_rgba(24,119,242,0.5)] transition-all whitespace-nowrap mhs-btn-press"
                  >
                    <FacebookIcon />
                    <span>Facebook</span>
                  </a>
                  <a
                    href="https://www.instagram.com/rajkhairnar1985"
                    target="_blank"
                    rel="noopener noreferrer"
                    itemProp="sameAs"
                    title="इन्स्टाग्राम प्रोफाईल (Instagram Profile)"
                    aria-label="इन्स्टाग्राम प्रोफाईल"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#e1602a] via-[#d32c52] to-[#9e2680] hover:opacity-95 text-white font-semibold text-sm px-3.5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_8px_18px_-6px_rgba(211,44,82,0.5)] transition-all whitespace-nowrap mhs-btn-press"
                  >
                    <InstagramIcon />
                    <span>Instagram</span>
                  </a>
                </div>

                {/* 4 Glossy Hero Highlight Sub-Capsules */}
                <div className="pt-1 grid grid-cols-2 md:grid-cols-4 gap-3 text-left">
                  <div className="rounded-2xl bg-gradient-to-b from-white/[0.13] to-white/[0.04] border border-white/15 px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_22px_-12px_rgba(0,0,0,0.45)]">
                    <div className="w-8 h-0.5 rounded-full bg-gradient-to-r from-[#f7c867] to-amber-300/40 mb-1.5" />
                    <p className="text-base sm:text-lg font-black text-[#f7c867] tabular-nums leading-tight">
                      4 था क्रमांक
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-200 leading-snug mt-1">
                      शिक्षक भरती CET (2008), महाराष्ट्र · 254/300
                    </p>
                  </div>

                  <div className="rounded-2xl bg-gradient-to-b from-white/[0.13] to-white/[0.04] border border-white/15 px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_22px_-12px_rgba(0,0,0,0.45)]">
                    <div className="w-8 h-0.5 rounded-full bg-gradient-to-r from-[#f7c867] to-amber-300/40 mb-1.5" />
                    <p className="text-base sm:text-lg font-black text-[#f7c867] tabular-nums leading-tight">
                      6 वा क्रमांक
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-200 leading-snug mt-1">
                      केंद्रप्रमुख निवड, नाशिक · 162/200
                    </p>
                  </div>

                  <div className="rounded-2xl bg-gradient-to-b from-white/[0.13] to-white/[0.04] border border-white/15 px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_22px_-12px_rgba(0,0,0,0.45)]">
                    <div className="w-8 h-0.5 rounded-full bg-gradient-to-r from-[#f7c867] to-amber-300/40 mb-1.5" />
                    <p className="text-base sm:text-lg font-black text-[#f7c867] leading-tight">
                      NET (JRF)
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-200 leading-snug mt-1">
                      शिक्षणशास्त्र · SET / PET उत्तीर्ण
                    </p>
                  </div>

                  <div className="rounded-2xl bg-gradient-to-b from-white/[0.13] to-white/[0.04] border border-white/15 px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_22px_-12px_rgba(0,0,0,0.45)]">
                    <div className="w-8 h-0.5 rounded-full bg-gradient-to-r from-[#f7c867] to-amber-300/40 mb-1.5" />
                    <p className="text-base sm:text-lg font-black text-[#f7c867] tabular-nums leading-tight">
                      M.Ed. 86.3%
                    </p>
                    <p className="text-[11px] sm:text-xs text-slate-200 leading-snug mt-1">
                      Ph.D. (शिक्षणशास्त्र) Appearing
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="h-0.5 bg-gradient-to-r from-transparent via-[#f6c453]/80 to-transparent" />
        </section>

        {/* Section 2: 3 Glossy Official Identity Mini-Capsules */}
        <section aria-label="अधिकृत ओळख व संपर्क तपशील">
          <dl className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-[24px] bg-gradient-to-b from-white via-[#fcfdff] to-[#f1f6fd] border border-white ring-1 ring-[#c8d8ee] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_26px_-12px_rgba(15,35,66,0.16)] p-5 flex flex-col gap-3 mhs-card-interactive">
              <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-sky-300/60 via-sky-600/80 to-sky-300/60" />
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0e325c] to-[#1a4c87] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(9,36,63,0.4)]">
                  <GraduationCap className="w-5 h-5 text-[#f7c867]" />
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-[#4a627d]">शैक्षणिक व व्यावसायिक पात्रता</dt>
                  <dd className="text-sm sm:text-[15px] font-extrabold text-[#09243f] mt-1 leading-snug">
                    {ORG_DETAILS.founderPresident.education}
                  </dd>
                  <dd className="text-xs text-[#7a5a1b] font-bold mt-1">
                    M.A. English · B.A.
                  </dd>
                </div>
              </div>
            </div>

            <div
              className="rounded-[24px] bg-gradient-to-b from-white via-[#fffdf8] to-[#fbf3e2] border border-white ring-1 ring-[#e6d3ad] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_26px_-12px_rgba(130,85,15,0.16)] p-5 flex flex-col gap-3 mhs-card-interactive"
              itemProp="address"
              itemScope
              itemType="https://schema.org/PostalAddress"
            >
              <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-amber-300/60 via-amber-500/85 to-amber-300/60" />
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#d98718] to-[#a95b09] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(180,95,10,0.4)]">
                  <MapPin className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-[#6c5737]">मुख्य कार्यालय व कार्यक्षेत्र</dt>
                  <dd className="text-sm sm:text-[15px] font-extrabold text-[#09243f] mt-1 leading-snug">
                    <span itemProp="streetAddress">131, पाटणे, ता. मालेगाव</span>, जि.{' '}
                    <span itemProp="addressLocality">नाशिक</span>,{' '}
                    <span itemProp="addressRegion">महाराष्ट्र</span> —{' '}
                    <span itemProp="postalCode" className="tabular-nums">
                      423203
                    </span>
                  </dd>
                  <dd className="text-xs text-[#607184] font-semibold mt-1">
                    कार्यक्षेत्र: महाराष्ट्र राज्य (34 जिल्हे · 350+ तालुके)
                  </dd>
                </div>
              </div>
            </div>

            <div className="rounded-[24px] bg-gradient-to-b from-white via-[#f8fdfb] to-[#eaf6f0] border border-white ring-1 ring-[#bee0cf] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_26px_-12px_rgba(20,90,55,0.16)] p-5 flex flex-col gap-3 mhs-card-interactive">
              <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-emerald-300/60 via-emerald-600/80 to-emerald-300/60" />
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#146c43] to-[#0d4d2f] text-white flex items-center justify-center shrink-0 shadow-[0_6px_14px_-4px_rgba(18,95,58,0.4)]">
                  <Landmark className="w-5 h-5 text-[#f7c867]" />
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-[#35634d]">अधिकृत पद व संघटना</dt>
                  <dd className="text-sm sm:text-[15px] font-extrabold text-[#09243f] mt-1 leading-snug">
                    संस्थापक राज्याध्यक्ष
                  </dd>
                  <dd className="text-xs text-[#4a627d] font-semibold mt-1 leading-snug">
                    {ORG_DETAILS.name}
                  </dd>
                </div>
              </div>
            </div>
          </dl>
        </section>

        {/* Section 3: Glossy Capsule Filter Header + Achievements Showcase */}
        <section aria-labelledby="achievements-heading" className="space-y-6">
          <div className="rounded-[26px] bg-gradient-to-b from-white via-[#fffdfa] to-[#f7f2e8] border border-white ring-1 ring-[#e4d9c3] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_28px_-12px_rgba(9,36,63,0.12)] p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#9a5b13] tracking-wide">
                गुणवत्ता, अभ्यास व प्रशासकीय उत्कृष्टतेचा प्रवास
              </p>
              <h2
                id="achievements-heading"
                className="font-serifDevanagari text-2xl sm:text-3xl font-black text-[#09243f] leading-tight"
              >
                स्पर्धा परीक्षा यश, पात्रता व शैक्षणिक कारकीर्द
              </h2>
            </div>

            {/* Glossy Segmented Capsule Switcher */}
            <div
              role="tablist"
              aria-label="माहिती विभाग निवडा"
              className="flex items-center gap-1.5 p-1.5 bg-[#ebe3d3] rounded-2xl shadow-inner overflow-x-auto no-scrollbar max-w-full"
            >
              {(
                [
                  { id: 'all', label: 'सर्व माहिती' },
                  { id: 'competitive', label: 'स्पर्धा परीक्षा (7)' },
                  { id: 'eligibility', label: 'पात्रता परीक्षा (4)' },
                  { id: 'academic', label: 'शैक्षणिक (9)' },
                ] as const
              ).map((tab) => {
                const isActive = activeSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveSection(tab.id)}
                    className={`whitespace-nowrap shrink-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer mhs-btn-press ${
                      isActive
                        ? 'bg-gradient-to-b from-[#0d3158] to-[#071d36] text-[#f7c867] shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_12px_-3px_rgba(9,36,63,0.45)]'
                        : 'text-[#334e68] hover:text-[#09243f] hover:bg-white/75'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3A: स्पर्धा परीक्षा यश — Crimson & Warm Satin Glossy Outer Capsule */}
          {showCompetitive && (
            <section className="rounded-[28px] sm:rounded-[34px] border border-white ring-1 ring-[#e6c9ba] bg-gradient-to-b from-[#fffdfa] via-[#fdf5ef] to-[#f8e9df] p-3.5 sm:p-5 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_14px_34px_-14px_rgba(122,22,31,0.2)] space-y-4">
              {/* Royal Maroon Glossy Header Strip */}
              <div className="rounded-2xl bg-gradient-to-r from-[#580c14] via-[#841823] to-[#580c14] text-white px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_8px_20px_-8px_rgba(88,12,20,0.5)] border border-[#f0c060]/35">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#f7c867]/25 to-[#c78b20]/15 border border-[#f7c867]/50 flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5 text-[#f7c867]" />
                  </span>
                  <div>
                    <h3 className="font-serifDevanagari text-xl sm:text-2xl font-black tracking-tight leading-tight">
                      स्पर्धा परीक्षा यश
                    </h3>
                    <p className="text-xs text-amber-100/90 mt-0.5">
                      राज्य व जिल्हास्तरीय निवड आणि उल्लेखनीय गुणवत्ता क्रमांक
                    </p>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#f7c867] tabular-nums">
                  एकूण 7 प्रमुख यशस्वी टप्पे
                </span>
              </div>

              {/* Inner Glossy Milestone Capsules */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {COMPETITIVE_ACHIEVEMENTS.map((item, idx) => {
                  const isLead = idx === 0;
                  const ratio =
                    item.score && item.outOf ? Math.round((item.score / item.outOf) * 1000) / 10 : null;
                  return (
                    <div
                      key={item.index}
                      className={`rounded-2xl border border-white p-4 sm:p-5 mhs-card-interactive ${
                        isLead
                          ? 'md:col-span-2 bg-gradient-to-b from-[#ffffff] via-[#fffaf4] to-[#fdf0e3] ring-1 ring-[#dfb495] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_24px_-10px_rgba(139,30,36,0.18)]'
                          : 'bg-gradient-to-b from-white via-[#fffefe] to-[#faf6f2] ring-1 ring-[#e8dcd3] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_6px_16px_-8px_rgba(15,23,42,0.12)] hover:ring-[#d7a48a]'
                      }`}
                    >
                      <div
                        className={`w-12 h-0.5 rounded-full bg-gradient-to-r from-amber-400/60 via-[#8b1e24]/85 to-amber-400/60 mb-3`}
                      />
                      <div className={`flex items-start gap-3.5 ${isLead ? 'sm:items-center' : ''}`}>
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm font-black tabular-nums shrink-0 shadow-xs ${
                            isLead || item.featured
                              ? 'bg-gradient-to-br from-[#8b1e24] to-[#5e1015] text-[#f7c867]'
                              : 'bg-[#f4ece6] text-[#5c2c2f] border border-[#e3d3c8]'
                          }`}
                        >
                          {item.index}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                            <h4
                              className={`font-serifDevanagari font-extrabold text-[#09243f] leading-snug ${
                                isLead ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'
                              }`}
                            >
                              {item.title}
                            </h4>
                            {item.year && (
                              <span className="text-xs font-bold text-[#607184] tabular-nums whitespace-nowrap">
                                {item.year}
                              </span>
                            )}
                          </div>

                          <div
                            className={`${isLead ? 'flex flex-wrap items-baseline gap-x-3 gap-y-0.5' : 'space-y-1'}`}
                          >
                            <p
                              className={`font-extrabold text-[#8b1e24] leading-snug ${
                                isLead ? 'text-base sm:text-lg' : 'text-sm sm:text-[15px]'
                              }`}
                            >
                              {item.highlight}
                            </p>

                            {item.detail && (
                              <p className="text-xs sm:text-sm text-[#486581] tabular-nums leading-relaxed font-semibold">
                                {item.detail}
                              </p>
                            )}
                          </div>

                          {ratio !== null && (
                            <div className="pt-1.5 space-y-1">
                              <div className="h-2 rounded-full bg-[#ecdcd1] overflow-hidden shadow-inner">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#8b1e24] via-[#b43628] to-[#df6b16]"
                                  style={{ width: `${ratio}%` }}
                                />
                              </div>
                              <div className="flex items-center justify-between text-[11px] font-bold text-[#607184] tabular-nums">
                                <span>गुण प्रमाण: {ratio.toFixed(1)}%</span>
                                <span>
                                  {item.score} / {item.outOf}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showCompetitive && (showEligibility || showAcademic) && (
            <OrnamentalDivider viaClass="via-amber-500/65" />
          )}

          {/* 3B: राष्ट्रीय व राज्यस्तरीय पात्रता — Royal Indigo Satin Glossy Capsule */}
          {showEligibility && (
            <section className="rounded-[28px] sm:rounded-[34px] border border-white ring-1 ring-[#cfc6ec] bg-gradient-to-b from-[#fcfbff] via-[#f4f1fc] to-[#eae4f8] p-3.5 sm:p-5 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_14px_34px_-14px_rgba(49,36,125,0.2)] space-y-5">
              {/* Indigo Glossy Header */}
              <div className="rounded-2xl bg-gradient-to-r from-[#1d1552] via-[#342685] to-[#1d1552] text-white px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_8px_20px_-8px_rgba(29,21,82,0.5)] border border-[#f0c060]/35">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#f7c867]/25 to-[#c78b20]/15 border border-[#f7c867]/50 flex items-center justify-center shrink-0">
                    <BadgeCheck className="w-5 h-5 text-[#f7c867]" />
                  </span>
                  <div>
                    <h3 className="font-serifDevanagari text-xl sm:text-2xl font-black tracking-tight leading-tight">
                      राष्ट्रीय व राज्यस्तरीय पात्रता
                    </h3>
                    <p className="text-xs text-indigo-100/90 mt-0.5">
                      NET (JRF), SET / PET, CTET आणि महाराष्ट्र TET कामगिरी
                    </p>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#f7c867]">
                  उच्चस्तरीय शैक्षणिक प्रमाणन
                </span>
              </div>

              {/* NET & SET Glossy Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {NATIONAL_ELIGIBILITY_CARDS.map((card) => (
                  <div
                    key={card.title}
                    className="rounded-2xl bg-gradient-to-b from-white via-[#fcfbff] to-[#f4f1fc] border border-white ring-1 ring-[#d5ccf0] p-5 flex flex-col justify-between gap-3 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_8px_20px_-10px_rgba(49,36,125,0.16)] mhs-card-interactive"
                  >
                    <div className="space-y-1.5">
                      <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-indigo-300/70 via-indigo-600/80 to-indigo-300/70 mb-2.5" />
                      <p className="text-xs font-bold text-[#4c3fa3]">{card.subtitle}</p>
                      <h4 className="font-serifDevanagari text-xl font-black text-[#1d174d]">
                        {card.title}
                      </h4>
                      <p className="text-sm text-[#4a5568] leading-relaxed">{card.note}</p>
                    </div>
                    <div className="pt-3 border-t border-[#e1daf5] flex items-center justify-between">
                      <span className="text-xs font-bold text-[#607184]">निकाल / स्थिती</span>
                      <span className="text-base sm:text-lg font-black text-[#8b1e24]">
                        {card.result}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <OrnamentalDivider viaClass="via-indigo-400/55" className="my-1" />

              {/* CTET & TET Glossy Score Capsules */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {TET_EXAMS.map((exam) => (
                  <div
                    key={exam.name}
                    className="rounded-2xl bg-gradient-to-b from-white via-[#ffffff] to-[#f7f5fc] border border-white ring-1 ring-[#dcd5f0] p-5 space-y-4 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_8px_20px_-10px_rgba(49,36,125,0.14)] mhs-card-interactive"
                  >
                    <div className="border-b border-[#ebe6f7] pb-2.5 flex items-baseline justify-between gap-2">
                      <div>
                        <h4 className="font-serifDevanagari text-lg sm:text-xl font-black text-[#09243f]">
                          {exam.name}
                        </h4>
                        <p className="text-xs font-medium text-[#607184]">{exam.label}</p>
                      </div>
                      <span className="text-xs font-bold text-[#4c3fa3] tabular-nums">
                        2 Papers
                      </span>
                    </div>

                    <div className="space-y-3.5">
                      {exam.papers.map((paper) => {
                        const pct = Math.round((paper.score / paper.total) * 1000) / 10;
                        return (
                          <div key={paper.label} className="space-y-1.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-bold text-[#102a43]">
                                {paper.label}
                              </span>
                              <span className="text-base font-black text-[#8b1e24] tabular-nums">
                                {paper.score} / {paper.total}
                                <span className="ml-1.5 text-xs font-semibold text-[#607184]">
                                  ({pct.toFixed(1)}%)
                                </span>
                              </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-[#e6e0f5] overflow-hidden shadow-inner">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#2c216f] via-[#4a3aa0] to-[#6a58c8]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {showEligibility && showAcademic && (
            <OrnamentalDivider viaClass="via-emerald-500/60" />
          )}

          {/* 3C: शैक्षणिक पात्रता — Emerald Satin Glossy Outer Capsule */}
          {showAcademic && (
            <section className="rounded-[28px] sm:rounded-[34px] border border-white ring-1 ring-[#bfe0cd] bg-gradient-to-b from-[#f8fdfb] via-[#edf8f2] to-[#e0f1e7] p-3.5 sm:p-5 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_14px_34px_-14px_rgba(21,90,55,0.2)] space-y-5">
              {/* Emerald Glossy Header */}
              <div className="rounded-2xl bg-gradient-to-r from-[#0c3c24] via-[#17613c] to-[#0c3c24] text-white px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_8px_20px_-8px_rgba(12,60,36,0.5)] border border-[#f0c060]/35">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-[#f7c867]/25 to-[#c78b20]/15 border border-[#f7c867]/50 flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5 text-[#f7c867]" />
                  </span>
                  <div>
                    <h3 className="font-serifDevanagari text-xl sm:text-2xl font-black tracking-tight leading-tight">
                      शैक्षणिक पात्रता
                    </h3>
                    <p className="text-xs text-emerald-100/90 mt-0.5">
                      संशोधन, शिक्षणशास्त्र, विज्ञान, कला व शालेय स्तरावरील उत्कृष्टता
                    </p>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#f7c867] tabular-nums">
                  9 शैक्षणिक टप्पे
                </span>
              </div>

              {/* Split: Glossy Degree Ledger Capsule (7 cols) + Glossy Quality Chart Capsule (5 cols) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 rounded-2xl bg-gradient-to-b from-white via-[#ffffff] to-[#f7fbf8] border border-white ring-1 ring-[#cce4d6] p-4 sm:p-5 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_8px_20px_-10px_rgba(15,65,40,0.14)] divide-y divide-[#e7f0ea]">
                  {ACADEMIC_QUALIFICATIONS.map((qual, idx) => (
                    <div
                      key={qual.degree}
                      className="py-3 first:pt-1 last:pb-1 flex items-start sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-7 h-7 rounded-lg bg-[#e8f5ee] text-[#155a37] text-xs font-black tabular-nums flex items-center justify-center shrink-0 mt-0.5 sm:mt-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0">
                          <h4 className="font-serifDevanagari text-base sm:text-[17px] font-extrabold text-[#09243f] leading-snug">
                            {qual.degree}
                          </h4>
                          {(qual.institution || qual.year) && (
                            <p className="text-xs sm:text-sm text-[#52606d] leading-snug mt-0.5">
                              {qual.institution && <span>{qual.institution}</span>}
                              {qual.institution && qual.year && (
                                <span aria-hidden="true" className="mx-1.5 text-[#a08d72]">
                                  ·
                                </span>
                              )}
                              {qual.year && (
                                <span className="tabular-nums font-semibold">{qual.year}</span>
                              )}
                            </p>
                          )}
                        </div>
                      </div>

                      <span
                        className={`text-sm sm:text-base font-black tabular-nums whitespace-nowrap shrink-0 ${
                          qual.status === 'appearing' ? 'text-[#155a37]' : 'text-[#9b1c1c]'
                        }`}
                      >
                        {qual.result}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Academic Percentage Chart Glossy Panel */}
                <div className="lg:col-span-5 rounded-2xl bg-gradient-to-b from-white via-[#f9fcfa] to-[#eef7f1] border border-white ring-1 ring-[#cce4d6] p-5 space-y-4 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_8px_20px_-10px_rgba(15,65,40,0.14)]">
                  <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-emerald-300/70 via-emerald-600/80 to-emerald-300/70" />
                  <div className="flex items-center gap-2 border-b border-[#d9eadf] pb-2.5">
                    <BookOpen className="w-4 h-4 text-[#155a37] shrink-0" />
                    <h4 className="font-serifDevanagari text-base sm:text-lg font-black text-[#09243f]">
                      गुणवत्ता टक्केवारी आलेख
                    </h4>
                  </div>

                  <div className="space-y-3">
                    {GRADED_ACADEMIC_BARS.map((item) => (
                      <div key={item.degree} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs sm:text-sm">
                          <span className="font-bold text-[#102a43] truncate">
                            {item.degree}
                            {item.year ? (
                              <span className="text-[11px] font-medium text-[#607184] ml-1 tabular-nums">
                                ({item.year})
                              </span>
                            ) : null}
                          </span>
                          <span className="font-black text-[#155a37] tabular-nums shrink-0">
                            {item.result}
                          </span>
                        </div>
                        <div className="h-2.5 rounded-full bg-[#dcebe1] overflow-hidden shadow-inner">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#145a36] via-[#21824f] to-[#34a368]"
                            style={{ width: `${item.percentage}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[#d9eadf] flex items-center gap-2 text-xs text-[#2f4b3c]">
                    <GraduationCap className="w-4 h-4 text-[#155a37] shrink-0" />
                    <span>
                      सध्या सुरु असलेले उच्च शिक्षण: <strong>Ph.D. (शिक्षणशास्त्र)</strong>
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}
        </section>

        {/* Section 4: Glossy Warm Gold Pull-Quote Capsule (Founder Message) */}
        <section
          aria-labelledby="founder-message-heading"
          className="relative overflow-hidden rounded-[28px] sm:rounded-[34px] bg-gradient-to-b from-[#fffdf8] via-[#fbf3e4] to-[#f4e6cc] border border-white ring-1 ring-[#dfbf85] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_16px_34px_-14px_rgba(140,95,20,0.22)] py-8 sm:py-10 px-5 sm:px-10 text-center"
        >
          <div className="w-16 h-1 rounded-full bg-gradient-to-r from-amber-300/60 via-[#c98b1e] to-amber-300/60 mx-auto mb-4" />
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-[#09243f] to-[#173e6a] text-[#f7c867] shadow-md mb-3">
            <Quote className="w-4 h-4" />
          </div>
          <p
            id="founder-message-heading"
            className="text-xs font-extrabold text-[#8a5d14] tracking-wide mb-3"
          >
            राज्याध्यक्ष यांचा संदेश
          </p>
          <blockquote className="max-w-3xl mx-auto font-serifDevanagari text-lg sm:text-2xl font-bold text-[#09243f] leading-[1.68] [text-wrap:balance]">
            “{ORG_DETAILS.founderPresident.message}”
          </blockquote>
          <p className="mt-4 text-sm font-bold text-[#486581]">
            — {ORG_DETAILS.founderPresident.name}, {ORG_DETAILS.founderPresident.role}
          </p>
        </section>

        {/* Section 5: Bilingual Institutional Biography Glossy Capsule */}
        <section
          aria-labelledby="biography-heading"
          className="rounded-[28px] bg-gradient-to-b from-white via-[#fffdfa] to-[#f8f4ec] border border-white ring-1 ring-[#e2d7c2] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_14px_30px_-14px_rgba(9,36,63,0.14)] p-5 sm:p-8"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <div className="lg:col-span-7 space-y-3.5">
              <div className="flex items-center gap-2 text-[#8a5d14]">
                <Compass className="w-4 h-4 shrink-0" />
                <span className="text-xs font-extrabold tracking-wide">
                  संघटनात्मक नेतृत्व व कार्यपरिचय
                </span>
              </div>
              <h2
                id="biography-heading"
                className="font-serifDevanagari text-xl sm:text-2xl font-black text-[#09243f]"
              >
                प्रशासन, शिक्षण गुणवत्ता आणि संघटन एकजुटीचे नेतृत्व
              </h2>
              <p className="text-sm sm:text-base text-[#334e68] leading-[1.82]">
                <strong className="text-[#09243f]">श्री. राजेंद्र शिवाजी खैरनार</strong> हे{' '}
                <strong className="text-[#09243f]">
                  महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ
                </strong>{' '}
                (नोंदणी क्र. {ORG_DETAILS.registrationNo}) चे संस्थापक राज्याध्यक्ष आहेत.
                प्राथमिक शिक्षण व्यवस्थेचा कणा असणाऱ्या केंद्रप्रमुख व शिक्षण विस्तार अधिकारी
                संवर्गाचे वेतन विसंगती निवारण, पदोन्नती धोरण, सेवा नियमावली सुधारणा आणि शैक्षणिक
                गुणवत्ता वाढीसाठी ते राज्यातील सर्व 34 जिल्ह्यांत प्रभावी नेतृत्व करत आहेत.
              </p>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#fbf8f2] border border-[#eae1cf] p-5 space-y-2.5 shadow-inner">
              <h3 className="text-xs font-extrabold text-[#607184] tracking-wide">
                English Profile Summary
              </h3>
              <p className="text-sm text-[#486581] leading-relaxed">
                <strong className="text-[#09243f]">
                  Shri Rajendra Shivaji Khairnar (Rajendra Khairnar)
                </strong>{' '}
                is the Founder State President (राज्याध्यक्ष) of{' '}
                <strong className="text-[#09243f]">
                  Maharashtra Rajya Kendrapramukh Va Adhikari Mahasangh
                </strong>{' '}
                (Mahasangh), representing Kendrapramukh (Cluster Heads) and Education Extension
                Officers across 34 districts and 350+ talukas of Maharashtra.
              </p>
            </div>
          </div>
        </section>

        {/* Section 6: Glossy Official Social Media & Portal Actions */}
        <section aria-labelledby="social-connect-heading" className="space-y-5">
          <div>
            <p className="text-xs font-extrabold text-[#9a5b13] tracking-wide">
              सोशल मीडिया व संवाद
            </p>
            <h2
              id="social-connect-heading"
              className="font-serifDevanagari text-xl sm:text-2xl font-black text-[#09243f]"
            >
              अधिकृत सोशल मीडिया वरून थेट जोडले जा
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SOCIAL_LINKS.map((social) => (
              <div
                key={social.id}
                className={`rounded-[26px] border border-white ring-1 p-5 flex flex-col gap-3 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_12px_26px_-12px_rgba(15,23,42,0.16)] mhs-card-interactive ${social.capsuleSurface}`}
              >
                <div className={`w-12 h-0.5 rounded-full bg-gradient-to-r ${social.accentBar}`} />
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${social.iconBox}`}
                    >
                      {social.id === 'facebook' ? (
                        <FacebookIcon className="w-6 h-6" />
                      ) : (
                        <InstagramIcon className="w-6 h-6" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-extrabold text-[#09243f] leading-tight">
                        {social.marathiLabel}
                      </h3>
                      <p className="text-xs font-bold text-[#607184] mt-0.5 truncate">
                        {social.name} · {social.handle}
                      </p>
                      <p className="text-xs sm:text-sm text-[#486581] mt-1 leading-snug">
                        {social.description}
                      </p>
                    </div>
                  </div>

                  <a
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl text-white font-bold text-sm px-4 py-2.5 transition-all shrink-0 whitespace-nowrap mhs-btn-press ${social.buttonBg}`}
                  >
                    <span>भेट द्या</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>

          {/* Glossy Bottom Action Capsule */}
          <div className="rounded-[24px] bg-gradient-to-b from-white via-[#fffdfa] to-[#f7f2e8] border border-white ring-1 ring-[#e2d7c2] shadow-[inset_0_1px_0_rgba(255,255,255,1),0_10px_24px_-12px_rgba(9,36,63,0.14)] px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="/leadership"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('leadership');
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#0e325c] to-[#081f3a] hover:from-[#154275] hover:to-[#0c294b] text-white font-bold text-sm px-5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_8px_18px_-6px_rgba(9,36,63,0.4)] transition-all whitespace-nowrap mhs-btn-press"
              >
                <Users className="w-4 h-4 text-[#f7c867]" />
                <span>राज्य कार्यकारिणी पहा</span>
              </a>
              <a
                href="/membership"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('membership');
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#f8c864] to-[#e09d2c] hover:from-[#ffd47a] hover:to-[#ebaa38] text-[#09243f] font-extrabold text-sm px-5 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_8px_18px_-6px_rgba(239,178,75,0.5)] transition-all whitespace-nowrap mhs-btn-press"
              >
                <UserPlus className="w-4 h-4" />
                <span>ऑनलाईन सदस्यत्व नोंदणी</span>
              </a>
            </div>

            <a
              href={`tel:+91${ORG_DETAILS.founderPresident.phone}`}
              className="inline-flex items-center gap-2 text-sm font-extrabold text-[#09243f] hover:text-[#9a5b13] transition-colors whitespace-nowrap tabular-nums"
            >
              <Phone className="w-4 h-4 text-[#b8862b]" />
              <span>थेट संपर्क: +91 {ORG_DETAILS.founderPresident.phone}</span>
            </a>
          </div>
        </section>
      </article>
    </div>
  );
};

export default FounderProfileTab;
