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
  Scale,
  Compass,
  Landmark,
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
    accent: 'indigo',
  },
  {
    title: 'SET / PET (शिक्षणशास्त्र)',
    subtitle: 'राज्यस्तरीय पात्रता परीक्षा',
    result: 'उत्तीर्ण',
    note: 'सहायक प्राध्यापक व पीएच.डी. प्रवेश पात्रता परीक्षा उत्तीर्ण',
    accent: 'indigo',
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
    degree: 'LL.B.',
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
    buttonBg: 'bg-[#1877f2] hover:bg-[#1465c0]',
    cardAccent: 'hover:border-[#1877f2]/50',
    iconBg: 'bg-[#1877f2]/10 text-[#1877f2]',
    description: 'संघटनात्मक उपक्रम, अधिकृत घोषणा आणि सार्वजनिक संवाद.',
  },
  {
    id: 'instagram',
    name: 'Instagram',
    marathiLabel: 'इन्स्टाग्राम प्रोफाईल',
    handle: '@rajkhairnar1985',
    href: 'https://www.instagram.com/rajkhairnar1985',
    buttonBg:
      'bg-gradient-to-r from-[#d65d28] via-[#c62d55] to-[#9b2c7e] hover:opacity-95',
    cardAccent: 'hover:border-[#c62d55]/50',
    iconBg: 'bg-[#c62d55]/10 text-[#b4254a]',
    description: 'छायाचित्र संग्रह, भेटीगाठी, कार्यशाळा व प्रेरणादायी क्षणचित्रे.',
  },
] as const;

const OrnamentalDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`flex items-center justify-center gap-3 select-none ${className}`}
    aria-hidden="true"
  >
    <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#d4b886]" />
    <span className="w-1.5 h-1.5 rotate-45 bg-[#b8862b]" />
    <span className="w-1 h-1 rounded-full bg-[#09243f]/50" />
    <span className="w-1.5 h-1.5 rotate-45 bg-[#b8862b]" />
    <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#d4b886]" />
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
    <div className="bg-[#fbf8f2] min-h-[75vh] pt-2 pb-12 px-3 sm:px-6 text-[#102a43]">
      <article
        itemScope
        itemType="https://schema.org/Person"
        className="max-w-[1160px] mx-auto space-y-8 sm:space-y-10"
      >
        {/* Top Editorial Masthead Bar */}
        <div className="border-b border-[#e2d7c5] pb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#607184]">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="inline-flex items-center gap-1.5 font-semibold text-[#09243f] hover:text-[#b45309] transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>मुख्यपृष्ठ</span>
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => navigate('about')}
              className="hover:text-[#09243f] transition-colors cursor-pointer whitespace-nowrap"
            >
              आमच्याबद्दल
            </button>
            <span aria-hidden="true">/</span>
            <span className="font-bold text-[#09243f]">संस्थापक</span>
          </div>
          <p className="text-xs font-semibold text-[#7a5a1b] tracking-wide">
            संस्थापक राज्याध्यक्ष अधिकृत परिचय
          </p>
        </div>

        {/* Section 1: Institutional Executive Portrait Hero */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#071b31] via-[#0c2b4f] to-[#133b6a] text-white border border-[#c99b3b]/45 shadow-xl">
          {/* Subtle architectural top & bottom gold hairline rules */}
          <div className="h-1 bg-gradient-to-r from-transparent via-[#efb24b] to-transparent opacity-90" />

          <div className="p-5 sm:p-8 lg:p-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-9 items-center">
              {/* Portrait Column */}
              <div className="lg:col-span-4 flex flex-col items-center">
                <figure className="relative w-full max-w-[260px] sm:max-w-[290px]">
                  <div className="p-2 rounded-2xl bg-gradient-to-b from-[#efb24b]/90 via-[#b8862b]/70 to-[#7f5915]/80 shadow-2xl">
                    <div className="rounded-xl overflow-hidden bg-[#0e2644] aspect-[4/4.5] flex items-center justify-center">
                      {!photoFailed ? (
                        <picture className="w-full h-full">
                          <source srcSet="/president.webp" type="image/webp" />
                          <img
                            src="/president.jpg"
                            alt="श्री. राजेंद्र शिवाजी खैरनार (Rajendra Khairnar) — राज्याध्यक्ष, महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ"
                            title="श्री. राजेंद्र शिवाजी खैरनार (Rajendra Khairnar) — राज्याध्यक्ष, महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ"
                            itemProp="image"
                            width="290"
                            height="326"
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
                  <figcaption className="mt-3 text-center">
                    <p className="text-xs font-semibold text-[#efb24b] tracking-wide">
                      संस्थापक राज्याध्यक्ष · महाराष्ट्र राज्य
                    </p>
                    <p className="text-[11px] text-slate-300 mt-0.5 tabular-nums">
                      नोंदणी क्र. {ORG_DETAILS.registrationNo}
                    </p>
                  </figcaption>
                </figure>
              </div>

              {/* Identity & Key Highlights Column */}
              <div className="lg:col-span-8 text-center lg:text-left space-y-4">
                <div className="space-y-2">
                  <p
                    itemProp="jobTitle"
                    className="text-xs sm:text-sm font-bold text-[#efb24b] tracking-wide"
                  >
                    {ORG_DETAILS.founderPresident.role} · State President
                  </p>
                  <h1
                    itemProp="name"
                    className="font-serifDevanagari text-3xl sm:text-4xl lg:text-[42px] font-black text-white leading-[1.18] [text-wrap:balance]"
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

                {/* Primary Contact & Social Row */}
                <div className="pt-1 flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                  <a
                    href={`tel:+91${ORG_DETAILS.founderPresident.phone}`}
                    itemProp="telephone"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#efb24b] hover:bg-[#f5be5f] text-[#09243f] font-extrabold text-sm px-4 py-2.5 shadow-sm transition-colors whitespace-nowrap tabular-nums"
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span>+91 {ORG_DETAILS.founderPresident.phone}</span>
                  </a>
                  <a
                    href={`mailto:${ORG_DETAILS.email}`}
                    itemProp="email"
                    className="inline-flex items-center gap-2 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/25 font-semibold text-sm px-4 py-2.5 transition-colors whitespace-nowrap"
                  >
                    <Mail className="w-4 h-4 text-[#efb24b] shrink-0" />
                    <span className="truncate max-w-[220px] sm:max-w-none">{ORG_DETAILS.email}</span>
                  </a>
                  <a
                    href="https://www.facebook.com/rajendra.khairnar.1690"
                    target="_blank"
                    rel="noopener noreferrer"
                    itemProp="sameAs"
                    title="फेसबुक प्रोफाईल (Facebook Profile)"
                    aria-label="फेसबुक प्रोफाईल"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#1877f2] hover:bg-[#1465c0] text-white font-semibold text-sm px-3.5 py-2.5 transition-colors whitespace-nowrap"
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
                    className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-[#d65d28] via-[#c62d55] to-[#9b2c7e] hover:opacity-95 text-white font-semibold text-sm px-3.5 py-2.5 transition-opacity whitespace-nowrap"
                  >
                    <InstagramIcon />
                    <span>Instagram</span>
                  </a>
                </div>

                {/* 4 Verified Career & Academic Highlights Strip */}
                <div className="mt-4 pt-5 border-t border-white/15 grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-5 text-left">
                  <div className="space-y-0.5">
                    <p className="text-lg sm:text-xl font-black text-[#efb24b] tabular-nums leading-tight">
                      4 था क्रमांक
                    </p>
                    <p className="text-xs text-slate-200 leading-snug">
                      शिक्षक भरती CET (2008), महाराष्ट्र · 254/300
                    </p>
                  </div>
                  <div className="space-y-0.5 md:border-l md:border-white/15 md:pl-4">
                    <p className="text-lg sm:text-xl font-black text-[#efb24b] tabular-nums leading-tight">
                      6 वा क्रमांक
                    </p>
                    <p className="text-xs text-slate-200 leading-snug">
                      केंद्रप्रमुख निवड, नाशिक · 162/200
                    </p>
                  </div>
                  <div className="space-y-0.5 md:border-l md:border-white/15 md:pl-4">
                    <p className="text-lg sm:text-xl font-black text-[#efb24b] leading-tight">
                      NET (JRF)
                    </p>
                    <p className="text-xs text-slate-200 leading-snug">
                      शिक्षणशास्त्र · SET / PET उत्तीर्ण
                    </p>
                  </div>
                  <div className="space-y-0.5 md:border-l md:border-white/15 md:pl-4">
                    <p className="text-lg sm:text-xl font-black text-[#efb24b] tabular-nums leading-tight">
                      M.Ed. 86.3%
                    </p>
                    <p className="text-xs text-slate-200 leading-snug">
                      Ph.D. (शिक्षणशास्त्र) व LL.B. Appearing
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="h-0.5 bg-gradient-to-r from-transparent via-[#efb24b]/80 to-transparent" />
        </section>

        {/* Section 2: Official Identity Definition Strip */}
        <section
          aria-label="अधिकृत ओळख व संपर्क तपशील"
          className="bg-white rounded-2xl border border-[#e5dccb] shadow-xs overflow-hidden"
        >
          <dl className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#ebe3d5]">
            <div className="p-5 sm:p-6 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-[#09243f]/10 text-[#09243f] flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-bold text-[#607184]">
                  शैक्षणिक व व्यावसायिक पात्रता
                </dt>
                <dd className="text-sm sm:text-[15px] font-bold text-[#09243f] mt-1 leading-snug">
                  {ORG_DETAILS.founderPresident.education}
                </dd>
                <dd className="text-xs text-[#7a5a1b] font-semibold mt-1">
                  LL.B. (Appearing) · M.A. English · B.A.
                </dd>
              </div>
            </div>

            <div
              className="p-5 sm:p-6 flex items-start gap-3.5"
              itemProp="address"
              itemScope
              itemType="https://schema.org/PostalAddress"
            >
              <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-bold text-[#607184]">
                  मुख्य कार्यालय व कार्यक्षेत्र
                </dt>
                <dd className="text-sm sm:text-[15px] font-bold text-[#09243f] mt-1 leading-snug">
                  <span itemProp="streetAddress">131, पाटणे, ता. मालेगाव</span>, जि.{' '}
                  <span itemProp="addressLocality">नाशिक</span>,{' '}
                  <span itemProp="addressRegion">महाराष्ट्र</span> —{' '}
                  <span itemProp="postalCode" className="tabular-nums">
                    423203
                  </span>
                </dd>
                <dd className="text-xs text-[#607184] mt-1">
                  कार्यक्षेत्र: महाराष्ट्र राज्य (34 जिल्हे · 350+ तालुके)
                </dd>
              </div>
            </div>

            <div className="p-5 sm:p-6 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-800 flex items-center justify-center shrink-0">
                <Landmark className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-bold text-[#607184]">
                  अधिकृत पद व संघटना
                </dt>
                <dd className="text-sm sm:text-[15px] font-bold text-[#09243f] mt-1 leading-snug">
                  संस्थापक राज्याध्यक्ष
                </dd>
                <dd className="text-xs text-[#607184] mt-1 leading-snug">
                  {ORG_DETAILS.name}
                </dd>
              </div>
            </div>
          </dl>
        </section>

        {/* Section 3: Interactive Achievements & Credentials Showcase */}
        <section aria-labelledby="achievements-heading" className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#e2d7c5] pb-4">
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

            {/* Interactive Filter Tabs */}
            <div
              role="tablist"
              aria-label="माहिती विभाग निवडा"
              className="flex items-center gap-1 p-1 bg-[#efe8da] rounded-xl overflow-x-auto no-scrollbar max-w-full"
            >
              {(
                [
                  { id: 'all', label: 'सर्व माहिती' },
                  { id: 'competitive', label: 'स्पर्धा परीक्षा (7)' },
                  { id: 'eligibility', label: 'पात्रता परीक्षा (4)' },
                  { id: 'academic', label: 'शैक्षणिक (10)' },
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
                    className={`whitespace-nowrap shrink-0 px-3 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#09243f] text-white shadow-xs'
                        : 'text-[#334e68] hover:text-[#09243f] hover:bg-white/60'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3A: स्पर्धा परीक्षा यश (Image 1 Data) */}
          {showCompetitive && (
            <div className="bg-white rounded-2xl border border-[#e5dccb] shadow-xs overflow-hidden">
              <div className="bg-gradient-to-r from-[#5a0d14] via-[#7c161f] to-[#5a0d14] text-white px-5 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#efb24b]/60">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#efb24b]/15 border border-[#efb24b]/45 flex items-center justify-center shrink-0">
                    <Trophy className="w-5 h-5 text-[#efb24b]" />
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
                <span className="text-xs font-bold text-[#efb24b] tabular-nums">
                  एकूण 7 प्रमुख यशस्वी टप्पे
                </span>
              </div>

              <div className="p-5 sm:p-7">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {COMPETITIVE_ACHIEVEMENTS.map((item, idx) => {
                    const isLead = idx === 0;
                    const ratio =
                      item.score && item.outOf ? Math.round((item.score / item.outOf) * 1000) / 10 : null;
                    return (
                      <div
                        key={item.index}
                        className={`rounded-xl p-4 sm:p-5 border transition-colors ${
                          isLead
                            ? 'md:col-span-2 bg-gradient-to-r from-[#fdf5ed] via-[#fdf9f4] to-[#fdf5ed] border-[#dfb79a]'
                            : item.featured
                              ? 'bg-[#fdf6f1] border-[#e2c0aa]'
                              : 'bg-[#fcfaf6] border-[#eae2d3]'
                        }`}
                      >
                        <div className={`flex items-start gap-3.5 ${isLead ? 'sm:items-center' : ''}`}>
                          <span
                            className={`text-sm sm:text-base font-black tabular-nums leading-none pt-1 shrink-0 ${
                              isLead ? 'text-[#8b1e24] text-lg sm:text-xl pt-0' : item.featured ? 'text-[#8b1e24]' : 'text-[#607184]'
                            }`}
                          >
                            {item.index}.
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
                                <span className="text-xs font-semibold text-[#607184] tabular-nums whitespace-nowrap">
                                  {item.year}
                                </span>
                              )}
                            </div>

                            <div className={`${isLead ? 'flex flex-wrap items-baseline gap-x-3 gap-y-0.5' : 'space-y-1'}`}>
                              <p
                                className={`font-extrabold text-[#8b1e24] leading-snug ${
                                  isLead ? 'text-base sm:text-lg' : 'text-sm sm:text-[15px]'
                                }`}
                              >
                                {item.highlight}
                              </p>

                              {item.detail && (
                                <p className="text-xs sm:text-sm text-[#486581] tabular-nums leading-relaxed font-medium">
                                  {item.detail}
                                </p>
                              )}
                            </div>

                            {ratio !== null && (
                              <div className="pt-1.5 space-y-1">
                                <div className="h-2 rounded-full bg-[#e9ddd0] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-[#8b1e24] to-[#c9621d]"
                                    style={{ width: `${ratio}%` }}
                                  />
                                </div>
                                <div className="flex items-center justify-between text-[11px] font-semibold text-[#607184] tabular-nums">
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
              </div>
            </div>
          )}

          {/* 3B: राष्ट्रीय व राज्यस्तरीय पात्रता (Image 3 Data) */}
          {showEligibility && (
            <div className="bg-white rounded-2xl border border-[#e5dccb] shadow-xs overflow-hidden">
              <div className="bg-gradient-to-r from-[#1f1654] via-[#31247d] to-[#1f1654] text-white px-5 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#efb24b]/60">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#efb24b]/15 border border-[#efb24b]/45 flex items-center justify-center shrink-0">
                    <BadgeCheck className="w-5 h-5 text-[#efb24b]" />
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
                <span className="text-xs font-bold text-[#efb24b]">
                  उच्चस्तरीय शैक्षणिक प्रमाणन
                </span>
              </div>

              <div className="p-5 sm:p-7 space-y-6">
                {/* NET & SET Highlight Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {NATIONAL_ELIGIBILITY_CARDS.map((card) => (
                    <div
                      key={card.title}
                      className="rounded-xl bg-[#f5f3ff] border border-[#dad3f5] p-5 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <p className="text-xs font-semibold text-[#4c3fa3]">{card.subtitle}</p>
                        <h4 className="font-serifDevanagari text-xl font-black text-[#1d174d]">
                          {card.title}
                        </h4>
                        <p className="text-sm text-[#4a5568] leading-relaxed">{card.note}</p>
                      </div>
                      <div className="pt-3 border-t border-[#ded8f5] flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#607184]">निकाल / स्थिती</span>
                        <span className="text-base sm:text-lg font-black text-[#8b1e24]">
                          {card.result}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <OrnamentalDivider />

                {/* CTET & TET Score Ledgers with Exact Proportional Bars */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  {TET_EXAMS.map((exam) => (
                    <div
                      key={exam.name}
                      className="rounded-xl bg-[#fcfaf6] border border-[#e6decb] p-5 space-y-4"
                    >
                      <div className="border-b border-[#ebe3d5] pb-2.5">
                        <h4 className="font-serifDevanagari text-lg sm:text-xl font-black text-[#09243f]">
                          {exam.name}
                        </h4>
                        <p className="text-xs text-[#607184]">{exam.label}</p>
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
                              <div className="h-2.5 rounded-full bg-[#e6e0f5] overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-gradient-to-r from-[#2c216f] to-[#5a4bb5]"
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
              </div>
            </div>
          )}

          {/* 3C: शैक्षणिक पात्रता (Image 2 Data) */}
          {showAcademic && (
            <div className="bg-white rounded-2xl border border-[#e5dccb] shadow-xs overflow-hidden">
              <div className="bg-gradient-to-r from-[#0e3f27] via-[#155a37] to-[#0e3f27] text-white px-5 sm:px-7 py-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#efb24b]/60">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#efb24b]/15 border border-[#efb24b]/45 flex items-center justify-center shrink-0">
                    <GraduationCap className="w-5 h-5 text-[#efb24b]" />
                  </span>
                  <div>
                    <h3 className="font-serifDevanagari text-xl sm:text-2xl font-black tracking-tight leading-tight">
                      शैक्षणिक पात्रता
                    </h3>
                    <p className="text-xs text-emerald-100/90 mt-0.5">
                      संशोधन, विधी, शिक्षणशास्त्र, विज्ञान, कला व शालेय स्तरावरील उत्कृष्टता
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#efb24b] tabular-nums">
                  10 शैक्षणिक टप्पे
                </span>
              </div>

              <div className="p-5 sm:p-7 space-y-7">
                {/* Split: Ledger Table (Left 7 cols) + Percentage Profile Chart (Right 5 cols) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                  {/* Degree Accession Ledger */}
                  <div className="lg:col-span-7 divide-y divide-[#ebe3d5] border-t border-b border-[#ebe3d5]">
                    {ACADEMIC_QUALIFICATIONS.map((qual, idx) => (
                      <div
                        key={qual.degree}
                        className="py-3.5 flex items-start sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="text-xs font-bold text-[#155a37] tabular-nums w-6 pt-1 sm:pt-0 shrink-0">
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
                                  <span className="tabular-nums font-medium">{qual.year}</span>
                                )}
                              </p>
                            )}
                          </div>
                        </div>

                        <span
                          className={`text-sm sm:text-base font-black tabular-nums whitespace-nowrap shrink-0 ${
                            qual.status === 'appearing'
                              ? 'text-[#155a37]'
                              : 'text-[#9b1c1c]'
                          }`}
                        >
                          {qual.result}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Academic Quality Visual Strip */}
                  <div className="lg:col-span-5 rounded-xl bg-[#f4f8f5] border border-[#d6e4da] p-5 space-y-4">
                    <div className="flex items-center gap-2 border-b border-[#d6e4da] pb-2.5">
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
                          <div className="h-2 rounded-full bg-[#dce8df] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#155a37] to-[#2e8b57]"
                              style={{ width: `${item.percentage}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-3 border-t border-[#d6e4da] flex items-center gap-2 text-xs text-[#3b5244]">
                      <Scale className="w-4 h-4 text-[#155a37] shrink-0" />
                      <span>
                        सध्या सुरु असलेले उच्च शिक्षण: <strong>Ph.D. (शिक्षणशास्त्र)</strong> व{' '}
                        <strong>LL.B.</strong>
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Section 4: Editorial Pull Quote (Founder Message) */}
        <section
          aria-labelledby="founder-message-heading"
          className="bg-[#f6efe2] border-y-2 border-[#d4b06a] py-8 sm:py-10 px-5 sm:px-10 text-center rounded-xl"
        >
          <p
            id="founder-message-heading"
            className="text-xs font-bold text-[#8a5d14] tracking-wide mb-3"
          >
            राज्याध्यक्ष यांचा संदेश
          </p>
          <blockquote className="max-w-3xl mx-auto font-serifDevanagari text-lg sm:text-2xl font-bold text-[#09243f] leading-[1.65] [text-wrap:balance]">
            “{ORG_DETAILS.founderPresident.message}”
          </blockquote>
          <p className="mt-4 text-sm font-bold text-[#486581]">
            — {ORG_DETAILS.founderPresident.name}, {ORG_DETAILS.founderPresident.role}
          </p>
        </section>

        {/* Section 5: Bilingual Institutional Biography */}
        <section
          aria-labelledby="biography-heading"
          className="bg-white rounded-2xl border border-[#e5dccb] shadow-xs p-5 sm:p-8"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <div className="lg:col-span-7 space-y-3.5">
              <div className="flex items-center gap-2 text-[#8a5d14]">
                <Compass className="w-4 h-4 shrink-0" />
                <span className="text-xs font-bold tracking-wide">संघटनात्मक नेतृत्व व कार्यपरिचय</span>
              </div>
              <h2
                id="biography-heading"
                className="font-serifDevanagari text-xl sm:text-2xl font-black text-[#09243f]"
              >
                प्रशासन, शिक्षण गुणवत्ता आणि संघटन एकजुटीचे नेतृत्व
              </h2>
              <p className="text-sm sm:text-base text-[#334e68] leading-[1.8]">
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

            <div className="lg:col-span-5 pt-4 lg:pt-8 border-t lg:border-t-0 lg:border-l border-[#ebe3d5] lg:pl-7 space-y-2.5">
              <h3 className="text-xs font-bold text-[#607184] tracking-wide">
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

        {/* Section 6: Official Social Media & Direct Connect */}
        <section aria-labelledby="social-connect-heading" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#9a5b13] tracking-wide">सोशल मीडिया व संवाद</p>
              <h2
                id="social-connect-heading"
                className="font-serifDevanagari text-xl sm:text-2xl font-black text-[#09243f]"
              >
                अधिकृत सोशल मीडिया वरून थेट जोडले जा
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SOCIAL_LINKS.map((social) => (
              <div
                key={social.id}
                className={`bg-white rounded-2xl border border-[#e5dccb] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${social.cardAccent}`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${social.iconBg}`}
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
                    <p className="text-xs font-semibold text-[#607184] mt-0.5 truncate">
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
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg text-white font-bold text-sm px-4 py-2.5 shadow-xs transition-all shrink-0 whitespace-nowrap ${social.buttonBg}`}
                >
                  <span>भेट द्या</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            ))}
          </div>

          {/* Portal Action Links */}
          <div className="pt-4 border-t border-[#e2d7c5] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="/leadership"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('leadership');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#09243f] hover:bg-[#13325b] text-white font-bold text-sm px-5 py-2.5 transition-colors whitespace-nowrap"
              >
                <Users className="w-4 h-4 text-[#efb24b]" />
                <span>राज्य कार्यकारिणी पहा</span>
              </a>
              <a
                href="/membership"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('membership');
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#efb24b] hover:bg-[#f5be5f] text-[#09243f] font-extrabold text-sm px-5 py-2.5 transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" />
                <span>ऑनलाईन सदस्यत्व नोंदणी</span>
              </a>
            </div>

            <a
              href={`tel:+91${ORG_DETAILS.founderPresident.phone}`}
              className="inline-flex items-center gap-2 text-sm font-bold text-[#09243f] hover:text-[#9a5b13] transition-colors whitespace-nowrap tabular-nums"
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
