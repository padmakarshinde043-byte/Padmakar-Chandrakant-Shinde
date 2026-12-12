import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpenCheck,
  CheckCircle2,
  Home,
  LogIn,
  LogOut,
  Settings2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  getKendraSetupStorageKey,
  MemberPortalProfile,
} from '../utils/memberAuth';
import { KendraSetupProfile, sanitizeSchoolsList } from '../utils/kendraDiary';
import { KendraSetupForm } from './KendraSetupForm';
import { KendraDainandiniForm } from './KendraDainandiniForm';
import { toEnglishDigits } from '../utils/formatters';

interface KendraPortalTabProps {
  member: MemberPortalProfile | null;
  onOpenLoginModal: () => void;
  onLogout: () => Promise<void>;
  onGoHome: () => void;
}

type PortalViewMode = 'hub' | 'setup' | 'dainandini';

function readStoredSetup(phone: string): KendraSetupProfile | null {
  if (typeof window === 'undefined' || !phone) return null;
  try {
    const raw = window.localStorage.getItem(getKendraSetupStorageKey(phone));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as KendraSetupProfile;
    if (!parsed || typeof parsed !== 'object' || !parsed.kendraName) return null;
    return {
      ...parsed,
      schools: sanitizeSchoolsList(parsed.schools || []),
    };
  } catch {
    return null;
  }
}

