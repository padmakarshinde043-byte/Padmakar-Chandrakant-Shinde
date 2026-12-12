import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  isRealMemberAuthEmail,
  isValidFourDigitPinFormat,
  MemberPortalProfile,
  normalizeFourDigitPin,
  normalizeMemberPhone10,
  normalizeSixDigitOtp,
} from '../utils/memberAuth';
import {
  checkMemberMobile,
  loginMemberWithPin,
  logoutMemberSession,
  sendMemberPinResetOtp,
  setupMemberPin,
  verifyMemberPinResetOtp,
} from '../utils/memberAuthClient';
import { toEnglishDigits } from '../utils/formatters';

interface MemberLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingMember: MemberPortalProfile | null;
  onAuthenticated: (profile: MemberPortalProfile) => void;
  onGoToMembership: () => void;
  onLoggedOut: () => void;
}

type ModalStep =
  | 'already_logged_in'
  | 'mobile'
  | 'not_member'
  | 'setup_pin'
  | 'login_pin'
  | 'forgot_email'
  | 'forgot_verify';

export const MemberLoginModal: React.FC<MemberLoginModalProps> = ({
  isOpen,
  onClose,
  existingMember,
  onAuthenticated,
  onGoToMembership,
  onLoggedOut,
}) => {
  const [step, setStep] = useState<ModalStep>(existingMember ? 'already_logged_in' : 'mobile');
  const [phoneInput, setPhoneInput] = useState('');
  const [verifiedPhone, setVerifiedPhone] = useState('');
  const [checkedProfile, setCheckedProfile] = useState<MemberPortalProfile | null>(null);
  const [hasRegisteredEmail, setHasRegisteredEmail] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState('');
  const [hasMemberNumber, setHasMemberNumber] = useState(false);

  const [pinInput, setPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [memberNumberInput, setMemberNumberInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [previewOtpHint, setPreviewOtpHint] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setInfoMsg('');
    setPreviewOtpHint('');
    setPinInput('');
    setConfirmPinInput('');
    setOtpInput('');
    setShowPin(false);
    setStep(existingMember ? 'already_logged_in' : 'mobile');
  }, [isOpen, existingMember]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen || typeof document === 'undefined') return null;

  const resetToMobile = () => {
    setStep('mobile');
    setErrorMsg('');
    setInfoMsg('');
    setPinInput('');
    setConfirmPinInput('');
    setOtpInput('');
    setPreviewOtpHint('');
  };

  const handleCheckMobile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const phone10 = normalizeMemberPhone10(phoneInput);
    if (phone10.length !== 10) {
      setErrorMsg('कृपया वैध १० अंकी मोबाईल क्रमांक प्रविष्ट करा.');
      return;
    }

    setLoading(true);
    try {
      const { ok, data } = await checkMemberMobile(phone10);
      if (!ok || data.status === 'error') {
        setErrorMsg(data.message || 'पडताळणी करताना अडचण आली.');
        return;
      }

      setVerifiedPhone(phone10);
      if (!data.isMember || data.mode === 'not_member') {
        setCheckedProfile(null);
        setStep('not_member');
        return;
      }

      setCheckedProfile(data.profile || null);
      setHasRegisteredEmail(Boolean(data.hasRegisteredEmail));
      setMaskedEmail(data.maskedEmail || '');
      setHasMemberNumber(Boolean(data.hasMemberNumber));
      setPinInput('');
      setConfirmPinInput('');

      if (data.mode === 'needs_pin_setup') {
        setStep('setup_pin');
      } else {
        setStep('login_pin');
      }
    } catch {
      setErrorMsg('सर्व्हरशी संपर्क होऊ शकला नाही. कृपया इंटरनेट तपासा.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const p1 = normalizeFourDigitPin(pinInput);
    const p2 = normalizeFourDigitPin(confirmPinInput);
    if (!isValidFourDigitPinFormat(p1)) {
      setErrorMsg('कृपया ४ अंकी संख्यात्मक पिन प्रविष्ट करा.');
      return;
    }
    if (p1 !== p2) {
      setErrorMsg('दोन्ही ठिकाणी टाकलेला ४ अंकी पिन सारखा नाही.');
      return;
    }

    setLoading(true);
    try {
      const { ok, data } = await setupMemberPin(verifiedPhone, p1, p2);
      if (!ok || !data.profile) {
        setErrorMsg(data.message || 'पिन तयार करता आला नाही.');
        if (data.code === 'PIN_ALREADY_SET') {
          setStep('login_pin');
        }
        return;
      }
      onAuthenticated(data.profile);
    } catch {
      setErrorMsg('पिन सेव्ह करताना सर्व्हर त्रुटी आली.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const p1 = normalizeFourDigitPin(pinInput);
    if (!isValidFourDigitPinFormat(p1)) {
      setErrorMsg('कृपया आपला ४ अंकी पिन टाका.');
      return;
    }

    setLoading(true);
    try {
      const { ok, data } = await loginMemberWithPin(verifiedPhone, p1);
      if (!ok || !data.profile) {
        setErrorMsg(data.message || 'लॉगिन अयशस्वी झाले.');
        if (data.code === 'NEEDS_PIN_SETUP') {
          setStep('setup_pin');
        }
        return;
      }
      onAuthenticated(data.profile);
    } catch {
      setErrorMsg('लॉगिन करताना सर्व्हर त्रुटी आली.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setPreviewOtpHint('');
    const cleanEmail = emailInput.trim();
    if (!isRealMemberAuthEmail(cleanEmail)) {
      setErrorMsg('कृपया वैध ईमेल आयडी प्रविष्ट करा (उदा. name@gmail.com).');
      return;
    }

    setLoading(true);
    try {
      const { ok, data } = await sendMemberPinResetOtp(
        verifiedPhone,
        cleanEmail,
        memberNumberInput.trim() || undefined
      );
      if (!ok || data.status === 'error') {
        setErrorMsg(data.message || 'OTP पाठवता आला नाही.');
        return;
      }
      setInfoMsg(data.message || 'आपल्या ईमेलवर ६ अंकी OTP पाठवला आहे.');
      if (data.previewOtp) {
        setPreviewOtpHint(data.previewOtp);
      }
      setStep('forgot_verify');
    } catch {
      setErrorMsg('OTP पाठवताना सर्व्हरशी संपर्क होऊ शकला नाही.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const otp6 = normalizeSixDigitOtp(otpInput);
    const p1 = normalizeFourDigitPin(pinInput);
    const p2 = normalizeFourDigitPin(confirmPinInput);
    if (!/^\d{6}$/.test(otp6)) {
      setErrorMsg('कृपया ईमेलवर आलेला ६ अंकी OTP टाका.');
      return;
    }
    if (!isValidFourDigitPinFormat(p1) || p1 !== p2) {
      setErrorMsg('कृपया दोन्ही ठिकाणी सारखा नवीन ४ अंकी पिन टाका.');
      return;
    }

    setLoading(true);
    try {
      const { ok, data } = await verifyMemberPinResetOtp({
        phone: verifiedPhone,
        email: emailInput.trim(),
        otp: otp6,
        newPin: p1,
        confirmPin: p2,
      });
      if (!ok || !data.profile) {
        setErrorMsg(data.message || 'पिन रिसेट अयशस्वी झाले.');
        return;
      }
      onAuthenticated(data.profile);
    } catch {
      setErrorMsg('पिन रिसेट करताना सर्व्हर त्रुटी आली.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogoutSwitch = async () => {
    setLoading(true);
    await logoutMemberSession();
    onLoggedOut();
    setLoading(false);
    resetToMobile();
  };

  const activeProfileBanner = checkedProfile || existingMember;

  return createPortal(
    <div
      className="mhs-modal-enter fixed inset-0 z-[140] bg-[#0b1e36]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="महासंघ सदस्य लॉगिन"
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0b1e36] via-[#153160] to-[#0b1e36] px-5 py-4 text-white flex items-center justify-between border-b-4 border-amber-500">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-amber-500/20 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serifDevanagari text-lg font-extrabold leading-tight">
                महासंघ सदस्य लॉगिन
              </h2>
              <p className="text-[11px] text-amber-200/90 font-semibold">
                केंद्रप्रमुख सुविधा केंद्र अधिकृत प्रवेश
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करा"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold leading-snug">
              {errorMsg}
            </div>
          )}
          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold leading-snug">
              {infoMsg}
            </div>
          )}

          {/* Member Badge when verified */}
          {activeProfileBanner && step !== 'mobile' && step !== 'not_member' && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                <UserCheck className="w-5 h-5" />
              </div>
              <div className="min-w-0 text-sm">
                <div className="font-extrabold text-[#0b1e36] truncate">
                  {activeProfileBanner.salutation} {activeProfileBanner.fullName}
                </div>
                <div className="text-xs text-slate-600 font-semibold mt-0.5 flex flex-wrap gap-x-2.5 gap-y-0.5">
                  {activeProfileBanner.memberNumber && (
                    <span>सदस्य क्र.: {activeProfileBanner.memberNumber}</span>
                  )}
                  {activeProfileBanner.district && <span>जिल्हा: {activeProfileBanner.district}</span>}
                </div>
              </div>
            </div>
          )}

          {/* Step: Already logged in */}
          {step === 'already_logged_in' && existingMember && (
            <div className="space-y-3">
              <p className="text-sm text-slate-700 font-semibold leading-relaxed">
                आपण आधीच महासंघ सदस्य म्हणून लॉगिन आहात. थेट <strong>केंद्रप्रमुख सुविधा केंद्रात</strong> प्रवेश करू शकता.
              </p>
              <button
                type="button"
                onClick={() => onAuthenticated(existingMember)}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-md cursor-pointer transition-colors"
              >
                <span>केंद्रप्रमुख सुविधा केंद्र उघडा</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleLogoutSwitch}
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>लॉगआउट करा / दुसऱ्या मोबाईलने लॉगिन करा</span>
              </button>
            </div>
          )}

          {/* Step 1: Mobile Verification */}
          {step === 'mobile' && (
            <form onSubmit={handleCheckMobile} className="space-y-4">
              <div>
                <label
                  htmlFor="member-login-phone"
                  className="block text-sm font-bold text-[#0b1e36] mb-1.5"
                >
                  महासंघाकडे नोंदणीकृत मोबाईल क्रमांक (१० अंकी)
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="member-login-phone"
                    type="tel"
                    inputMode="numeric"
                    autoFocus
                    maxLength={14}
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="उदा. 9860704098"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:border-[#153160] focus:ring-2 focus:ring-[#153160]/20 outline-hidden text-base font-bold text-slate-900"
                  />
                </div>
                <p className="text-xs text-slate-500 mt-1.5">
                  फक्त महासंघाच्या मंजूर सदस्यांनाच लॉगिन करता येईल. प्रथम मोबाईल क्रमांकाची पडताळणी केली जाईल.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#153160] hover:bg-[#0b1e36] disabled:opacity-60 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-md cursor-pointer transition-colors"
              >
                <span>{loading ? 'पडताळणी सुरू आहे...' : 'पुढे जा / पडताळणी करा'}</span>
                <ArrowRight className="w-4 h-4 text-amber-400" />
              </button>
            </form>
          )}

          {/* Step 2A: Not a Member */}
          {step === 'not_member' && (
            <div className="space-y-4 text-center py-1">
              <div className="w-14 h-14 mx-auto rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
                <UserPlus className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-serifDevanagari text-lg font-extrabold text-[#0b1e36]">
                  आपण अद्याप महासंघाचे अधिकृत सदस्य नाही
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  <strong>{toEnglishDigits(verifiedPhone)}</strong> हा मोबाईल क्रमांक महासंघाच्या मंजूर सभासद यादीत आढळला नाही. केंद्रप्रमुख सुविधा केंद्र वापरण्यासाठी कृपया महासंघाचे सदस्य व्हा.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToMembership();
                }}
                className="w-full py-3 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#0b1e36] font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-md cursor-pointer transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>महासंघाचे सदस्य व्हा</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={resetToMobile}
                className="w-full py-2 text-xs sm:text-sm font-bold text-[#153160] hover:underline cursor-pointer"
              >
                ← दुसरा मोबाईल क्रमांक तपासा
              </button>
            </div>
          )}

          {/* Step 2B: First-Time 4-Digit PIN Setup */}
          {step === 'setup_pin' && (
            <form onSubmit={handleSetupPin} className="space-y-4">
              <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs sm:text-sm font-semibold flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <span>
                  आपले सदस्यत्व पडताळले आहे! आपण प्रथमच लॉगिन करत असल्यामुळे कृपया सुरक्षिततेसाठी आपला नवीन <strong>४ अंकी पिन</strong> तयार करा.
                </span>
              </div>

              <div>
                <label className="block text-sm font-bold text-[#0b1e36] mb-1">
                  नवीन ४ अंकी पिन तयार करा
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoFocus
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => setPinInput(normalizeFourDigitPin(e.target.value))}
                    placeholder="••••"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-300 focus:border-[#153160] outline-hidden text-lg font-mono font-extrabold tracking-[0.4em]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
                    tabIndex={-1}
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-bold text-[#0b1e36] mb-1">
                  ४ अंकी पिनची पुष्टी करा (पुन्हा टाका)
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    maxLength={4}
                    value={confirmPinInput}
                    onChange={(e) => setConfirmPinInput(normalizeFourDigitPin(e.target.value))}
                    placeholder="••••"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:border-[#153160] outline-hidden text-lg font-mono font-extrabold tracking-[0.4em]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <span>{loading ? 'पिन सेव्ह होत आहे...' : 'पिन तयार करा व केंद्रात प्रवेश करा'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={resetToMobile}
                className="w-full text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                ← मोबाईल क्रमांक बदला
              </button>
            </form>
          )}

          {/* Step 2C: Returning Member PIN Login */}
          {step === 'login_pin' && (
            <form onSubmit={handleLoginPin} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-[#0b1e36] mb-1.5">
                  आपला ४ अंकी लॉगिन पिन प्रविष्ट करा
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    autoFocus
                    maxLength={4}
                    value={pinInput}
                    onChange={(e) => setPinInput(normalizeFourDigitPin(e.target.value))}
                    placeholder="••••"
                    className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-300 focus:border-[#153160] outline-hidden text-xl font-mono font-extrabold tracking-[0.5em]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPin((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 cursor-pointer"
                    tabIndex={-1}
                  >
                    {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <span>{loading ? 'तपासत आहे...' : 'लॉगिन करा'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center justify-between pt-1 text-xs sm:text-sm">
                <button
                  type="button"
                  onClick={resetToMobile}
                  className="font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  ← नंबर बदला
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setInfoMsg('');
                    setStep('forgot_email');
                  }}
                  className="font-bold text-[#0369a1] hover:underline cursor-pointer"
                >
                  पिन विसरलात? पिन रिसेट करा
                </button>
              </div>
            </form>
          )}

          {/* Step 3A: Forgot PIN - Enter Email to get OTP */}
          {step === 'forgot_email' && (
            <form onSubmit={handleSendResetOtp} className="space-y-4">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-semibold leading-snug">
                {hasRegisteredEmail ? (
                  <>
                    आपला नोंदणीकृत ईमेल आयडी (<strong>{maskedEmail}</strong>) टाकून ६ अंकी OTP मिळवा आणि पिन रिसेट करा.
                  </>
                ) : (
                  <>
                    आपल्या सदस्य नोंदीत ईमेल आढळला नाही. कृपया आपला वैध ईमेल आयडी {hasMemberNumber ? 'व सदस्य क्रमांक ' : ''}टाकून पिन रिसेट करा.
                  </>
                )}
              </div>

              {!hasRegisteredEmail && hasMemberNumber && (
                <div>
                  <label className="block text-sm font-bold text-[#0b1e36] mb-1">
                    अधिकृत सदस्य क्रमांक (उदा. MS/2026/00125)
                  </label>
                  <input
                    type="text"
                    value={memberNumberInput}
                    onChange={(e) => setMemberNumberInput(e.target.value)}
                    placeholder="MS/2026/..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-[#153160] outline-hidden text-sm font-mono font-bold uppercase"
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-[#0b1e36] mb-1">
                  ईमेल आयडी प्रविष्ट करा
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    autoFocus
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="example@gmail.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 focus:border-[#153160] outline-hidden text-sm font-semibold"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-[#153160] hover:bg-[#0b1e36] disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <span>{loading ? 'OTP पाठवत आहे...' : 'ईमेलवर OTP पाठवा'}</span>
                <ArrowRight className="w-4 h-4 text-amber-400" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('login_pin');
                }}
                className="w-full text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                ← पिन लॉगिनवर परत जा
              </button>
            </form>
          )}

          {/* Step 3B: Forgot PIN - Verify OTP & Set New PIN */}
          {step === 'forgot_verify' && (
            <form onSubmit={handleVerifyResetPin} className="space-y-3.5">
              {previewOtpHint && (
                <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-xs font-bold text-center">
                  प्रीव्ह्यू चाचणी OTP: <span className="font-mono text-base">{previewOtpHint}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-[#0b1e36] mb-1">
                  ईमेलवर आलेला ६ अंकी OTP
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(normalizeSixDigitOtp(e.target.value))}
                  placeholder="6-digit OTP"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:border-[#153160] outline-hidden text-lg font-mono font-extrabold tracking-[0.35em] text-center"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-[#0b1e36] mb-1">
                  नवीन ४ अंकी पिन
                </label>
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChange={(e) => setPinInput(normalizeFourDigitPin(e.target.value))}
                  placeholder="••••"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:border-[#153160] outline-hidden text-lg font-mono font-extrabold tracking-[0.4em]"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-[#0b1e36] mb-1">
                  नवीन पिनची पुष्टी करा
                </label>
                <input
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(normalizeFourDigitPin(e.target.value))}
                  placeholder="••••"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:border-[#153160] outline-hidden text-lg font-mono font-extrabold tracking-[0.4em]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer"
              >
                <span>{loading ? 'पिन रिसेट होत आहे...' : 'पिन रिसेट करा व लॉगिन करा'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('forgot_email');
                }}
                className="w-full text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                ← पुन्हा OTP मागवा
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
