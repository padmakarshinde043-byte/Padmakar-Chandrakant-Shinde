import React, { useEffect, useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Smartphone,
  Delete,
  KeyRound,
  ShieldCheck,
  Lock,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  EnrolledPresidentDeviceInfo,
  detectFriendlyDeviceLabel,
  enrollPresidentQuickPin,
  fetchEnrolledPresidentDevices,
  getLocalPresidentDeviceBinding,
  loginWithPresidentQuickPin,
  revokePresidentQuickPinDevice,
} from '../utils/presidentQuickPinClient';
import { toEnglishDigits } from '../utils/formatters';

interface PresidentQuickPinPadProps {
  deviceLabel?: string;
  initialLocked?: boolean;
  initialLockMinutes?: number;
  onSuccess: (token?: string) => void;
  onSwitchToPassword: (notice?: string) => void;
  onClose: () => void;
}

export const PresidentQuickPinPad: React.FC<PresidentQuickPinPadProps> = ({
  deviceLabel,
  initialLocked = false,
  initialLockMinutes = 0,
  onSuccess,
  onSwitchToPassword,
  onClose,
}) => {
  const [pin, setPin] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [isLocked, setIsLocked] = useState<boolean>(initialLocked);
  const [lockMinutes, setLockMinutes] = useState<number>(initialLockMinutes);
  const submittingRef = useRef<boolean>(false);

  const submitPin = async (fourDigits: string) => {
    if (submittingRef.current || fourDigits.length !== 4) return;
    submittingRef.current = true;
    setIsVerifying(true);
    setErrorMsg('');

    try {
      const result = await loginWithPresidentQuickPin(fourDigits);
      if (result.ok && result.status === 'success') {
        onSuccess(result.token);
        return;
      }

      setPin('');
      if (result.status === 'locked') {
        setIsLocked(true);
        setLockMinutes(result.lockRemainingMinutes || 15);
        setErrorMsg(
          result.message ||
            'सलग ५ चुकीच्या प्रयत्नांमुळे जलद पिन १५ मिनिटांसाठी लॉक आहे. कृपया संपूर्ण पासवर्डने लॉगिन करा.'
        );
        return;
      }

      if (result.status === 'invalid_device') {
        onSwitchToPassword(
          result.message ||
            'या मोबाईलची जलद पिन नोंद सक्रिय नाही. कृपया संपूर्ण पासवर्डने लॉगिन करा.'
        );
        return;
      }

      setErrorMsg(result.message || 'चुकीचा ४ अंकी पिन!');
    } catch {
      setPin('');
      setErrorMsg('सर्व्हरशी संपर्क साधताना अडचण आली. कृपया पुन्हा प्रयत्न करा.');
    } finally {
      setIsVerifying(false);
      submittingRef.current = false;
    }
  };

  const handleAppendDigit = (digit: string) => {
    if (isVerifying || isLocked) return;
    setErrorMsg('');
    setPin((prev) => {
      if (prev.length >= 4) return prev;
      const next = prev + digit;
      if (next.length === 4) {
        setTimeout(() => {
          submitPin(next);
        }, 60);
      }
      return next;
    });
  };

  const handleBackspace = () => {
    if (isVerifying || isLocked) return;
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (isVerifying || isLocked) return;
    setPin('');
    setErrorMsg('');
  };

  // Support physical/mobile keyboard digits as well
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isVerifying || isLocked) return;
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleAppendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVerifying, isLocked]);

  const keypadDigits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="space-y-4">
      <div className="text-center space-y-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#193568]">
          <Smartphone className="w-4 h-4 text-[#c88a1e]" />
          <span>नोंदणीकृत मोबाईल · {deviceLabel || 'राज्याध्यक्ष मोबाईल'}</span>
        </div>
        <p className="text-sm text-slate-600">
          प्रवेशासाठी आपला ४ अंकी जलद पिन प्रविष्ट करा
        </p>
      </div>

      {/* 4 PIN Indicators */}
      <div className="flex items-center justify-center gap-3.5 py-2" aria-label="४ अंकी पिन स्थिती">
        {[0, 1, 2, 3].map((slot) => {
          const filled = slot < pin.length;
          return (
            <div
              key={slot}
              className={`w-11 h-12 rounded-xl border-2 flex items-center justify-center transition-all ${
                filled
                  ? 'border-[#193568] bg-[#193568]/8'
                  : 'border-slate-300 bg-slate-50'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded-full transition-transform ${
                  filled ? 'bg-[#193568] scale-100' : 'bg-slate-300 scale-50 opacity-50'
                }`}
              />
            </div>
          );
        })}
      </div>

      {isVerifying && (
        <div className="text-center text-xs font-semibold text-[#193568] flex items-center justify-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>पिन पडताळणी सुरू आहे...</span>
        </div>
      )}

      {(errorMsg || isLocked) && (
        <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs sm:text-sm font-semibold flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {errorMsg ||
              `जलद पिन ${lockMinutes || 15} मिनिटांसाठी लॉक आहे. कृपया संपूर्ण पासवर्डने लॉगिन करा.`}
          </span>
        </div>
      )}

      {/* Tactile 52px Mobile Numeric Keypad */}
      {!isLocked && (
        <div className="grid grid-cols-3 gap-2.5 pt-1 max-w-[260px] mx-auto">
          {keypadDigits.map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={isVerifying}
              onClick={() => handleAppendDigit(digit)}
              className="h-[52px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#193568] hover:text-white hover:border-[#193568] active:scale-95 text-xl font-bold text-[#193568] tabular-nums transition-all cursor-pointer disabled:opacity-50"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={isVerifying || pin.length === 0}
            onClick={handleClear}
            className="h-[52px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 active:scale-95 text-xs font-bold text-slate-600 transition-all cursor-pointer disabled:opacity-40"
          >
            पुसा
          </button>
          <button
            type="button"
            disabled={isVerifying}
            onClick={() => handleAppendDigit('0')}
            className="h-[52px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#193568] hover:text-white hover:border-[#193568] active:scale-95 text-xl font-bold text-[#193568] tabular-nums transition-all cursor-pointer disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            disabled={isVerifying || pin.length === 0}
            onClick={handleBackspace}
            aria-label="अंक पुसा"
            className="h-[52px] rounded-xl border border-slate-200 bg-white hover:bg-slate-100 active:scale-95 flex items-center justify-center text-slate-700 transition-all cursor-pointer disabled:opacity-40"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      )}

      <div className="pt-2 border-t border-slate-200 flex flex-col gap-2">
        <button
          type="button"
          onClick={() => onSwitchToPassword()}
          className="w-full min-h-[44px] py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold text-[#193568] hover:bg-slate-100 inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <KeyRound className="w-4 h-4 text-[#c88a1e]" />
          <span>संपूर्ण पासवर्डने लॉगिन करा</span>
        </button>
      </div>
    </div>
  );
};

