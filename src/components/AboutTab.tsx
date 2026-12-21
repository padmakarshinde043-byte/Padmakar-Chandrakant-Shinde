import React from 'react';
import {
  ShieldCheck,
  Award,
  BookOpen,
  Building2,
  MapPin,
  Phone,
  Mail,
  ArrowRight,
  UserCheck,
  CheckCircle,
  Target,
  Clock,
  Scale,
  GraduationCap,
  Users,
  Megaphone,
  FileText
} from 'lucide-react';
import {
  ORG_DETAILS,
  CORE_PRINCIPLES,
  CORE_DEMANDS,
  ACTION_PLAN,
  MEMBER_BENEFITS
} from '../data/mahasanghData';
import { toEnglishDigits } from '../utils/formatters';

interface AboutTabProps {
  setCurrentTab: (tab: string) => void;
}

export const AboutTab: React.FC<AboutTabProps> = ({ setCurrentTab }) => {
  const CAPSULE_CYCLE = ['mhs-glossy-sky', 'mhs-glossy-amber', 'mhs-glossy-emerald', 'mhs-glossy-indigo'] as const;
  const ACCENT_CYCLE = [
    'from-sky-300/60 via-sky-600/80 to-sky-300/60',
    'from-amber-300/60 via-amber-500/85 to-amber-300/60',
    'from-emerald-300/60 via-emerald-600/80 to-emerald-300/60',
    'from-indigo-300/60 via-indigo-600/80 to-indigo-300/60',
  ] as const;
  const ICON_CYCLE = ['mhs-icon-navy', 'mhs-icon-amber', 'mhs-icon-emerald', 'mhs-icon-indigo'] as const;

  const getBenefitIcon = (iconName: string) => {
    switch (iconName) {
      case 'Scale':
        return <Scale className="w-5 h-5 text-white" />;
      case 'GraduationCap':
        return <GraduationCap className="w-5 h-5 text-white" />;
      case 'Users':
        return <Users className="w-5 h-5 text-white" />;
      case 'Megaphone':
        return <Megaphone className="w-5 h-5 text-white" />;
      case 'FileText':
        return <FileText className="w-5 h-5 text-white" />;
      case 'Award':
        return <Award className="w-5 h-5 text-white" />;
      default:
        return <Target className="w-5 h-5 text-white" />;
    }
  };

  return (
    <div className="bg-[#f3f6fb] pt-1.5 pb-8 text-slate-800">
      {/* Page Header */}
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 mb-2.5">
        <div className="border-b border-slate-200/80 pb-2">
          <h1 className="font-serifDevanagari text-xl sm:text-2xl font-extrabold text-[#0b1e36]">
            आमच्याबद्दल
          </h1>
        </div>
      </div>

      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 space-y-8 sm:space-y-10">
        {/* ========================================================= */}
        {/* भाग १: आमच्याबद्दल (संघटना परिचय, अध्यक्ष संदेश व तत्त्वे) */}
        {/* ========================================================= */}

        {/* Section 1: Legal Registration & Mandate Card */}
        <section className="mhs-glossy-white rounded-[26px] p-5 sm:p-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3">
              <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-amber-300/60 via-amber-500/85 to-amber-300/60" />
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-md text-xs sm:text-sm font-bold">
                <ShieldCheck className="w-4 h-4 text-amber-700" />
                <span>नोंदणीकृत श्रमिक संघ · नोंदणी क्रमांक: {ORG_DETAILS.registrationNo}</span>
              </div>

              <h2 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#0b1e36] leading-tight">
                शिक्षणाच्या मुळाशी काम करणाऱ्या अधिकाऱ्यांचा कायदेशीर व अधिकृत आवाज
              </h2>

              <p className="text-base text-slate-700 leading-relaxed">
                महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघ (नोंदणी क्र. {ORG_DETAILS.registrationNo}) ही राज्यातील सर्व जिल्हा परिषद व स्थानिक स्वराज्य संस्थांच्या प्राथमिक शिक्षण विभागांतर्गत कार्यरत केंद्रप्रमुख आणि शिक्षण विस्तार अधिकाऱ्यांची अभेद्य एकजूट घडवून आणण्यासाठी स्थापन झालेली अधिकृत व शासन नोंदणीकृत श्रमिक संघटना आहे.
              </p>

              <p className="text-base text-slate-700 leading-relaxed">
                गुणवत्तापूर्ण प्राथमिक शिक्षण, न्याय्य सेवाहक्कांचे संरक्षण, पारदर्शक प्रशासकीय कार्यपद्धती आणि अधिकाऱ्यांच्या व्यावसायिक स्वाभिमानाचे जतन करणे ही महासंघाची प्रमुख ध्येये आहेत. शिक्षण धोरणनिर्मिती व अंमलबजावणी प्रक्रियेत केंद्रप्रमुख व विस्तार अधिकाऱ्यांच्या प्रत्यक्ष क्षेत्रीय अनुभवाला योग्य स्थान मिळावे यासाठी महासंघ शासन स्तरावर सातत्याने कार्यरत आहे.
              </p>

              <p className="text-base text-slate-700 leading-relaxed">
                संघटनात्मक कार्य अधिक गतिमान व पारदर्शक ठेवण्यासाठी या अधिकृत वेबसाईटवर ऑनलाईन सदस्यत्व नोंदणी, अर्जाची स्थिती तपासणी, डिजिटल ओळखपत्र (PDF) डाऊनलोड, जिल्हा व तालुका पदाधिकारी निर्देशिका, स्वाक्षरीयुक्त नियुक्ती पत्रे, शासन निर्णय संग्रह, बातम्या, ताज्या घडामोडी व थेट संपर्क अशा संपूर्ण डिजिटल सेवा उपलब्ध करून दिल्या आहेत.
              </p>
            </div>

            <div className="lg:col-span-5 bg-[#0b1e36] text-white p-5 sm:p-7 rounded-xl border border-slate-700 space-y-3 shadow-md">
              <h3 className="font-serifDevanagari text-lg sm:text-xl font-bold text-amber-300 pb-2 border-b border-slate-700">
                महासंघाची मुख्य वैधानिक ध्येये
              </h3>
              <ul className="space-y-3 text-base text-slate-200">
                <li className="flex items-start gap-2.5">
                  <CheckCircle className="w-4 h-4 text-amber-400 shrink-0 mt-1" />
                  <span>केंद्रप्रमुख व विस्तार अधिकाऱ्यांचे प्रलंबित सेवाविषयक प्रश्न सोडवणे.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle className="w-4 h-4 text-amber-400 shrink-0 mt-1" />
                  <span>वेतन विसंगती दूर करून योग्य वेतनश्रेणी व पदोन्नती साध्य करणे.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle className="w-4 h-4 text-amber-400 shrink-0 mt-1" />
                  <span>डिजिटल व तंत्रस्नेही प्रशासनासाठी प्रशिक्षण कार्यशाळा आयोजित करणे.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle className="w-4 h-4 text-amber-400 shrink-0 mt-1" />
                  <span>लोकशाही मूल्यांचा आदर करत एकसंध व पारदर्शक संघटना चालवणे.</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* Section 2: Founder President Message & Authentic Vision */}
        <section className="bg-gradient-to-r from-[#0b1e36] via-[#102a4c] to-[#0b1e36] text-white rounded-2xl p-5 sm:p-8 shadow-lg border-t-4 border-amber-500">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-4 text-center md:text-left space-y-3">
              <div className="inline-block p-1 rounded-full border-4 border-amber-500 bg-white shadow-md">
                <img
                  src="/president.jpg"
                  alt={ORG_DETAILS.founderPresident.name}
                  className="w-32 h-32 sm:w-36 sm:h-36 object-cover object-center rounded-full"
                />
              </div>
              <div>
                <span className="text-amber-400 text-xs sm:text-sm font-semibold uppercase tracking-wider block">
                  {ORG_DETAILS.founderPresident.role}
                </span>
                <h3 className="font-serifDevanagari text-lg sm:text-xl font-bold text-white mt-0.5">
                  {ORG_DETAILS.founderPresident.name}
                </h3>
                <p className="text-sm text-slate-300 font-mono mt-0.5">
                  {ORG_DETAILS.founderPresident.education}
                </p>
              </div>
            </div>

            <div className="md:col-span-8 space-y-3">
              <span className="text-xs sm:text-sm uppercase tracking-widest font-bold text-amber-400">
                अध्यक्षीय विचार व संदेश
              </span>
              <h2 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-white leading-snug">
                "संघटन हीच आपली शक्ती आणि शैक्षणिक गुणवत्ता हीच आपली ओळख."
              </h2>
              <p className="text-base text-slate-200 leading-relaxed">
                महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाची स्थापना ही केवळ एका संवर्गाचे प्रश्न मांडण्यासाठी नसून संपूर्ण प्राथमिक शिक्षण व्यवस्थेचा कणा असलेल्या अधिकाऱ्यांना त्यांचे योग्य स्थान, सन्मान आणि स्वाभिमान मिळवून देण्यासाठी झालेली आहे.
              </p>
              <p className="text-base text-slate-200 leading-relaxed">
                राज्यातील 34 जिल्ह्यांतील प्रत्येक केंद्रप्रमुख आणि विस्तार अधिकाऱ्याने या महासंघाशी जोडले जावे, आपली एकजूट शासन दरबारी दाखवून द्यावी आणि आपल्या न्याय्य हक्कांसाठी एकसंध राहावे, हेच माझे मनःपूर्वक आवाहन आहे.
              </p>
            </div>
          </div>
        </section>

        {/* Section 3: Cadres We Represent */}
        <section className="mhs-glossy-white p-5 sm:p-7 rounded-[26px]">
          <div className="mb-5 pb-3 border-b border-slate-200/70">
            <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-sky-300/60 via-[#0e325c] to-amber-400/70 mb-2" />
            <span className="text-xs sm:text-sm uppercase tracking-widest font-bold text-amber-700">
              संवर्ग व कार्यक्षेत्र
            </span>
            <h3 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#0b1e36]">
              महासंघ कोणत्या अधिकाऱ्यांचे प्रतिनिधित्व करतो?
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-5 rounded-[22px] mhs-glossy-sky mhs-card-interactive">
              <div className="w-10 h-0.5 rounded-full bg-gradient-to-r from-sky-300/60 via-sky-600/80 to-sky-300/60 mb-3" />
              <h4 className="font-serifDevanagari text-lg sm:text-xl font-extrabold text-[#0b1e36] mb-2">
                1. केंद्रप्रमुख
              </h4>
              <p className="text-base text-slate-700 leading-relaxed">
                प्राथमिक शिक्षण व्यवस्थेचा पाया असणाऱ्या केंद्रातील सर्व शाळांचे शैक्षणिक पर्यवेक्षण, अध्यापन गुणवत्ता वृद्धी, विद्यार्थी संपादणूक मूल्यमापन, शिक्षकांना शैक्षणिक मार्गदर्शन आणि शासन योजनांचा प्रत्यक्ष शाळा स्तरावर समन्वय साधणारे प्रमुख क्षेत्रीय अधिकारी. महासंघ त्यांच्या सेवाहक्क, प्रशिक्षण व स्वाभिमानासाठी सदैव कार्यरत आहे.
              </p>
            </div>

            <div className="p-5 rounded-[22px] mhs-glossy-amber mhs-card-interactive">
              <div className="w-10 h-0.5 rounded-full bg-gradient-to-r from-amber-300/60 via-amber-500/85 to-amber-300/60 mb-3" />
              <h4 className="font-serifDevanagari text-lg sm:text-xl font-extrabold text-[#0b1e36] mb-2">
                2. शिक्षण विस्तार अधिकारी
              </h4>
              <p className="text-base text-slate-700 leading-relaxed">
                तालुका व पंचायत समिती स्तरावर शासनाच्या विविध शैक्षणिक योजनांची प्रभावी अंमलबजावणी, केंद्र व शाळा तपासणी, गुणवत्ता नियंत्रण, अहवाल संकलन आणि शैक्षणिक प्रशासनाची महत्त्वपूर्ण धुरा सांभाळणारे जबाबदार पर्यवेक्षकीय अधिकारी. त्यांच्या वेतनश्रेणी, पदोन्नती व सेवाशर्ती सुधारणेसाठी महासंघ कटिबद्ध आहे.
              </p>
            </div>

            <div className="p-5 rounded-[22px] mhs-glossy-emerald mhs-card-interactive">
              <div className="w-10 h-0.5 rounded-full bg-gradient-to-r from-emerald-300/60 via-emerald-600/80 to-emerald-300/60 mb-3" />
              <h4 className="font-serifDevanagari text-lg sm:text-xl font-extrabold text-[#0b1e36] mb-2">
                3. शिक्षण प्रशासकीय व सल्लागार संवर्ग
              </h4>
              <p className="text-base text-slate-700 leading-relaxed">
                शिक्षण विभागातील पर्यवेक्षकीय यंत्रणा अधिक सक्षम, संवेदनशील आणि लोकाभिमुख करण्यासाठी कार्यरत सर्व ज्येष्ठ व अनुभवी अधिकारी, विभागीय समन्वयक, महिला आघाडी प्रतिनिधी तसेच महासंघाचे राज्य सल्लागार मंडळ, कायदेविषयक सल्लागार आणि मार्गदर्शक यांचा एकत्रित समावेश.
              </p>
            </div>
          </div>
        </section>

        {/* Section 4: 4 Core Organizational Principles */}
        <section>
          <div className="mb-5 pb-3 border-b border-slate-200">
            <span className="text-xs sm:text-sm uppercase tracking-widest font-bold text-amber-700">
              कार्यपद्धती
            </span>
            <h3 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#0b1e36]">
              महासंघाची 4 मूलभूत तत्त्वे
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {CORE_PRINCIPLES.map((principle, index) => (
              <div
                key={index}
                className={`${CAPSULE_CYCLE[index % CAPSULE_CYCLE.length]} mhs-card-interactive p-5 rounded-[22px]`}
              >
                <div className={`w-10 h-0.5 rounded-full bg-gradient-to-r ${ACCENT_CYCLE[index % ACCENT_CYCLE.length]} mb-3`} />
                <span className="text-xs sm:text-sm font-mono font-bold text-amber-800 block mb-1">
                  तत्त्व #{index + 1}
                </span>
                <h4 className="font-serifDevanagari text-lg sm:text-xl font-extrabold text-[#0b1e36] mb-2">
                  {principle.title}
                </h4>
                <p className="text-base text-slate-700 leading-relaxed">
                  {principle.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* ========================================================= */}
        {/* भाग २: उद्दिष्टे, प्रलंबित मागण्या व कार्य (कृती आराखडा)    */}
        {/* ========================================================= */}
        <div className="pt-6 border-t-2 border-amber-500/60">
          <div className="mb-6">
            <span className="text-xs sm:text-sm uppercase tracking-widest font-bold text-amber-700">
              ध्येय, उद्दिष्टे व कार्यप्रणाली
            </span>
            <h2 className="font-serifDevanagari text-xl sm:text-2xl font-extrabold text-[#0b1e36] mt-1">
              महासंघाची उद्दिष्टे, प्रलंबित मागण्या व कृती आराखडा
            </h2>
            <p className="text-base text-slate-700 mt-2 max-w-3xl leading-relaxed">
              केंद्रप्रमुख व शिक्षण विस्तार अधिकारी संवर्गाच्या न्याय्य व प्रलंबित मागण्यांची शासन दरबारी कोणतीही तडजोड न करता पूर्तता करणे, प्राथमिक शैक्षणिक प्रशासनाला अधिक सक्षम व आधुनिक बनवणे आणि डिजिटल माध्यमातून प्रत्येक सहकाऱ्यापर्यंत अधिकृत माहिती व सेवा पोहोचवणे.
            </p>
          </div>
        </div>

        {/* Section 5: Major Demands Tracking Cards */}
        <section>
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-amber-700" />
              <h3 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#0b1e36]">
                प्रमुख प्रलंबित मागण्या व शासन पाठपुरावा
              </h3>
            </div>
            <span className="text-xs sm:text-sm text-slate-600 font-medium">
              एकूण: <strong className="font-mono text-[#0b1e36]">{CORE_DEMANDS.length}</strong> प्रमुख मागण्या
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {CORE_DEMANDS.map((demand, idx) => (
              <div
                key={idx}
                className="bg-gradient-to-b from-white to-amber-50/30 p-5 sm:p-6 rounded-2xl border border-amber-300/60 shadow-md hover:shadow-xl hover:border-amber-500 transition-all flex flex-col justify-between group"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs sm:text-sm font-mono font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-md border border-amber-200">
                      मागणी #{idx + 1}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      {demand.status}
                    </span>
                  </div>

                  <h4 className="font-serifDevanagari text-lg sm:text-xl font-bold text-[#0b1e36] leading-snug">
                    {demand.title}
                  </h4>

                  <p className="text-base text-slate-700 mt-2 leading-relaxed">
                    {demand.desc}
                  </p>
                </div>

                <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs sm:text-sm text-slate-600">
                  <span>संवर्ग: केंद्रप्रमुख व विस्तार अधिकारी</span>
                  <span className="text-amber-700 font-semibold">सतत पाठपुरावा सुरू</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 6: Action Plan (वार्षिक कृती आराखडा) */}
        <section className="mhs-glossy-white p-5 sm:p-7 rounded-[26px]">
          <div className="mb-5 pb-3 border-b border-slate-200/70">
            <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-amber-300/60 via-amber-500/85 to-amber-300/60 mb-2" />
            <span className="text-xs sm:text-sm uppercase tracking-widest font-bold text-amber-700">
              टप्प्याटप्प्याने वाटचाल
            </span>
            <h3 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#0b1e36]">
              महासंघाचा वार्षिक कृती आराखडा
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            {ACTION_PLAN.map((plan, idx) => (
              <div
                key={idx}
                className={`${CAPSULE_CYCLE[idx % CAPSULE_CYCLE.length]} mhs-card-interactive p-5 rounded-[22px] flex flex-col justify-between`}
              >
                <div>
                  <div className={`w-10 h-0.5 rounded-full bg-gradient-to-r ${ACCENT_CYCLE[idx % ACCENT_CYCLE.length]} mb-3`} />
                  <span className="text-xs sm:text-sm font-mono font-bold text-amber-800 block mb-1">
                    टप्पा #{plan.step}
                  </span>
                  <h4 className="font-serifDevanagari text-lg sm:text-xl font-extrabold text-[#0b1e36] mb-2">
                    {plan.phase}
                  </h4>
                  <p className="text-base text-slate-700 leading-relaxed mb-3">
                    {plan.desc}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-slate-200/70 flex flex-wrap gap-1.5">
                  {plan.badges.map((b, bIdx) => (
                    <span key={bIdx} className="text-xs sm:text-sm bg-white/85 border border-slate-200/90 text-slate-700 px-2.5 py-0.5 rounded-md font-medium shadow-2xs">
                      {b}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 7: Member Benefits (सदस्यत्वाचे फायदे व संरक्षण) */}
        <section>
          <div className="mb-5 pb-3 border-b border-slate-200">
            <span className="text-xs sm:text-sm uppercase tracking-widest font-bold text-amber-700">
              सभासदांना लाभ
            </span>
            <h3 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#0b1e36]">
              महासंघ सदस्यांना मिळणारे हक्क, डिजिटल सुविधा व संरक्षण
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {MEMBER_BENEFITS.map((benefit, idx) => (
              <div
                key={idx}
                className={`${CAPSULE_CYCLE[idx % CAPSULE_CYCLE.length]} mhs-card-interactive p-5 rounded-[22px]`}
              >
                <div className={`w-10 h-0.5 rounded-full bg-gradient-to-r ${ACCENT_CYCLE[idx % ACCENT_CYCLE.length]} mb-3`} />
                <div className={`w-11 h-11 rounded-2xl ${ICON_CYCLE[idx % ICON_CYCLE.length]} flex items-center justify-center mb-3`}>
                  {getBenefitIcon(benefit.icon)}
                </div>
                <h4 className="font-serifDevanagari text-lg sm:text-xl font-extrabold text-[#0b1e36] mb-1.5">
                  {benefit.title}
                </h4>
                <p className="text-base text-slate-700 leading-relaxed">
                  {benefit.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