export const KendraPortalTab: React.FC<KendraPortalTabProps> = ({
  member,
  onOpenLoginModal,
  onLogout,
  onGoHome,
}) => {
  const [setup, setSetup] = useState<KendraSetupProfile | null>(() =>
    member ? readStoredSetup(member.phone) : null
  );
  const [viewMode, setViewMode] = useState<PortalViewMode>('hub');

  useEffect(() => {
    if (!member) {
      setSetup(null);
      setViewMode('hub');
      return;
    }
    const loaded = readStoredSetup(member.phone);
    setSetup(loaded);
  }, [member?.phone]);

  const handleOpenDainandini = () => {
    if (!setup || setup.schools.length === 0) {
      setViewMode('setup');
    } else {
      setViewMode('dainandini');
    }
  };

  const handleSaveSetup = (nextSetup: KendraSetupProfile) => {
    if (member && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          getKendraSetupStorageKey(member.phone),
          JSON.stringify(nextSetup)
        );
      } catch {
        // Ignore storage quota warnings
      }
    }
    setSetup(nextSetup);
    setViewMode('dainandini');
  };

  if (!member) {
    return (
      <div className="min-h-screen bg-[#fbf8f2] flex flex-col items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#153160]/10 text-[#153160] flex items-center justify-center">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h1 className="font-serifDevanagari text-2xl font-extrabold text-[#0b1e36]">
            केंद्रप्रमुख सुविधा केंद्र
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            हे अधिकृत दालन फक्त महासंघाच्या सदस्यांसाठी राखीव आहे. पुढे जाण्यासाठी कृपया आपल्या नोंदणीकृत मोबाईल क्रमांकाने व 4 अंकी पिनने लॉगिन करा.
          </p>
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={onOpenLoginModal}
              className="w-full py-3 px-4 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>महासंघ सदस्य लॉगिन करा</span>
            </button>
            <button
              type="button"
              onClick={onGoHome}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Home className="w-4 h-4" />
              <span>मुख्य पानावर जा</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="kendra-portal-root min-h-screen bg-slate-100 text-slate-900">
      {/* Top Portal Navigation Bar (.no-print) */}
      <header className="no-print bg-gradient-to-r from-[#0b1e36] via-[#153160] to-[#0b1e36] text-white border-b-4 border-amber-500 shadow-md">
        <div className="max-w-[1260px] mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onGoHome}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Home className="w-4 h-4 text-amber-300" />
              <span>मुख्य पान</span>
            </button>
            <div>
              <h1 className="font-serifDevanagari text-lg sm:text-xl font-extrabold leading-tight">
                केंद्रप्रमुख सुविधा केंद्र
              </h1>
              <p className="text-[11px] sm:text-xs text-amber-200/90 font-semibold">
                {member.salutation} {member.fullName}
                {member.memberNumber ? ` · सदस्य क्र.: ${member.memberNumber}` : ''}
                {member.district ? ` · ${member.district}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {viewMode !== 'hub' && (
              <button
                type="button"
                onClick={() => setViewMode('hub')}
                className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>सुविधा केंद्र</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>लॉगआउट</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1260px] mx-auto px-3 sm:px-6 py-5 sm:py-7">
        {viewMode === 'hub' && (
          <div className="no-print space-y-6">
            {/* Member Summary Banner */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-extrabold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>सदस्य पडताळणी पूर्ण</span>
                </span>
                <h2 className="font-serifDevanagari text-xl sm:text-2xl font-extrabold text-[#0b1e36]">
                  स्वागत आहे, {member.salutation} {member.fullName}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 font-medium">
                  मोबाईल: <span className="font-mono font-bold">{toEnglishDigits(member.phone)}</span>
                  {member.centerName ? ` · केंद्र: ${member.centerName}` : ''}
                  {member.taluka ? ` · तालुका: ${member.taluka}` : ''}
                  {member.district ? ` · जिल्हा: ${member.district}` : ''}
                </p>
              </div>

              {setup && (
                <button
                  type="button"
                  onClick={() => setViewMode('setup')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Settings2 className="w-4 h-4 text-[#0369a1]" />
                  <span>केंद्र व शाळा यादी संपादित करा ({setup.schools.length})</span>
                </button>
              )}
            </div>

            {/* Facilities Grid — First Facility: केंद्रप्रमुख दैनंदिनी */}
            <div>
              <h3 className="font-serifDevanagari text-lg font-extrabold text-[#0b1e36] mb-3">
                केंद्रप्रमुख सुविधा केंद्र — उपलब्ध सेवा
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Facility 1: केंद्रप्रमुख दैनंदिनी */}
                <div className="bg-white rounded-2xl border-2 border-[#0369a1]/40 hover:border-[#0369a1] shadow-md p-5 sm:p-6 flex flex-col justify-between transition-all">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="w-12 h-12 rounded-xl bg-sky-100 text-[#0369a1] flex items-center justify-center">
                        <BookOpenCheck className="w-6 h-6" />
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                        पहिली सुविधा
                      </span>
                    </div>

                    <div>
                      <h4 className="font-serifDevanagari text-xl font-extrabold text-[#0b1e36]">
                        केंद्रप्रमुख दैनंदिनी
                      </h4>
                      <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                        समूह साधन केंद्र समन्वयक मासिक दैनंदिनी — नियोजित शाळा भेटी व प्रत्यक्ष शाळा भेटी स्वतंत्र टॅब, रविवार सुट्टी वगळून स्वयंचलित शाळा वितरण, Excel निर्यात आणि अचूक 4 पानांची Black & White A4 PDF डाउनलोड सुविधा.
                      </p>
                    </div>

                    {setup ? (
                      <div className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        ✓ केंद्र ({setup.kendraName}) व {setup.schools.length} शाळा नोंदवलेल्या आहेत.
                      </div>
                    ) : (
                      <div className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        प्रथम वापरापूर्वी आपले केंद्र व सर्व शाळांची नावे एकदाच नोंदवा.
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenDainandini}
                    className="mt-5 w-full py-3 px-4 rounded-xl bg-[#0369a1] hover:bg-[#075985] text-white font-extrabold text-sm sm:text-base cursor-pointer shadow-sm transition-colors"
                  >
                    {setup ? 'केंद्रप्रमुख दैनंदिनी उघडा →' : 'प्रारंभिक नोंदणी करून दैनंदिनी सुरू करा →'}
                  </button>
                </div>

                {/* Future placeholder card */}
                <div className="bg-slate-50 rounded-2xl border border-dashed border-slate-300 p-5 sm:p-6 flex flex-col justify-center items-start text-slate-500 space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-slate-200/70 text-slate-500 flex items-center justify-center">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <h4 className="font-serifDevanagari text-base font-bold text-slate-700">
                    पुढील डिजिटल सुविधा लवकरच...
                  </h4>
                  <p className="text-xs leading-relaxed">
                    केंद्रप्रमुख व अधिकाऱ्यांच्या दैनंदिन कामकाजासाठी अतिरिक्त डिजिटल नमुने व अहवाल सुविधा येथे वेळोवेळी जोडल्या जातील.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {viewMode === 'setup' && (
          <div className="no-print">
            <KendraSetupForm
              member={member}
              initialSetup={setup}
              onSave={handleSaveSetup}
              onCancel={() => setViewMode(setup ? 'dainandini' : 'hub')}
            />
          </div>
        )}

        {viewMode === 'dainandini' && setup && (
          <KendraDainandiniForm
            member={member}
            setup={setup}
            onEditSetup={() => setViewMode('setup')}
            onSetupRestored={(nextSetup) => setSetup(nextSetup)}
          />
        )}
      </main>
    </div>
  );
};