interface PresidentQuickPinManageModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToast: (message: string, type?: 'success' | 'error') => void;
  onStatusChanged?: () => void;
}

function formatIsoToMarathiShort(iso?: string): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleDateString('mr-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export const PresidentQuickPinManageModal: React.FC<PresidentQuickPinManageModalProps> = ({
  isOpen,
  onClose,
  onToast,
  onStatusChanged,
}) => {
  const [pin1, setPin1] = useState<string>('');
  const [pin2, setPin2] = useState<string>('');
  const [deviceLabel, setDeviceLabel] = useState<string>(() => detectFriendlyDeviceLabel());
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [devices, setDevices] = useState<EnrolledPresidentDeviceInfo[]>([]);
  const [isLoadingDevices, setIsLoadingDevices] = useState<boolean>(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [localDeviceId, setLocalDeviceId] = useState<string>(
    () => getLocalPresidentDeviceBinding()?.deviceId || ''
  );

  const loadDevices = async () => {
    setIsLoadingDevices(true);
    const local = getLocalPresidentDeviceBinding();
    setLocalDeviceId(local?.deviceId || '');
    const res = await fetchEnrolledPresidentDevices();
    if (res.ok) {
      setDevices(res.devices);
    }
    setIsLoadingDevices(false);
  };

  useEffect(() => {
    if (!isOpen) return;
    setPin1('');
    setPin2('');
    setErrorMsg('');
    setDeviceLabel(getLocalPresidentDeviceBinding()?.deviceLabel || detectFriendlyDeviceLabel());
    loadDevices();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const isThisDeviceActive = Boolean(
    localDeviceId && devices.some((d) => d.deviceId === localDeviceId)
  );

  const sanitizePinInput = (val: string) =>
    toEnglishDigits(val).replace(/\D/g, '').slice(0, 4);

  const handleSaveQuickPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!/^\d{4}$/.test(pin1)) {
      setErrorMsg('कृपया अचूक ४ अंकी (उदा. 4829) पिन प्रविष्ट करा.');
      return;
    }
    if (pin1 !== pin2) {
      setErrorMsg('दोन्ही ४ अंकी पिन जुळत नाहीत. कृपया पुन्हा तपासा.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await enrollPresidentQuickPin(pin1, deviceLabel);
      if (!res.ok) {
        setErrorMsg(res.message || 'जलद पिन सेव्ह करताना अडचण आली.');
        return;
      }

      setPin1('');
      setPin2('');
      setLocalDeviceId(res.deviceId || '');
      await loadDevices();
      onStatusChanged?.();
      onToast(
        isThisDeviceActive
          ? 'या मोबाईलवरील ४ अंकी जलद पिन यशस्वीरीत्या अद्ययावत झाला!'
          : 'या मोबाईलवर ४ अंकी जलद पिन सक्रिय झाला! पुढील वेळी फक्त या मोबाईलवरून ४ अंकी पिनने लॉगिन करता येईल.',
        'success'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleRevokeDevice = async (deviceId?: string, revokeAll = false) => {
    setRevokingId(revokeAll ? '__ALL__' : deviceId || '');
    setErrorMsg('');
    try {
      const res = await revokePresidentQuickPinDevice({ deviceId, revokeAll });
      if (!res.ok) {
        setErrorMsg(res.message || 'डिव्हाइस रद्द करता आले नाही.');
        return;
      }
      await loadDevices();
      onStatusChanged?.();
      onToast(
        revokeAll
          ? 'सर्व नोंदणीकृत मोबाईलवरील जलद पिन तात्काळ निष्क्रिय करण्यात आले.'
          : 'निवडलेल्या मोबाईलवरील जलद पिन यशस्वीरीत्या रद्द केला.',
        'success'
      );
    } finally {
      setRevokingId(null);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] w-screen h-[100dvh] overflow-y-auto overscroll-contain bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white rounded-xl border border-slate-300 shadow-2xl max-w-md w-full overflow-hidden max-h-[92dvh] flex flex-col">
        {/* Institutional Header */}
        <div className="bg-[#193568] text-white px-4 sm:px-5 py-3.5 flex items-center justify-between border-b-2 border-[#efb24b] shrink-0">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#efb24b] shrink-0" />
            <h3 className="font-serifDevanagari text-base sm:text-lg font-bold">
              मोबाईल ४ अंकी जलद पिन सेटिंग्ज
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center text-slate-200 hover:text-white cursor-pointer"
            aria-label="बंद करा"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-5">
          {/* Current Device Status Strip */}
          <div
            className={`p-3 rounded-lg border text-xs sm:text-sm flex items-start gap-2.5 ${
              isThisDeviceActive
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            {isThisDeviceActive ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#193568] shrink-0 mt-0.5" />
            )}
            <div className="leading-relaxed">
              {isThisDeviceActive ? (
                <>
                  <strong className="font-bold">या मोबाईलवर जलद पिन सक्रिय आहे.</strong> पुढील वेळी या
                  मोबाईलवर फक्त ४ अंकी पिनने प्रवेश मिळेल; इतर सर्व डिव्हाइसवर संपूर्ण पासवर्ड अनिवार्य राहील.
                </>
              ) : (
                <>
                  फक्त <strong className="font-bold">याच मोबाईलवर</strong> ४ अंकी पिनने त्वरित लॉगिन
                  करण्यासाठी खालील फॉर्म भरा. इतर कोणत्याही फोन किंवा संगणकावर हा पिन दिसणार नाही.
                </>
              )}
            </div>
          </div>

          {/* Enroll / Update Form */}
          <form onSubmit={handleSaveQuickPin} className="space-y-3.5">
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">
                या मोबाईलचे नाव (ओळखीसाठी):
              </label>
              <input
                type="text"
                maxLength={60}
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                placeholder="उदा. राज्याध्यक्ष मोबाईल"
                className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-[#193568]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">
                  नवीन ४ अंकी पिन:
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]{4}"
                  maxLength={4}
                  required
                  placeholder="••••"
                  value={pin1}
                  onChange={(e) => setPin1(sanitizePinInput(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-center text-lg font-bold tracking-[0.4em] tabular-nums focus:outline-none focus:border-[#193568]"
                />
              </div>
              <div>
                <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">
                  पिन पुन्हा टाका:
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]{4}"
                  maxLength={4}
                  required
                  placeholder="••••"
                  value={pin2}
                  onChange={(e) => setPin2(sanitizePinInput(e.target.value))}
                  className="w-full min-h-[44px] px-3 py-2 border border-slate-300 rounded-lg text-center text-lg font-bold tracking-[0.4em] tabular-nums focus:outline-none focus:border-[#193568]"
                />
              </div>
            </div>

            <p className="text-[11px] sm:text-xs text-slate-500 leading-relaxed">
              सुरक्षा नियम: सलग ५ चुकीच्या प्रयत्नांनंतर पिन १५ मिनिटांसाठी लॉक होतो. मुख्य पासवर्ड बदलल्यास सर्व मोबाईलवरील जलद पिन आपोआप रद्द होतात.
            </p>

            {errorMsg && (
              <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs sm:text-sm font-semibold">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="w-full min-h-[46px] bg-[#193568] hover:bg-[#11254a] text-white font-semibold rounded-lg text-sm flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
            >
              <Lock className="w-4 h-4 text-[#efb24b]" />
              <span>
                {isSaving
                  ? 'जतन करत आहे...'
                  : isThisDeviceActive
                    ? 'या मोबाईलचा ४ अंकी पिन बदला'
                    : 'या मोबाईलवर ४ अंकी जलद पिन सक्रिय करा'}
              </span>
            </button>
          </form>

          {/* Enrolled Devices List & Revocation */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-bold text-[#193568]">
                नोंदणीकृत डिव्हाइसेस ({devices.length})
              </h4>
              {devices.length > 0 && (
                <button
                  type="button"
                  disabled={revokingId !== null}
                  onClick={() => handleRevokeDevice(undefined, true)}
                  className="text-xs font-semibold text-rose-700 hover:text-rose-800 hover:underline cursor-pointer disabled:opacity-50"
                >
                  सर्व डिव्हाइसेस रद्द करा
                </button>
              )}
            </div>

            {isLoadingDevices ? (
              <div className="text-xs text-slate-500 py-2">माहिती लोड होत आहे...</div>
            ) : devices.length === 0 ? (
              <div className="text-xs text-slate-500 py-2">
                सध्या कोणताही मोबाईल जलद पिनसाठी नोंदणीकृत नाही.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                {devices.map((dev) => {
                  const isCurrent = dev.deviceId === localDeviceId;
                  return (
                    <div
                      key={dev.deviceId}
                      className="px-3 py-2.5 bg-white flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                          {dev.deviceLabel}
                          {isCurrent && (
                            <span className="text-emerald-700 font-semibold"> · हाच मोबाईल</span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          नोंदणी: {formatIsoToMarathiShort(dev.enrolledAt)} · शेवटचा वापर:{' '}
                          {formatIsoToMarathiShort(dev.lastUsedAt)}
                          {dev.isLocked && (
                            <span className="text-rose-600 font-semibold">
                              {' '}
                              · लॉक ({dev.lockRemainingMinutes} मि.)
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={revokingId !== null}
                        onClick={() => handleRevokeDevice(dev.deviceId, false)}
                        className="min-h-[40px] px-2.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                        title="या डिव्हाइसचा जलद पिन रद्द करा"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>रद्द करा</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
