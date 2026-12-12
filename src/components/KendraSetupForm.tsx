import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Building2,
  CheckCircle2,
  ListPlus,
  Plus,
  School,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { MemberPortalProfile, normalizeMemberPhone10 } from '../utils/memberAuth';
import {
  cleanSchoolName,
  KendraSetupProfile,
  parseBulkSchoolsText,
  sanitizeSchoolsList,
} from '../utils/kendraDiary';

interface KendraSetupFormProps {
  member: MemberPortalProfile;
  initialSetup: KendraSetupProfile | null;
  onSave: (setup: KendraSetupProfile) => void | Promise<void>;
  onCancel?: () => void;
}

export const KendraSetupForm: React.FC<KendraSetupFormProps> = ({
  member,
  initialSetup,
  onSave,
  onCancel,
}) => {
  const defaultFullName = [member.salutation, member.fullName].filter(Boolean).join(' ').trim();
  const defaultDistrict = initialSetup?.district || member.district || '';

  const [kendraPramukhName, setKendraPramukhName] = useState(
    initialSetup?.kendraPramukhName || defaultFullName
  );
  const [mobile, setMobile] = useState(initialSetup?.mobile || member.phone || '');
  const [kendraName, setKendraName] = useState(initialSetup?.kendraName || member.centerName || '');
  const [taluka, setTaluka] = useState(initialSetup?.taluka || member.taluka || '');
  const [district, setDistrict] = useState(defaultDistrict);
  const [panchayatSamiti, setPanchayatSamiti] = useState(
    initialSetup?.panchayatSamiti || (member.taluka ? `पंचायत समिती ${member.taluka}` : '')
  );
  const [zillaParishad, setZillaParishad] = useState(
    initialSetup?.zillaParishad || (defaultDistrict ? `जिल्हा परिषद ${defaultDistrict}` : '')
  );

  const [schools, setSchools] = useState<string[]>(() =>
    sanitizeSchoolsList(initialSetup?.schools || [])
  );
  const [singleSchoolInput, setSingleSchoolInput] = useState('');
  const [showBulkBox, setShowBulkBox] = useState(false);
  const [bulkSchoolsText, setBulkSchoolsText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleDistrictChange = (val: string) => {
    setDistrict(val);
    if (!zillaParishad.trim() || zillaParishad.trim().startsWith('जिल्हा परिषद ')) {
      setZillaParishad(val.trim() ? `जिल्हा परिषद ${val.trim()}` : '');
    }
  };

  const handleAddSingleSchool = () => {
    const clean = cleanSchoolName(singleSchoolInput);
    if (!clean) return;
    setSchools((prev) => sanitizeSchoolsList([...prev, clean]));
    setSingleSchoolInput('');
    setErrorMsg('');
  };

  const handleAddBulkSchools = () => {
    const parsed = parseBulkSchoolsText(bulkSchoolsText);
    if (parsed.length === 0) {
      setErrorMsg('कृपया प्रत्येक ओळीत एक याप्रमाणे शाळेचे नाव प्रविष्ट करा.');
      return;
    }
    setSchools((prev) => sanitizeSchoolsList([...prev, ...parsed]));
    setBulkSchoolsText('');
    setShowBulkBox(false);
    setErrorMsg('');
  };

  const handleMoveSchool = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= schools.length) return;
    setSchools((prev) => {
      const next = [...prev];
      const tmp = next[idx];
      next[idx] = next[target];
      next[target] = tmp;
      return next;
    });
  };

  const handleUpdateSchoolAt = (idx: number, nextVal: string) => {
    setSchools((prev) => prev.map((item, i) => (i === idx ? nextVal : item)));
  };

  const handleDeleteSchoolAt = (idx: number) => {
    setSchools((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setErrorMsg('');

    const cleanPhone = normalizeMemberPhone10(mobile);
    if (!kendraPramukhName.trim()) {
      setErrorMsg('कृपया केंद्रप्रमुखाचे संपूर्ण नाव प्रविष्ट करा.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setErrorMsg('कृपया वैध 10 अंकी मोबाईल क्रमांक प्रविष्ट करा.');
      return;
    }
    if (!kendraName.trim() || !taluka.trim() || !district.trim()) {
      setErrorMsg('कृपया केंद्राचे नाव, तालुका व जिल्हा ही माहिती भरा.');
      return;
    }
    if (!panchayatSamiti.trim() || !zillaParishad.trim()) {
      setErrorMsg('कृपया पंचायत समिती व जिल्हा परिषद यांचे नाव प्रविष्ट करा.');
      return;
    }

    const finalSchools = sanitizeSchoolsList([
      ...schools,
      ...(singleSchoolInput.trim() ? [singleSchoolInput.trim()] : []),
    ]);

    if (finalSchools.length === 0) {
      setErrorMsg('कृपया आपल्या केंद्रातील किमान एका शाळेचे नाव मराठीत जोडा.');
      return;
    }

    setIsSaving(true);
    try {
      await onSave({
        kendraPramukhName: kendraPramukhName.trim(),
        mobile: cleanPhone,
        kendraName: kendraName.trim(),
        taluka: taluka.trim(),
        district: district.trim(),
        panchayatSamiti: panchayatSamiti.trim(),
        zillaParishad: zillaParishad.trim(),
        schools: finalSchools,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 shadow-lg overflow-hidden">
      <div className="bg-gradient-to-r from-[#0b1e36] via-[#153160] to-[#0b1e36] px-5 sm:px-7 py-5 text-white border-b-4 border-amber-500">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 bg-white/10 px-2.5 py-0.5 rounded-full">
              <UserCheck className="w-3.5 h-3.5" />
              <span>प्रारंभिक माहिती नोंदणी (One-Time Setup)</span>
            </span>
            <h2 className="font-serifDevanagari text-xl sm:text-2xl font-extrabold mt-2">
              केंद्र व शाळा माहिती नोंदणी
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 mt-1">
              ही माहिती आपल्या सदस्य खात्यात सुरक्षित सेव्ह राहील — लॅपटॉप आणि मोबाईल दोन्हीवर लॉगिन केल्यावर हीच यादी आपोआप दिसेल.
            </p>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              रद्द करा
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-6">
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-bold">
            {errorMsg}
          </div>
        )}

        {/* Section 1: Officer & Office Info */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-[#0b1e36] font-extrabold text-base border-b border-slate-200 pb-2">
            <Building2 className="w-4 h-4 text-[#0369a1]" />
            <span>1. केंद्रप्रमुख व कार्यालयीन माहिती</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                केंद्रप्रमुखाचे संपूर्ण नाव *
              </label>
              <input
                type="text"
                required
                value={kendraPramukhName}
                onChange={(e) => setKendraPramukhName(e.target.value)}
                placeholder="उदा. श्री. राजेंद्र खैरनार"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#0369a1] outline-hidden text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                मोबाईल क्रमांक *
              </label>
              <input
                type="tel"
                inputMode="numeric"
                required
                maxLength={14}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="10 अंकी मोबाईल क्रमांक"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#0369a1] outline-hidden text-sm font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                केंद्राचे नाव *
              </label>
              <input
                type="text"
                required
                value={kendraName}
                onChange={(e) => setKendraName(e.target.value)}
                placeholder="उदा. सावरगाव / पाटणे"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#0369a1] outline-hidden text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                तालुका *
              </label>
              <input
                type="text"
                required
                value={taluka}
                onChange={(e) => setTaluka(e.target.value)}
                placeholder="उदा. मालेगाव"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#0369a1] outline-hidden text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                पंचायत समितीचे नाव *
              </label>
              <input
                type="text"
                required
                value={panchayatSamiti}
                onChange={(e) => setPanchayatSamiti(e.target.value)}
                placeholder="उदा. पंचायत समिती मालेगाव"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#0369a1] outline-hidden text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-800 mb-1">
                जिल्हा *
              </label>
              <input
                type="text"
                required
                value={district}
                onChange={(e) => handleDistrictChange(e.target.value)}
                placeholder="उदा. नाशिक"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#0369a1] outline-hidden text-sm font-semibold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-bold text-slate-800 mb-1">
                जिल्हा परिषद चे नाव *
              </label>
              <input
                type="text"
                required
                value={zillaParishad}
                onChange={(e) => setZillaParishad(e.target.value)}
                placeholder="उदा. जिल्हा परिषद नाशिक"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:border-[#0369a1] outline-hidden text-sm font-semibold"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Schools List in Marathi */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2 text-[#0b1e36] font-extrabold text-base">
              <School className="w-4 h-4 text-[#0369a1]" />
              <span>2. केंद्रातील सर्व शाळांची मराठीत नावे (जिल्हा परिषद व अनुदानित सर्व)</span>
            </div>
            <button
              type="button"
              onClick={() => setShowBulkBox((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#0369a1] border border-sky-200 text-xs font-bold cursor-pointer"
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>{showBulkBox ? 'एकदम पेस्ट बंद करा' : 'अनेक शाळा एकदम पेस्ट करा'}</span>
            </button>
          </div>

          <p className="text-xs text-slate-600">
            खालील यादीतील क्रमांकानुसार नियोजित दैनंदिनीत रविवार व सुट्ट्या सोडून शाळा आपोआप भरल्या जातील. सर्व शाळा पूर्ण झाल्यावर उर्वरित दिवसांत ड्रॉपडाऊन मोकळा राहील.
          </p>

          {showBulkBox && (
            <div className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2">
              <label className="block text-xs font-bold text-sky-900">
                प्रत्येक ओळीत एक शाळेचे नाव लिहा किंवा WhatsApp/Excel मधून पेस्ट करा:
              </label>
              <textarea
                rows={4}
                value={bulkSchoolsText}
                onChange={(e) => setBulkSchoolsText(e.target.value)}
                placeholder={`जि. प. प्राथ. शाळा सावरगाव\nजि. प. प्राथ. शाळा हिसवाळ\nन्यू इंग्लिश स्कूल व ज्युनिअर कॉलेज`}
                className="w-full px-3 py-2 rounded-lg border border-sky-300 bg-white text-sm font-medium outline-hidden"
              />
              <button
                type="button"
                onClick={handleAddBulkSchools}
                className="px-4 py-1.5 rounded-lg bg-[#0369a1] hover:bg-[#075985] text-white text-xs font-extrabold cursor-pointer"
              >
                यादीत जोडा
              </button>
            </div>
          )}

          {/* Add single school */}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={singleSchoolInput}
              onChange={(e) => setSingleSchoolInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSingleSchool();
                }
              }}
              placeholder="शाळेचे मराठी नाव लिहा (उदा. जि. प. प्राथ. शाळा ...)"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#0369a1] outline-hidden text-sm font-semibold"
            />
            <button
              type="button"
              onClick={handleAddSingleSchool}
              className="px-4 py-2.5 rounded-xl bg-[#0369a1] hover:bg-[#075985] text-white font-extrabold text-sm inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>शाळा जोडा</span>
            </button>
          </div>

          {/* Schools list */}
          {schools.length > 0 ? (
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 max-h-72 overflow-y-auto bg-slate-50">
              {schools.map((school, idx) => (
                <div
                  key={`${idx}-${school}`}
                  className="flex items-center gap-2 px-3 py-2 bg-white hover:bg-slate-50"
                >
                  <span className="w-7 h-7 rounded-lg bg-sky-100 text-[#0369a1] font-mono font-extrabold text-xs flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <input
                    type="text"
                    value={school}
                    onChange={(e) => handleUpdateSchoolAt(idx, e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-transparent hover:border-slate-300 focus:border-[#0369a1] bg-transparent focus:bg-white text-sm font-semibold outline-hidden"
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveSchool(idx, -1)}
                      disabled={idx === 0}
                      title="वर घ्या"
                      className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveSchool(idx, 1)}
                      disabled={idx === schools.length - 1}
                      title="खाली घ्या"
                      className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSchoolAt(idx)}
                      title="शाळा काढून टाका"
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-4 rounded-xl border border-dashed border-slate-300 text-center text-xs sm:text-sm text-slate-500">
              अद्याप कोणतीही शाळा जोडलेली नाही. वरील बॉक्समध्ये केंद्रातील शाळांची मराठीत नावे जोडा.
            </div>
          )}
        </div>

        <div className="pt-2 flex flex-wrap items-center justify-end gap-3 border-t border-slate-200">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-bold text-sm cursor-pointer"
            >
              मागे जा
            </button>
          )}
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm sm:text-base inline-flex items-center gap-2 shadow-md cursor-pointer"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>{isSaving ? 'सर्व डिव्हाइससाठी सेव्ह होत आहे...' : 'माहिती सेव्ह करा आणि दैनंदिनी उघडा'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
