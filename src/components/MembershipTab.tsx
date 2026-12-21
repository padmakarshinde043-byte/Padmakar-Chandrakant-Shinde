import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  UserCheck, ShieldCheck, CheckCircle2, AlertCircle, Phone, Download, Search,
  Upload, Image as ImageIcon, Check, ExternalLink, Mail, CreditCard, Crop, Award, FileText, X
} from 'lucide-react';
import {
  ORG_DETAILS,
  MAHARASHTRA_DISTRICTS,
  MembershipApplication,
  Leader,
  DEFAULT_AUTHORITATIVE_LEADERS,
  OFFICIAL_CADRES,
  TEACHER_PROFESSIONAL_QUALIFICATIONS,
  normalizeOfficialCadre,
} from '../data/mahasanghData';
import { toEnglishDigits } from '../utils/formatters';
import { fetchOfficials, fetchDynamicLeaders } from '../services/rkFirebaseService';
import { OfficialMember, DISTRICT_TALUKAS_MAP } from '../data/rkMaharashtraData';
import {
  generateMembershipCertificatePdf,
  generateOfficialIdCardPdf,
} from '../services/rkPdfGenerator';
import {
  resolveOfficialIdCardForQuery,
  type OfficialIdCardData,
} from '../utils/officialIdCardMatcher';
import { RegisteredMembersDirectory } from './RegisteredMembersDirectory';
import {
  approveApplicationAtomicInFirestore,
  addApprovedMemberToCache,
  findExistingApplicationInFirestore,
  purgeStaleApplicationFromCachesByContact,
} from '../firebase';
import {
  isBlockingApplicationStatus,
  pickActiveDuplicateMatch,
} from '../utils/applicationCleanup';
import { initiateRazorpayPayment } from '../utils/razorpay';
import { uploadCompressedPhotoToCloudinaryOrFallback } from '../utils/cloudinary';
import { deriveGenderFromSalutation } from '../utils/memberGender';
import {
  matchMemberCredentials,
  normalizeVerifyEmail,
  normalizeVerifyPhone,
  type MemberChangeEligibility,
} from '../utils/memberChangeRequestLogic';
import { PassportPhotoCropperModal } from './PassportPhotoCropperModal';
import { MemberChangeRequestModal } from './MemberChangeRequestModal';
import {
  renderUnifiedAppointmentLetterPdf,
  sanitizeAppointmentLetterTemplate,
  triggerPdfBlobDownload,
} from '../utils/appointmentLetterTemplate';

interface MembershipTabProps {
  onAddApplication: (
    app: MembershipApplication,
    options?: { skipFirestore?: boolean }
  ) => Promise<void> | void;
  onMemberUpdated?: (updatedMember: MembershipApplication) => Promise<void> | void;
  applications: MembershipApplication[];
  registeredMembersCount?: number | null;
  onTrackRemote?: (query: string) => Promise<MembershipApplication | null>;
  onPurgeLocalContact?: (params: { phone?: string; email?: string; queryTerm?: string }) => void;
  initialTrackQuery?: string;
}

export const MembershipTab: React.FC<MembershipTabProps> = ({
  onAddApplication,
  onMemberUpdated,
  applications,
  registeredMembersCount,
  onTrackRemote,
  onPurgeLocalContact,
  initialTrackQuery,
}) => {
  // Form fields
  const [salutation, setSalutation] = useState('श्री');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [taluka, setTaluka] = useState('');
  const [centerName, setCenterName] = useState('');
  const [familyMembers, setFamilyMembers] = useState('');
  const [hobby, setHobby] = useState('');
  const [education, setEducation] = useState('');
  const [professionalQualification, setProfessionalQualification] = useState('');
  const [professional, setProfessional] = useState('');
  const [customProfessional, setCustomProfessional] = useState('');
  
  // Passport photo (<200KB base64) with interactive cropper & live ID card preview
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoSizeKb, setPhotoSizeKb] = useState<number>(0);
  const [photoError, setPhotoError] = useState<string>('');
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
  const [rawCropPhotoSrc, setRawCropPhotoSrc] = useState<string>('');
  const [showPhotoCropModal, setShowPhotoCropModal] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Question: आपण सध्या संघटनेचे पदाधिकारी आहात काय?
  const [isOfficial, setIsOfficial] = useState<boolean>(false);
  const [officialDistrict, setOfficialDistrict] = useState<string>('');
  const [officialPost, setOfficialPost] = useState<string>('');
  const [officialTaluka, setOfficialTaluka] = useState<string>('');
  const [selectedOfficialId, setSelectedOfficialId] = useState<string>('');

  // Loaded officials & state/district leaders for automatic matching & Official ID card
  const [allOfficials, setAllOfficials] = useState<OfficialMember[]>([]);
  const [allLeaders, setAllLeaders] = useState<Leader[]>(() => {
    try {
      const stored = localStorage.getItem('mahasangh_dynamic_leadership_v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_AUTHORITATIVE_LEADERS;
  });

  // Submission & Tracking
  const [submittedApp, setSubmittedApp] = useState<MembershipApplication | null>(null);
  const [showPaymentModal, setShowPaymentModal] = useState<boolean>(false);
  const [pendingApp, setPendingApp] = useState<MembershipApplication | null>(null);
  const submittedAppRef = useRef<HTMLDivElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [lastTrackedQuery, setLastTrackedQuery] = useState('');
  const [searchResult, setSearchResult] = useState<MembershipApplication | null | 'not_found'>(null);
  const [trackedOfficial, setTrackedOfficial] = useState<OfficialIdCardData | null>(null);
  const [isDownloadingCert, setIsDownloadingCert] = useState<boolean>(false);
  const [isDownloadingOfficialCard, setIsDownloadingOfficialCard] = useState<boolean>(false);
  const [cardDownloadError, setCardDownloadError] = useState<string>('');
  const [isTrackingStatus, setIsTrackingStatus] = useState<boolean>(false);

  // Self-service Appointment Letter PDF download (Email verification + missing-email registration)
  const [letterPanelOpen, setLetterPanelOpen] = useState<boolean>(false);
  const [letterTargetMobile, setLetterTargetMobile] = useState<string>('');
  const [isCheckingLetterEmail, setIsCheckingLetterEmail] = useState<boolean>(false);
  const [letterHasRegisteredEmail, setLetterHasRegisteredEmail] = useState<boolean | null>(null);
  const [letterEmailInput, setLetterEmailInput] = useState<string>('');
  const [letterEmailError, setLetterEmailError] = useState<string>('');
  const [letterSuccessMsg, setLetterSuccessMsg] = useState<string>('');
  const [isDownloadingLetterPdf, setIsDownloadingLetterPdf] = useState<boolean>(false);
  const [formAlert, setFormAlert] = useState<string>('');
  const [declarationAccepted, setDeclarationAccepted] = useState<boolean>(false);
  const [isRazorpayLoading, setIsRazorpayLoading] = useState<boolean>(false);
  const [razorpayError, setRazorpayError] = useState<string>('');
  const [isCheckingPaymentStatus, setIsCheckingPaymentStatus] = useState<boolean>(false);
  const [paymentStatusNotice, setPaymentStatusNotice] = useState<string>('');
  const [isSubmittingForm, setIsSubmittingForm] = useState<boolean>(false);
  const [existingPendingMatch, setExistingPendingMatch] = useState<{
    app: MembershipApplication;
    matchedBy: 'phone' | 'email' | 'name';
  } | null>(null);
  const [emailDeliveryStatus, setEmailDeliveryStatus] = useState<'idle' | 'sending' | 'sent' | 'skipped'>('idle');
  const [emailDeliveryAddress, setEmailDeliveryAddress] = useState<string>('');
  const directorySectionRef = useRef<HTMLDivElement | null>(null);
  const trackSectionRef = useRef<HTMLDivElement | null>(null);
  const correctionSectionRef = useRef<HTMLDivElement | null>(null);
  const formSectionRef = useRef<HTMLDivElement | null>(null);
  const [activeJumpTab, setActiveJumpTab] = useState<'directory' | 'track' | 'correction' | 'register'>('directory');
  const initialTrackRanRef = useRef<boolean>(false);

  // Inline member correction verification state (Mobile + Exact Email)
  const [correctionPhone, setCorrectionPhone] = useState('');
  const [correctionEmail, setCorrectionEmail] = useState('');
  const [isVerifyingCorrection, setIsVerifyingCorrection] = useState(false);
  const [correctionError, setCorrectionError] = useState('');
  const [correctionNotice, setCorrectionNotice] = useState('');
  const [verifiedCorrectionSession, setVerifiedCorrectionSession] = useState<{
    member: MembershipApplication;
    eligibility: MemberChangeEligibility;
    verifyToken: string;
    verifiedPhone: string;
    verifiedEmail: string;
  } | null>(null);

  const handleVerifyMemberForCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setCorrectionError('');
    setCorrectionNotice('');

    const cleanPhone = normalizeVerifyPhone(correctionPhone);
    const cleanEmail = normalizeVerifyEmail(correctionEmail);

    if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setCorrectionError('मोबाईल नंबर जुळत नाही किंवा चुकीचा आहे. कृपया वैध १० अंकी मोबाईल नंबर प्रविष्ट करा.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setCorrectionError('ईमेल आयडी जुळत नाही किंवा चुकीचा आहे. कृपया अचूक ईमेल आयडी प्रविष्ट करा.');
      return;
    }

    setIsVerifyingCorrection(true);
    try {
      const res = await fetch('/api/member-change-requests/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, email: cleanEmail }),
      });
      const data = await res.json().catch(() => ({}));

      // Production MySQL path
      if (res.ok && data?.status === 'ok' && data?.member) {
        const matchedMember = data.member as MembershipApplication;
        const nextEligibility: MemberChangeEligibility = data.eligibility || {
          eligible: true,
          isFirstTime: true,
          approvedCount: 0,
          hasPending: false,
          cooldownDaysRemaining: 0,
        };
        if (!nextEligibility.eligible) {
          setCorrectionNotice(
            nextEligibility.hasPending
              ? 'आपली दुरुस्ती विनंती आधीच मंजुरीसाठी प्रलंबित आहे.'
              : `आपली मागील दुरुस्ती नुकतीच मंजूर झाली आहे. पुढील विनंती ${toEnglishDigits(
                  nextEligibility.cooldownDaysRemaining
                )} दिवसांनंतर करता येईल.`
          );
          return;
        }
        setVerifiedCorrectionSession({
          member: matchedMember,
          eligibility: nextEligibility,
          verifyToken: String(data.verifyToken || ''),
          verifiedPhone: cleanPhone,
          verifiedEmail: cleanEmail,
        });
        return;
      }

      // Preview / Non-MySQL fallback path
      if (res.ok && data?.status === 'fallback_local') {
        const candidateMap = new Map<string, MembershipApplication>();
        for (const app of applications) {
          if (app && app.id) candidateMap.set(app.id, app);
        }
        if (onTrackRemote) {
          try {
            const remoteMatch = await onTrackRemote(cleanPhone);
            if (remoteMatch && remoteMatch.id) {
              candidateMap.set(remoteMatch.id, remoteMatch);
            }
          } catch {
            // Continue with already-loaded candidates
          }
        }

        const localMatch = matchMemberCredentials(
          Array.from(candidateMap.values()),
          cleanPhone,
          cleanEmail
        );
        if (!localMatch.ok) {
          setCorrectionError(localMatch.message);
          return;
        }

        const matchedMember = localMatch.member;
        let nextEligibility: MemberChangeEligibility = {
          eligible: true,
          isFirstTime: true,
          approvedCount: 0,
          hasPending: false,
          cooldownDaysRemaining: 0,
        };

        try {
          const statusRes = await fetch('/api/member-change-requests/status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              applicationId: matchedMember.id,
              memberNumber: matchedMember.memberNumber,
              phone: matchedMember.phone,
            }),
          });
          if (statusRes.ok) {
            const statusData = await statusRes.json().catch(() => ({}));
            if (statusData?.eligibility) {
              nextEligibility = statusData.eligibility;
            }
          }
        } catch {
          // Proceed with default eligibility on transient status failure
        }

        if (!nextEligibility.eligible) {
          setCorrectionNotice(
            nextEligibility.hasPending
              ? 'आपली दुरुस्ती विनंती आधीच मंजुरीसाठी प्रलंबित आहे.'
              : `आपली मागील दुरुस्ती नुकतीच मंजूर झाली आहे. पुढील विनंती ${toEnglishDigits(
                  nextEligibility.cooldownDaysRemaining
                )} दिवसांनंतर करता येईल.`
          );
          return;
        }

        setVerifiedCorrectionSession({
          member: matchedMember,
          eligibility: nextEligibility,
          verifyToken: '',
          verifiedPhone: cleanPhone,
          verifiedEmail: cleanEmail,
        });
        return;
      }

      setCorrectionError(
        data?.message || 'मोबाईल नंबर किंवा ईमेल आयडी जुळत नाही. कृपया अचूक माहिती प्रविष्ट करा.'
      );
    } catch {
      setCorrectionError('सर्व्हरशी संपर्क होऊ शकला नाही. कृपया इंटरनेट तपासून पुन्हा प्रयत्न करा.');
    } finally {
      setIsVerifyingCorrection(false);
    }
  };

  const handleStartRazorpayCheckout = (app: MembershipApplication) => {
    setIsRazorpayLoading(true);
    setRazorpayError('');
    setPaymentStatusNotice('');

    initiateRazorpayPayment({
      amount: 226,
      applicationId: app.id,
      fullName: app.fullName,
      phone: app.phone,
      email: app.email,
      district: app.district,
      onSuccess: (paymentId, orderId, _signature, approvedFromServer, paymentProofToken) => {
        setIsRazorpayLoading(false);
        handleConfirmPaymentCompleted(app, {
          paymentId,
          orderId,
          approvedFromServer,
          paymentProofToken,
        });
      },
      onError: (err) => {
        setIsRazorpayLoading(false);
        setRazorpayError(err);
      },
      onDismiss: () => {
        setIsRazorpayLoading(false);
      }
    });
  };

  // Available talukas dynamically populated based on selected district
  const availableTalukas = useMemo(() => {
    if (!district) return [];
    const trimmed = district.trim();
    if (DISTRICT_TALUKAS_MAP[trimmed]) return DISTRICT_TALUKAS_MAP[trimmed];
    const alt1 = trimmed.replace('शी', 'शि');
    if (DISTRICT_TALUKAS_MAP[alt1]) return DISTRICT_TALUKAS_MAP[alt1];
    const alt2 = trimmed.replace('शि', 'शी');
    if (DISTRICT_TALUKAS_MAP[alt2]) return DISTRICT_TALUKAS_MAP[alt2];
    for (const [dKey, list] of Object.entries(DISTRICT_TALUKAS_MAP)) {
      if (dKey.includes(trimmed) || trimmed.includes(dKey)) return list;
    }
    return [];
  }, [district]);

  // Scroll to submission banner at bottom when submittedApp is set
  useEffect(() => {
    if (submittedApp && submittedAppRef.current) {
      submittedAppRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [submittedApp]);

  // Load officials & state/district leaders for automatic matching and Official ID cards
  useEffect(() => {
    fetchOfficials(false)
      .then((data) => setAllOfficials(data))
      .catch((err) => console.warn('Could not load officials for membership form:', err));

    fetchDynamicLeaders(false)
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setAllLeaders(data);
        }
      })
      .catch((err) => console.warn('Could not load leaders for official ID lookup:', err));

    const onLeadershipUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (Array.isArray(detail) && detail.length > 0) {
        setAllLeaders(detail);
      } else {
        fetchDynamicLeaders(true)
          .then((data) => {
            if (Array.isArray(data) && data.length > 0) setAllLeaders(data);
          })
          .catch(() => {});
      }
    };
    window.addEventListener('mahasangh_leadership_updated', onLeadershipUpdated);
    return () => window.removeEventListener('mahasangh_leadership_updated', onLeadershipUpdated);
  }, []);

  // Re-evaluate matched official whenever leaders/officials hydrate after an active Track Status lookup
  useEffect(() => {
    if (!lastTrackedQuery && (!searchResult || searchResult === 'not_found')) return;
    const memberObj = searchResult && searchResult !== 'not_found' ? searchResult : null;
    const resolved = resolveOfficialIdCardForQuery({
      queryPhone: lastTrackedQuery,
      member: memberObj,
      allLeaders,
      allOfficials,
    });
    setTrackedOfficial(resolved);
    if (resolved && searchResult === 'not_found') {
      setSearchResult(null);
    }
  }, [allOfficials, allLeaders, lastTrackedQuery, searchResult]);

  // Auto-run lookup if landed via ?track=... link (e.g. from approval email)
  useEffect(() => {
    if (!initialTrackQuery || initialTrackRanRef.current) return;
    initialTrackRanRef.current = true;
    const clean = toEnglishDigits(initialTrackQuery.trim());
    if (!clean) return;
    setSearchQuery(clean);
    runTrackLookup(clean).then(() => {
      setTimeout(() => {
        trackSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrackQuery]);

  // Officials belonging to selected officialDistrict
  const matchingDistrictOfficials = useMemo(() => {
    if (!officialDistrict) return [];
    return allOfficials.filter((o) => {
      if (o.district === officialDistrict) return true;
      if (
        (officialDistrict === 'अहिल्यानगर' && o.district === 'अहमदनगर') ||
        (officialDistrict === 'अहमदनगर' && o.district === 'अहिल्यानगर')
      ) {
        return true;
      }
      return false;
    });
  }, [allOfficials, officialDistrict]);

  // Standard Post options
  const OFFICIAL_POST_OPTIONS = [
    'जिल्हाध्यक्ष',
    'जिल्हा कार्याध्यक्ष',
    'जिल्हा सरचिटणीस',
    'जिल्हा उपाध्यक्ष',
    'जिल्हा सहचिटणीस',
    'जिल्हा प्रसिद्धीप्रमुख',
    'जिल्हा कोषाध्यक्ष',
    'जिल्हा सल्लागार',
    'जिल्हा संघटक',
    'तालुका अध्यक्ष',
    'तालुका सरचिटणीस',
    'तालुका उपाध्यक्ष',
    'तालुका प्रतिनिधी',
    'राज्य कार्यकारिणी सदस्य',
    'विभागीय समन्वयक'
  ];

  // Helper to detect any English alphabets in text inputs
  const hasEnglishLetters = (val: string): boolean => {
    return /[a-zA-Z]/.test(val || '');
  };

  // Handle Photo selection: open interactive passport cropper locked to exact ID card aspect ratio
  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhotoError('');
    const inputEl = e.target;
    const file = inputEl.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setPhotoError('कृपया वैध फोटो फाईल (JPG किंवा PNG) निवडा.');
      inputEl.value = '';
      return;
    }

    try {
      const reader = new FileReader();
      reader.onload = () => {
        const resultUrl = typeof reader.result === 'string' ? reader.result : '';
        if (resultUrl) {
          setRawCropPhotoSrc(resultUrl);
          setShowPhotoCropModal(true);
        }
      };
      reader.onerror = () => {
        setPhotoError('फोटो वाचताना त्रुटी आली. कृपया पुन्हा प्रयत्न करा.');
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setPhotoError(err?.message || 'फोटो प्रोसेस करताना त्रुटी आली. कृपया पुन्हा प्रयत्न करा.');
    } finally {
      inputEl.value = '';
    }
  };

  // Upload the exact cropped 360x440 passport photo
  const handleConfirmCroppedPhoto = async (croppedFile: File) => {
    setShowPhotoCropModal(false);
    setPhotoError('');
    setIsUploadingPhoto(true);
    try {
      const result = await uploadCompressedPhotoToCloudinaryOrFallback(croppedFile, 360, 440, 0.78);
      setPhotoDataUrl(result.urlOrBase64);
      setPhotoSizeKb(result.sizeKb);
    } catch (err: any) {
      setPhotoError(err?.message || 'फोटो प्रोसेस करताना त्रुटी आली. कृपया पुन्हा प्रयत्न करा.');
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  // When an official is selected from the dropdown, auto-fill details
  const handleSelectOfficialFromList = (officialId: string) => {
    setSelectedOfficialId(officialId);
    if (!officialId) return;

    const matched = matchingDistrictOfficials.find((m) => m.id === officialId);
    if (matched) {
      if (matched.salutation) setSalutation(matched.salutation.replace('.', ''));
      const combinedName = [matched.firstName, matched.middleName, matched.lastName].filter(Boolean).join(' ');
      setFullName(combinedName);
      if (matched.mobile) setPhone(matched.mobile);
      const normalizedCadre = normalizeOfficialCadre(matched.currentCadre);
      if (
        normalizedCadre &&
        (OFFICIAL_CADRES as readonly string[]).includes(normalizedCadre)
      ) {
        setProfessional(normalizedCadre);
      } else {
        setProfessional('');
      }
      if (matched.appointedPost) setOfficialPost(matched.appointedPost);
      if (matched.taluka) {
        setOfficialTaluka(matched.taluka);
        setTaluka(matched.taluka);
      }
      if (matched.district) {
        setDistrict(matched.district);
        setOfficialDistrict(matched.district);
      }
      if (matched.workingPlace) {
        setAddress(matched.workingPlace);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingForm) return;
    setFormAlert('');
    setExistingPendingMatch(null);

    if (!salutation || !fullName.trim() || !phone.trim() || !email.trim() || !address.trim() || !education.trim() || !professionalQualification.trim() || !professional.trim() || !district || !taluka || (taluka && !centerName.trim())) {
      setFormAlert('कृपया सर्व आवश्यक (*) माहिती (ई-मेल, जिल्हा, तालुका व कार्यरत केंद्राच्या नावासह) अचूकपणे निवडा व भरा.');
      window.scrollTo({ top: 380, behavior: 'smooth' });
      return;
    }

    const marathiRegex = /[\u0900-\u097F]/;
    if (!marathiRegex.test(fullName.trim()) || !marathiRegex.test(centerName.trim())) {
      setFormAlert('कृपया आपले नाव आणि केंद्राचे नाव मराठीतच भरा (कृपया मराठी देवनागरी लिपीचा वापर करा).');
      window.scrollTo({ top: 380, behavior: 'smooth' });
      return;
    }

    const cleanPhone = toEnglishDigits(phone.trim()).replace(/\D/g, '').slice(-10);
    if (cleanPhone.length !== 10) {
      setFormAlert('कृपया 10 अंकी वैध मोबाईल नंबर प्रविष्ट करा.');
      window.scrollTo({ top: 380, behavior: 'smooth' });
      return;
    }

    const normalizedName = fullName.trim().replace(/\s+/g, ' ');
    const normalizedNameLower = normalizedName.toLowerCase();
    const userEnteredEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(userEnteredEmail) || /^\d{10}@mahasangh\.in$/i.test(userEnteredEmail)) {
      setFormAlert('कृपया वैध ई-मेल पत्ता (Email) प्रविष्ट करा — आपले सदस्यत्व मंजूर झाल्यावर अभिनंदन व सदस्य क्रमांक या ई-मेलवर पाठवला जाईल.');
      window.scrollTo({ top: 380, behavior: 'smooth' });
      return;
    }
    const cleanEmail = userEnteredEmail;

    setIsSubmittingForm(true);
    try {
      // 1. Verify against live Firestore server first (absolute source of truth; ignores stale local cache & deleted/rejected docs)
      const remoteResult = await findExistingApplicationInFirestore({
        phone: cleanPhone,
        email: userEnteredEmail,
        fullName: normalizedName,
      });

      let matchedApp: MembershipApplication | null = remoteResult.match ? remoteResult.match.app : null;
      let matchedBy: 'phone' | 'email' | 'name' = remoteResult.match ? remoteResult.match.matchedBy : 'phone';

      if (!matchedApp) {
        if (remoteResult.verifiedFromServer) {
          // Live Firestore confirmed zero active records -> self-heal any stale local cache/state for this contact
          purgeStaleApplicationFromCachesByContact({ phone: cleanPhone, email: userEnteredEmail });
          onPurgeLocalContact?.({ phone: cleanPhone, email: userEnteredEmail });
        } else {
          // Offline / network fallback only: check active local records without blocking on rejected/name-only
          const localMatch = pickActiveDuplicateMatch(applications, {
            phone: cleanPhone,
            email: userEnteredEmail,
          });
          if (localMatch) {
            matchedApp = localMatch.app;
            matchedBy = localMatch.matchedBy;
          }
        }
      }

      if (matchedApp) {
        const matchLabel =
          matchedBy === 'phone'
            ? `हा मोबाईल नंबर (${cleanPhone})`
            : matchedBy === 'email'
              ? `हा ई-मेल (${userEnteredEmail})`
              : `हे नाव (${normalizedName})`;

        if (matchedApp.status === 'approved') {
          setFormAlert(
            `${matchLabel} वापरून आपला फॉर्म यापूर्वीच भरलेला असून सदस्यत्व मंजूर आहे (सदस्य क्र.: ${matchedApp.memberNumber || ''}). नवीन फॉर्म भरण्याची आवश्यकता नाही — आपण वरील 'अर्जाची स्थिती तपासा' मधून आपले आय-कार्ड डाऊनलोड करू शकता.`
          );
          window.scrollTo({ top: 380, behavior: 'smooth' });
          return;
        } else {
          // Pending application already exists: block duplicate creation and let user pay for existing app
          setExistingPendingMatch({ app: matchedApp, matchedBy });
          setFormAlert(
            `${matchLabel} वापरून आपला फॉर्म यापूर्वीच भरलेला आहे (अर्ज संदर्भ क्र.: ${matchedApp.applicationNumber}, नाव: ${matchedApp.fullName}), परंतु ₹226.00 पेमेंट अद्याप पूर्ण झालेले नाही. कृपया नवीन फॉर्म न भरता या अर्जाचे पेमेंट पूर्ण करा.`
          );
          setPendingApp(matchedApp);
          setShowPaymentModal(true);
          return;
        }
      }

      if (isUploadingPhoto) {
        setFormAlert('फोटो अपलोड होत आहे, कृपया २ सेकंद थांबा आणि पुन्हा सबमिट करा.');
        window.scrollTo({ top: 420, behavior: 'smooth' });
        return;
      }

      if (!photoDataUrl) {
        setFormAlert('कृपया आपला पासपोर्ट आकाराचा फोटो निवडा.');
        window.scrollTo({ top: 420, behavior: 'smooth' });
        return;
      }

      if (!declarationAccepted) {
        setFormAlert('कृपया खालील "सदस्यत्व स्वयंघोषणापत्र" या चौकटीवर (Checkbox) टिक करा.');
        return;
      }

      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const newApp: MembershipApplication = {
        id: `app-${Date.now()}`,
        applicationNumber: `MS-2026-${randomSuffix}`,
        salutation,
        gender: deriveGenderFromSalutation(salutation),
        fullName: normalizedName,
        phone: cleanPhone,
        email: cleanEmail,
        address: address.trim(),
        district: district,
        taluka: taluka,
        centerName: centerName.trim(),
        familyMembers: toEnglishDigits(familyMembers.trim()),
        hobby: hobby.trim(),
        education,
        professionalQualification,
        professional: normalizeOfficialCadre(professional),
        status: 'pending',
        createdAt: new Date().toISOString(),
        photo: photoDataUrl,
        isOfficial,
        officialPost: isOfficial ? officialPost : undefined,
        officialDistrict: isOfficial ? officialDistrict : undefined,
        officialTaluka: isOfficial ? officialTaluka : undefined,
        paymentConfirmed: false,
      };

      // Await Firestore save BEFORE opening Razorpay payment modal so record is guaranteed saved
      await onAddApplication(newApp);
      setPendingApp(newApp);
      setShowPaymentModal(true);
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleConfirmPaymentCompleted = async (
    targetApp: MembershipApplication,
    verifiedPayment: {
      paymentId: string;
      orderId?: string;
      approvedFromServer?: Partial<MembershipApplication> | null;
      paymentProofToken?: string;
    }
  ) => {
    const appToApprove = targetApp;
    if (!appToApprove) return;

    const nowIso = new Date().toISOString();
    const serverApp = verifiedPayment.approvedFromServer;

    let finalApp: MembershipApplication;
    if (serverApp && serverApp.status === 'approved' && serverApp.memberNumber) {
      finalApp = {
        ...appToApprove,
        ...serverApp,
        status: 'approved',
        paymentConfirmed: true,
        paymentRef: serverApp.paymentRef || verifiedPayment.paymentId || appToApprove.paymentRef,
      };
    } else {
      // Server verified signature; run single atomic Firestore transaction (idempotent if Webhook already approved)
      const { status: _ignoredStatus, memberNumber: _ignoredNo, ...profileFields } = appToApprove;
      const atomicResult = await approveApplicationAtomicInFirestore({
        appId: appToApprove.id,
        district: appToApprove.district,
        paymentProofToken: verifiedPayment.paymentProofToken,
        extraUpdates: {
          ...profileFields,
          paymentConfirmed: true,
          paymentRef: verifiedPayment.paymentId,
          razorpayPaymentId: verifiedPayment.paymentId,
          razorpayOrderId: verifiedPayment.orderId || '',
        },
      });
      finalApp = {
        ...appToApprove,
        ...atomicResult.application,
        status: 'approved',
        memberNumber: atomicResult.memberNumber,
        approvedAt: atomicResult.application.approvedAt || nowIso,
        paymentConfirmed: true,
        paymentRef: atomicResult.application.paymentRef || verifiedPayment.paymentId,
      };
    }

    await onAddApplication(finalApp, { skipFirestore: true });
    addApprovedMemberToCache(finalApp);
    setSubmittedApp(finalApp);
    setPendingApp(null);
    setShowPaymentModal(false);
    setPaymentStatusNotice('');

    // If searchResult was pending, update searchResult to approved so user immediately sees approved card
    if (searchResult && typeof searchResult !== 'string' && searchResult.id === appToApprove.id) {
      setSearchResult(finalApp);
    }

    // Automatically email official congratulations & member number to the member (non-blocking)
    const memberEmail = (finalApp.email || '').trim();
    const hasRealEmail =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(memberEmail) && !/^\d{10}@mahasangh\.in$/i.test(memberEmail);

    if (hasRealEmail) {
      setEmailDeliveryAddress(memberEmail);
      setEmailDeliveryStatus('sending');
      (async () => {
        try {
          const resp = await fetch('/api/email/send-approval-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              applicationId: finalApp.id,
              appId: finalApp.id,
              toEmail: memberEmail,
              fullName: finalApp.fullName,
              salutation: finalApp.salutation,
              memberNumber: finalApp.memberNumber,
              applicationNumber: finalApp.applicationNumber,
              district: finalApp.district,
              professional: finalApp.professional,
            }),
          });
          const data = await resp.json().catch(() => ({}));
          if (resp.ok && (data.sent || data.alreadySent)) {
            setEmailDeliveryStatus('sent');
            setSubmittedApp((prev) =>
              prev && prev.id === finalApp.id ? { ...prev, welcomeEmailSent: true } : prev
            );
          } else {
            setEmailDeliveryStatus('skipped');
          }
        } catch (emailErr) {
          console.warn('Auto approval email delivery notice:', emailErr);
          setEmailDeliveryStatus('skipped');
        }
      })();
    } else {
      setEmailDeliveryStatus('idle');
    }

    // Reset Form
    setFullName('');
    setPhone('');
    setEmail('');
    setAddress('');
    setDistrict('');
    setTaluka('');
    setCenterName('');
    setFamilyMembers('');
    setHobby('');
    setEducation('');
    setProfessionalQualification('');
    setProfessional('');
    setPhotoDataUrl('');
    setRawCropPhotoSrc('');
    setShowPhotoCropModal(false);
    setPhotoSizeKb(0);
    setIsOfficial(false);
    setOfficialDistrict('');
    setOfficialPost('');
    setOfficialTaluka('');
    setSelectedOfficialId('');
    setDeclarationAccepted(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const runTrackLookup = async (rawInput: string) => {
    const rawTrimmed = toEnglishDigits(rawInput.trim());
    const query = rawTrimmed.toLowerCase();
    if (!query) return;

    const queryDigits = query.replace(/\D/g, '');
    setIsTrackingStatus(true);
    setCardDownloadError('');
    setLastTrackedQuery(rawTrimmed);
    setLetterPanelOpen(false);
    setLetterHasRegisteredEmail(null);
    setLetterEmailInput('');
    setLetterEmailError('');
    setLetterSuccessMsg('');

    try {
      const isExactIdentifierQuery =
        queryDigits.length >= 10 ||
        /^ms[\/-]/i.test(rawTrimmed) ||
        /^app-/i.test(rawTrimmed);

      // Ensure official & leadership directories are hydrated so matching is always authoritative
      const [officialsList, leadersList] = await Promise.all([
        allOfficials.length > 0
          ? Promise.resolve(allOfficials)
          : fetchOfficials(false).then((list) => {
              if (list.length > 0) setAllOfficials(list);
              return list;
            }).catch(() => allOfficials),
        allLeaders.length > 0
          ? Promise.resolve(allLeaders)
          : fetchDynamicLeaders(false).then((list) => {
              if (list.length > 0) setAllLeaders(list);
              return list;
            }).catch(() => allLeaders),
      ]);

      let foundMember: MembershipApplication | null = null;

      // 1. Always check Firestore/MySQL targeted query first so admin-edited / deleted details are authoritative!
      if (onTrackRemote) {
        const foundRemote = await onTrackRemote(rawTrimmed);
        if (foundRemote) {
          foundMember = foundRemote;
        }
      }

      // 2. Fallback to local active records (handles partial Marathi name search or offline mode)
      if (!foundMember && (!onTrackRemote || !isExactIdentifierQuery)) {
        const localMatches = applications.filter((a) => {
          if (!isBlockingApplicationStatus(a.status)) return false;
          const appNoMatch = a.applicationNumber && a.applicationNumber.toLowerCase() === query;
          const memberNoMatch = a.memberNumber && a.memberNumber.toLowerCase() === query;
          const phoneClean = a.phone ? a.phone.replace(/\D/g, '') : '';
          const phoneMatch = queryDigits.length >= 6 && phoneClean.includes(queryDigits);
          const nameMatch = a.fullName && a.fullName.toLowerCase().includes(query);
          return appNoMatch || memberNoMatch || phoneMatch || nameMatch;
        });

        if (localMatches.length > 0) {
          foundMember = localMatches.find((m) => m.status === 'approved') || localMatches[0];
        }
      }

      // 3. Cross-check against all 3 official directories (राज्य पदाधिकारी, जिल्हा पदाधिकारी, जिल्हा कार्यकारिणी)
      const matchedOfficial = resolveOfficialIdCardForQuery({
        queryPhone: rawTrimmed,
        member: foundMember,
        allLeaders: leadersList,
        allOfficials: officialsList,
      });

      setTrackedOfficial(matchedOfficial);
      if (foundMember) {
        setSearchResult(foundMember);
      } else if (matchedOfficial) {
        setSearchResult(null);
      } else {
        setSearchResult('not_found');
      }
    } finally {
      setIsTrackingStatus(false);
    }
  };

  const handleTrackStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    await runTrackLookup(searchQuery);
  };

  // Direct High-Definition PDF Download for Approved Membership ID Card
  const handleDownloadApprovedCertificate = async (app: MembershipApplication) => {
    setIsDownloadingCert(true);
    setCardDownloadError('');
    try {
      await generateMembershipCertificatePdf(app);
    } catch (err: any) {
      setCardDownloadError('सदस्यत्व आय-कार्ड डाऊनलोड करताना त्रुटी आली: ' + (err?.message || 'कृपया पुन्हा प्रयत्न करा.'));
    } finally {
      setIsDownloadingCert(false);
    }
  };

  // Direct High-Definition PDF Download for Official ID Card (पदाधिकारी आय-कार्ड)
  const handleDownloadOfficialIdCard = async (official: OfficialIdCardData) => {
    setIsDownloadingOfficialCard(true);
    setCardDownloadError('');
    try {
      await generateOfficialIdCardPdf(official);
    } catch (err: any) {
      setCardDownloadError('पदाधिकारी आय-कार्ड डाऊनलोड करताना त्रुटी आली: ' + (err?.message || 'कृपया पुन्हा प्रयत्न करा.'));
    } finally {
      setIsDownloadingOfficialCard(false);
    }
  };

  // Step 1: Open Self-Service Appointment Letter Panel & check whether official has a registered email
  const handleOpenAppointmentLetterDownload = async (official: OfficialIdCardData) => {
    const fallbackMemberPhone =
      searchResult && searchResult !== 'not_found' ? searchResult.phone : '';
    const rawMobile = official.phone || fallbackMemberPhone || lastTrackedQuery || '';
    const mobile10 = toEnglishDigits(rawMobile).replace(/\D/g, '').slice(-10);

    setLetterPanelOpen(true);
    setLetterTargetMobile(mobile10);
    setLetterEmailError('');
    setLetterSuccessMsg('');
    setLetterEmailInput('');

    if (mobile10.length !== 10) {
      setLetterHasRegisteredEmail(null);
      setLetterEmailError('या नोंदीशी वैध १० अंकी मोबाईल क्रमांक जोडलेला नाही. कृपया मोबाईल क्रमांकाने शोध घ्या.');
      return;
    }

    setIsCheckingLetterEmail(true);
    try {
      const res = await fetch('/api/appointment-letter/self-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: mobile10 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success') {
        setLetterHasRegisteredEmail(null);
        setLetterEmailError(
          data?.message || 'पदाधिकारी नियुक्ती तपशील तपासताना त्रुटी आली. कृपया पुन्हा प्रयत्न करा.'
        );
        return;
      }
      setLetterHasRegisteredEmail(Boolean(data.hasRegisteredEmail));
    } catch {
      setLetterHasRegisteredEmail(null);
      setLetterEmailError('सर्व्हरशी संपर्क होऊ शकला नाही. कृपया इंटरनेट तपासून पुन्हा प्रयत्न करा.');
    } finally {
      setIsCheckingLetterEmail(false);
    }
  };

  // Step 2: Verify registered email (or save new email if missing) and immediately download crisp 200-400 KB A4 PDF
  const handleSubmitAppointmentLetterEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = letterEmailInput.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setLetterEmailError('कृपया वैध ईमेल आयडी प्रविष्ट करा (उदा. yourname@gmail.com).');
      return;
    }
    if (letterTargetMobile.length !== 10) {
      setLetterEmailError('वैध १० अंकी मोबाईल क्रमांक उपलब्ध नाही.');
      return;
    }

    setIsDownloadingLetterPdf(true);
    setLetterEmailError('');
    setLetterSuccessMsg('');

    try {
      const res = await fetch('/api/appointment-letter/self-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: letterTargetMobile,
          email: cleanEmail,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || data?.status !== 'success' || !data?.official) {
        setLetterEmailError(
          data?.message ||
            'आपण टाकलेला ईमेल आयडी जुळत नाही. कृपया सदस्यत्व फॉर्म भरताना जोडलेला अचूक ईमेल आयडी प्रविष्ट करा.'
        );
        return;
      }

      const cleanTemplate = sanitizeAppointmentLetterTemplate(data.template);
      const pdfResult = await renderUnifiedAppointmentLetterPdf({
        member: data.official,
        serialNo: Number(data.serialNo || 1),
        template: cleanTemplate,
        maxSizeKb: 390,
      });

      triggerPdfBlobDownload(pdfResult.blob, pdfResult.fileName);

      const sizeKb = Math.max(1, Math.round(pdfResult.blob.size / 1024));
      const serialPadded = String(Number(data.serialNo || 1)).padStart(2, '0');
      if (data.emailUpdated) {
        setLetterHasRegisteredEmail(true);
        setLetterSuccessMsg(
          `आपला नवीन ईमेल आयडी (${cleanEmail}) सिस्टीममध्ये यशस्वीरित्या अद्ययावत झाला असून आपले नियुक्तीपत्र PDF (जावक क्र. MS/2026/${serialPadded} · ${sizeKb} KB) डाऊनलोड झाले आहे!`
        );
      } else {
        setLetterSuccessMsg(
          `ईमेल पडताळणी यशस्वी! आपले वैयक्तिक नियुक्तीपत्र PDF (जावक क्र. MS/2026/${serialPadded} · ${sizeKb} KB) डाऊनलोड झाले आहे.`
        );
      }
    } catch (err: any) {
      setLetterEmailError(
        'नियुक्तीपत्र PDF तयार करताना त्रुटी आली: ' + (err?.message || 'कृपया पुन्हा प्रयत्न करा.')
      );
    } finally {
      setIsDownloadingLetterPdf(false);
    }
  };

  const renderAppointmentLetterVerificationPanel = () => {
    if (!letterPanelOpen) return null;
    const isRegisterNewMode = letterHasRegisteredEmail === false;

    return (
      <div className="mt-3 rounded-lg border-2 border-[#193568] bg-slate-50/90 p-3.5 sm:p-4 space-y-3">
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#851216] shrink-0" />
            <h5 className="font-bold text-sm text-[#193568]">
              {isRegisterNewMode
                ? 'नवीन ईमेल आयडी जोडा व नियुक्तीपत्र डाऊनलोड करा'
                : 'नियुक्तीपत्र डाऊनलोड — नोंदणीकृत ईमेल पडताळणी'}
            </h5>
          </div>
          <button
            type="button"
            onClick={() => {
              setLetterPanelOpen(false);
              setLetterEmailError('');
            }}
            className="p-1 text-slate-500 hover:text-slate-800 rounded cursor-pointer"
            aria-label="बंद करा"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isCheckingLetterEmail ? (
          <div className="text-xs sm:text-sm text-[#193568] font-medium py-2 flex items-center gap-2">
            <Download className="w-4 h-4 animate-spin text-[#df6b16] shrink-0" />
            <span>आपली पदाधिकारी नोंद व ईमेल स्थिती तपासत आहे...</span>
          </div>
        ) : (
          <form onSubmit={handleSubmitAppointmentLetterEmail} className="space-y-3">
            {isRegisterNewMode ? (
              <div className="text-xs sm:text-sm text-amber-950 bg-amber-50 border border-amber-300 rounded-md p-2.5 leading-relaxed">
                <strong>सूचना:</strong> आपला ईमेल आयडी सध्या सिस्टीममध्ये उपलब्ध नाही. कृपया आपला चालू व अचूक नवीन ईमेल आयडी खाली प्रविष्ट करा — तो सिस्टीममध्ये अद्ययावत केला जाईल आणि आपले A4 कलर-प्रिंट नियुक्तीपत्र PDF तत्काळ डाऊनलोड होईल.
              </div>
            ) : (
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                कृपया सदस्यत्व फॉर्म भरताना जोडलेला आपला <strong>रजिस्टर ईमेल आयडी</strong> अचूक प्रविष्ट करा. पडताळणी पूर्ण होताच आपल्या युनिक जावक क्रमांक व पदानिशी तयार केलेले A4 नियुक्तीपत्र PDF (200–400 KB) तत्काळ डाऊनलोड होईल.
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={letterEmailInput}
                  onChange={(e) => {
                    setLetterEmailInput(e.target.value);
                    if (letterEmailError) setLetterEmailError('');
                  }}
                  disabled={isDownloadingLetterPdf || letterHasRegisteredEmail === null}
                  placeholder={
                    isRegisterNewMode
                      ? 'आपला नवीन चालू ईमेल आयडी टाका (उदा. name@gmail.com)'
                      : 'रजिस्टर ईमेल आयडी टाका (उदा. name@gmail.com)'
                  }
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-white border border-slate-300 focus:border-[#193568] rounded-md text-sm font-mono text-slate-900"
                />
              </div>

              <button
                type="submit"
                disabled={
                  isDownloadingLetterPdf ||
                  letterHasRegisteredEmail === null ||
                  !letterEmailInput.trim()
                }
                className="min-h-[44px] px-4 py-2 bg-[#851216] hover:bg-[#6a0e11] text-white font-semibold text-sm rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shrink-0 border border-amber-300/60"
              >
                <Download className={`w-4 h-4 text-amber-200 shrink-0 ${isDownloadingLetterPdf ? 'animate-spin' : ''}`} />
                <span>
                  {isDownloadingLetterPdf
                    ? 'नियुक्तीपत्र तयार होत आहे...'
                    : isRegisterNewMode
                    ? 'ईमेल जोडून PDF डाऊनलोड करा'
                    : 'पडताळणी करून PDF डाऊनलोड करा'}
                </span>
              </button>
            </div>

            {letterEmailError && (
              <div className="p-2.5 rounded-md bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-medium flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{letterEmailError}</span>
              </div>
            )}

            {letterSuccessMsg && (
              <div className="p-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-semibold flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                <span>{letterSuccessMsg}</span>
              </div>
            )}
          </form>
        )}
      </div>
    );
  };

  return (
    <div className="bg-[#f5f7fa] pt-1.5 pb-6">
      <div className="max-w-[1000px] mx-auto px-4">
        {/* Institutional Page Masthead & Standard Portal Navigation Tabs */}
        <div className="mhs-glossy-white border-t-4 border-t-[#193568] rounded-[22px] mb-3 overflow-hidden">
          <div className="px-4 py-2.5 sm:px-6 sm:py-3">
            <h1 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#193568] leading-snug">
              सदस्यत्व नोंदणी व अधिकृत सभासद यादी
            </h1>
          </div>

          {/* Standard Horizontal Portal Section Tabs */}
          <div className="border-t border-slate-200 bg-slate-50 px-2 sm:px-6 flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setActiveJumpTab('directory');
                directorySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={`px-2.5 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeJumpTab === 'directory'
                  ? 'border-[#193568] text-[#193568] bg-white'
                  : 'border-transparent text-slate-600 hover:text-[#193568]'
              }`}
            >
              १. सदस्य यादी
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveJumpTab('track');
                trackSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={`my-1.5 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-bold rounded-md border whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${
                activeJumpTab === 'track'
                  ? 'bg-[#193568] text-white border-[#193568] ring-2 ring-amber-400/70'
                  : 'bg-[#193568]/10 text-[#193568] border-[#193568]/35 hover:bg-[#193568] hover:text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>२. अर्जाची स्थिती तपासा</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveJumpTab('correction');
                correctionSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={`my-1.5 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-bold rounded-md border whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs ${
                activeJumpTab === 'correction'
                  ? 'bg-[#193568] text-white border-[#193568] ring-2 ring-amber-400/70'
                  : 'bg-[#193568]/10 text-[#193568] border-[#193568]/35 hover:bg-[#193568] hover:text-white'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>३. सदस्याची माहिती दुरुस्त करा</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveJumpTab('register');
                formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className={`my-1.5 px-3.5 sm:px-4 py-1.5 text-xs sm:text-sm font-extrabold rounded-md border-2 whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all cursor-pointer shadow-sm ${
                activeJumpTab === 'register'
                  ? 'bg-[#11254a] text-white border-amber-400 ring-2 ring-amber-400/70'
                  : 'bg-[#193568] text-white border-amber-400/80 hover:bg-[#11254a]'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0 text-amber-300" />
              <span>४. नवीन सदस्यत्व अर्ज</span>
            </button>
          </div>
        </div>

        {/* 1. अधिकृत नोंदणीकृत सदस्य यादी */}
        <div ref={directorySectionRef} className="scroll-mt-24">
          <RegisteredMembersDirectory
            applications={applications}
            registeredMembersCount={registeredMembersCount}
          />
        </div>

        {/* 2. अर्जाची स्थिती तपासा (ठळक व सहज नजरेत भरणारा विभाग — पानाच्या #193568 निळ्या व सुवर्ण रंगसंगतीशी सुसंगत) */}
        <div
          ref={trackSectionRef}
          className="scroll-mt-24 mhs-glossy-white rounded-[22px] border-2 border-[#193568] shadow-[0_12px_28px_-12px_rgba(25,53,104,0.22)] mb-8 overflow-hidden"
        >
          <div className="bg-gradient-to-r from-[#193568] to-[#11254a] border-b-2 border-amber-400 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
                <Search className="w-5 h-5 text-amber-300" />
              </div>
              <h3 className="font-serifDevanagari font-extrabold text-lg sm:text-xl text-white leading-tight tracking-tight">
                अर्जाची स्थिती तपासा व आय-कार्ड मिळवा
              </h3>
            </div>
            <span className="text-xs sm:text-sm font-semibold text-amber-200 bg-white/10 border border-white/15 px-3 py-1 rounded-md self-start sm:self-auto">
              मोबाईल क्र. · सदस्य क्र. · अर्ज क्र.
            </span>
          </div>

          <div className="p-5 sm:p-6 bg-[#f4f7fc]/70">
            <div className="flex flex-col gap-3">
              <p className="text-sm sm:text-base text-[#193568] font-bold leading-relaxed">
                आपला १० अंकी मोबाईल नंबर, सदस्य क्रमांक किंवा अर्ज संदर्भ क्रमांक खालील रकान्यात प्रविष्ट करा:
              </p>

              <form onSubmit={handleTrackStatus} className="flex flex-col sm:flex-row gap-2.5 w-full">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#193568]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="उदा. 9876543210 किंवा MS/2026/..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full text-sm sm:text-base text-slate-900 bg-white border-2 border-[#193568]/30 focus:border-[#193568] rounded-md pl-10 pr-4 py-2.5 focus:outline-none shadow-2xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isTrackingStatus}
                  className="bg-[#193568] hover:bg-[#11254a] disabled:opacity-70 text-white text-sm sm:text-base font-bold px-6 py-2.5 rounded-md shrink-0 flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm border border-amber-400/40"
                >
                  <Search className="w-4 h-4 text-amber-300" />
                  <span>{isTrackingStatus ? 'तपासत आहे...' : 'स्थिती तपासा'}</span>
                </button>
              </form>
            </div>

          {cardDownloadError && (
            <div className="mt-3 p-3 bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{cardDownloadError}</span>
            </div>
          )}

          {/* Search Result Card (Membership Record — with Official ID Card option strictly if matched as an official) */}
          {searchResult && searchResult !== 'not_found' && (
            <div className={`mt-4 p-4 sm:p-5 rounded-md border ${
              searchResult.status === 'approved'
                ? 'bg-emerald-50/40 border-emerald-300'
                : 'bg-amber-50/50 border-amber-300'
            }`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  {searchResult.photo || trackedOfficial?.photo ? (
                    <img
                      src={searchResult.photo || trackedOfficial?.photo}
                      alt={searchResult.fullName}
                      className="w-12 h-14 object-cover rounded border border-slate-300 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-14 bg-slate-100 rounded border border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <span className="font-serifDevanagari font-bold text-[#193568] text-lg sm:text-xl block">
                      {searchResult.salutation} {searchResult.fullName}
                    </span>
                    <span className="text-sm text-slate-600">
                      जिल्हा: <strong>{searchResult.district}</strong>
                      {searchResult.taluka && ` · तालुका: ${searchResult.taluka}`}
                      {searchResult.centerName && ` · केंद्र: ${searchResult.centerName}`}
                      {searchResult.professional && ` · संवर्ग: ${normalizeOfficialCadre(searchResult.professional)}`}
                    </span>
                  </div>
                </div>

                <span
                  className={`px-2.5 py-1 rounded text-xs sm:text-sm font-semibold self-start sm:self-auto border ${
                    searchResult.status === 'approved'
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-amber-100 text-amber-900 border-amber-300'
                  }`}
                >
                  {searchResult.status === 'approved' ? 'मंजूर (Approved)' : 'प्रलंबित (Pending)'}
                </span>
              </div>

              {/* Approved View with Direct PDF Download(s) */}
              {searchResult.status === 'approved' ? (
                <div className="mt-4 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-800 text-sm sm:text-base font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>अभिनंदन, आपले आजीवन सदस्यत्व मंजूर करण्यात आले आहे.</span>
                  </div>

                  <div className="bg-white p-3.5 sm:p-4 rounded-md border border-slate-300 text-sm text-slate-700 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="text-slate-500 block text-xs sm:text-sm">अधिकृत आजीवन सदस्य क्रमांक:</span>
                        <strong className="text-base sm:text-lg text-[#193568] font-mono tabular-nums">
                          {searchResult.memberNumber || 'MS/2026/MAHA/0001'}
                        </strong>
                      </div>

                      {trackedOfficial && (
                        <div className="bg-orange-50/80 border border-orange-200 rounded-md px-3 py-1.5">
                          <span className="text-orange-800 block text-xs font-semibold">
                            संघटनेतील अधिकृत पद ({trackedOfficial.jurisdictionSubtitle}):
                          </span>
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 mt-0.5">
                            <strong className="text-sm sm:text-base text-[#9a3412] font-bold">
                              {trackedOfficial.designationTitle}
                            </strong>
                            <span className="text-xs sm:text-sm text-slate-700">
                              नियुक्ती क्र.:{' '}
                              <strong className="font-mono tabular-nums text-[#7c2d12]">
                                {trackedOfficial.appointmentNumber}
                              </strong>
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2.5 pt-1 border-t border-slate-100">
                      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleDownloadApprovedCertificate(searchResult)}
                          disabled={isDownloadingCert}
                          className="bg-[#193568] hover:bg-[#11254a] text-white font-semibold text-sm px-4 py-2.5 rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shadow-2xs"
                        >
                          <Download className={`w-4 h-4 shrink-0 ${isDownloadingCert ? 'animate-spin' : ''}`} />
                          <span>
                            {isDownloadingCert
                              ? 'सदस्यत्व आय-कार्ड तयार होत आहे...'
                              : trackedOfficial
                              ? 'सदस्यत्व आय-कार्ड डाऊनलोड (PDF)'
                              : 'अधिकृत आय-कार्ड डाऊनलोड (PDF)'}
                          </span>
                        </button>

                        {trackedOfficial && (
                          <button
                            type="button"
                            onClick={() => handleDownloadOfficialIdCard(trackedOfficial)}
                            disabled={isDownloadingOfficialCard}
                            className="bg-[#c2410c] hover:bg-[#9a3412] text-white font-semibold text-sm px-4 py-2.5 rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shadow-2xs border border-amber-300/60"
                          >
                            <Award className={`w-4 h-4 text-amber-200 shrink-0 ${isDownloadingOfficialCard ? 'animate-spin' : ''}`} />
                            <span>
                              {isDownloadingOfficialCard
                                ? 'पदाधिकारी आय-कार्ड तयार होत आहे...'
                                : 'पदाधिकारी आय-कार्ड डाऊनलोड (PDF)'}
                            </span>
                          </button>
                        )}
                      </div>

                      {trackedOfficial && (
                        <div>
                          <button
                            type="button"
                            onClick={() => handleOpenAppointmentLetterDownload(trackedOfficial)}
                            disabled={isCheckingLetterEmail}
                            className="w-full sm:w-auto bg-[#851216] hover:bg-[#6a0e11] text-white font-semibold text-sm px-4 py-2.5 rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shadow-2xs border border-amber-300/70"
                          >
                            <FileText className="w-4 h-4 text-amber-200 shrink-0" />
                            <span>नियुक्तीपत्र डाऊनलोड करा (PDF)</span>
                          </button>
                          {renderAppointmentLetterVerificationPanel()}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="text-sm sm:text-base text-amber-950 font-medium bg-amber-50 p-3 rounded-md border border-amber-200 leading-relaxed">
                    आपला अर्ज जतन आहे, परंतु <strong>₹226.00</strong> सदस्यत्व शुल्क अद्याप प्रलंबित आहे. पेमेंट पूर्ण करताच आपले सदस्यत्व आय-कार्ड उपलब्ध होईल.
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPendingApp(searchResult as MembershipApplication);
                        setShowPaymentModal(true);
                        handleStartRazorpayCheckout(searchResult as MembershipApplication);
                      }}
                      disabled={isRazorpayLoading}
                      className="bg-[#193568] hover:bg-[#11254a] disabled:opacity-60 text-white text-sm font-semibold px-4 py-2.5 rounded-md flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>{isRazorpayLoading ? 'पेमेंट खिडकी उघडत आहे...' : 'Razorpay ने ₹226.00 भरा'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingApp(searchResult as MembershipApplication);
                        setShowPaymentModal(true);
                      }}
                      className="bg-white hover:bg-slate-50 text-[#193568] border border-slate-300 text-sm font-semibold px-4 py-2.5 rounded-md flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>पेमेंट पर्याय व स्थिती तपासा</span>
                    </button>
                  </div>

                  {/* If pending member is also an official, allow downloading their Official ID Card & Appointment Letter */}
                  {trackedOfficial && (
                    <div className="bg-orange-50/80 border border-orange-300 rounded-md p-3.5 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-sm text-slate-800">
                          <span className="text-xs font-bold text-[#9a3412] block">
                            अधिकृत पदाधिकारी नोंद आढळली ({trackedOfficial.jurisdictionSubtitle})
                          </span>
                          <strong className="text-base text-[#7c2d12]">{trackedOfficial.designationTitle}</strong>
                          <span className="mx-2 text-slate-400">·</span>
                          <span>
                            नियुक्ती क्र.: <strong className="font-mono tabular-nums">{trackedOfficial.appointmentNumber}</strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadOfficialIdCard(trackedOfficial)}
                          disabled={isDownloadingOfficialCard}
                          className="bg-[#c2410c] hover:bg-[#9a3412] text-white font-semibold text-sm px-4 py-2.5 rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          <Award className={`w-4 h-4 text-amber-200 shrink-0 ${isDownloadingOfficialCard ? 'animate-spin' : ''}`} />
                          <span>
                            {isDownloadingOfficialCard
                              ? 'पदाधिकारी आय-कार्ड तयार होत आहे...'
                              : 'पदाधिकारी आय-कार्ड डाऊनलोड (PDF)'}
                          </span>
                        </button>
                      </div>

                      <div className="pt-2 border-t border-orange-200/80">
                        <button
                          type="button"
                          onClick={() => handleOpenAppointmentLetterDownload(trackedOfficial)}
                          disabled={isCheckingLetterEmail}
                          className="w-full sm:w-auto bg-[#851216] hover:bg-[#6a0e11] text-white font-semibold text-sm px-4 py-2.5 rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shadow-2xs border border-amber-300/70"
                        >
                          <FileText className="w-4 h-4 text-amber-200 shrink-0" />
                          <span>नियुक्तीपत्र डाऊनलोड करा (PDF)</span>
                        </button>
                        {renderAppointmentLetterVerificationPanel()}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Direct Official Result Card (When matched as राज्य/जिल्हा पदाधिकारी or जिल्हा कार्यकारिणी without a membership application yet) */}
          {!searchResult && trackedOfficial && (
            <div className="mt-4 p-4 sm:p-5 rounded-md border-2 border-orange-300 bg-orange-50/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-orange-200">
                <div className="flex items-center gap-3">
                  {trackedOfficial.photo ? (
                    <img
                      src={trackedOfficial.photo}
                      alt={trackedOfficial.displayName}
                      className="w-12 h-14 object-cover rounded border border-orange-300 shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-14 bg-orange-100/70 rounded border border-orange-200 flex items-center justify-center text-orange-700 shrink-0">
                      <ImageIcon className="w-5 h-5" />
                    </div>
                  )}
                  <div>
                    <span className="font-serifDevanagari font-bold text-[#7c2d12] text-lg sm:text-xl block">
                      {trackedOfficial.displayName}
                    </span>
                    <span className="text-sm text-slate-700">
                      पद: <strong className="text-[#9a3412]">{trackedOfficial.designationTitle}</strong>
                      {' · '}
                      <strong>{trackedOfficial.jurisdictionSubtitle}</strong>
                    </span>
                  </div>
                </div>

                <span className="px-2.5 py-1 rounded text-xs sm:text-sm font-semibold self-start sm:self-auto bg-[#c2410c] text-white border border-[#9a3412]">
                  अधिकृत पदाधिकारी
                </span>
              </div>

              <div className="mt-4 bg-white p-3.5 sm:p-4 rounded-md border border-orange-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="text-slate-500 block text-xs sm:text-sm">नियुक्ती क्रमांक:</span>
                    <strong className="text-base sm:text-lg text-[#7c2d12] font-mono tabular-nums">
                      {trackedOfficial.appointmentNumber}
                    </strong>
                    <p className="text-xs text-slate-600 pt-1">
                      टीप: आपली आजीवन सदस्यत्व नोंद अद्याप पूर्ण नसेल, तर खालील फॉर्ममधून नोंदणी करता येईल.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDownloadOfficialIdCard(trackedOfficial)}
                    disabled={isDownloadingOfficialCard}
                    className="bg-[#c2410c] hover:bg-[#9a3412] text-white font-semibold text-sm px-4 py-2.5 rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shrink-0 shadow-2xs border border-amber-300/60"
                  >
                    <Award className={`w-4 h-4 text-amber-200 shrink-0 ${isDownloadingOfficialCard ? 'animate-spin' : ''}`} />
                    <span>
                      {isDownloadingOfficialCard
                        ? 'पदाधिकारी आय-कार्ड तयार होत आहे...'
                        : 'पदाधिकारी आय-कार्ड डाऊनलोड (PDF)'}
                    </span>
                  </button>
                </div>

                <div className="pt-2.5 border-t border-orange-100">
                  <button
                    type="button"
                    onClick={() => handleOpenAppointmentLetterDownload(trackedOfficial)}
                    disabled={isCheckingLetterEmail}
                    className="w-full sm:w-auto bg-[#851216] hover:bg-[#6a0e11] text-white font-semibold text-sm px-4 py-2.5 rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shadow-2xs border border-amber-300/70"
                  >
                    <FileText className="w-4 h-4 text-amber-200 shrink-0" />
                    <span>नियुक्तीपत्र डाऊनलोड करा (PDF)</span>
                  </button>
                  {renderAppointmentLetterVerificationPanel()}
                </div>
              </div>
            </div>
          )}

          {searchResult === 'not_found' && !trackedOfficial && (
            <div className="mt-4 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 text-sm font-medium rounded-md flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>कोणताही अर्ज आढळला नाही. कृपया अचूक १० अंकी मोबाईल नंबर, सदस्य क्रमांक किंवा अर्ज क्रमांक तपासून पुन्हा प्रयत्न करा.</span>
            </div>
          )}
          </div>
        </div>

        {/* 3. सदस्याची माहिती दुरुस्त करा (वेबसाईटच्या #193568 निळ्या व सुवर्ण थीमशी सुसंगत) */}
        <section
          ref={correctionSectionRef}
          aria-labelledby="member-correction-heading"
          className="scroll-mt-24 mhs-glossy-white rounded-[22px] border-2 border-[#193568] shadow-[0_12px_28px_-12px_rgba(25,53,104,0.22)] mb-8 overflow-hidden"
        >
          <div className="bg-gradient-to-r from-[#193568] to-[#11254a] border-b-2 border-amber-400 px-5 py-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-amber-400/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-amber-300" />
            </div>
            <h3
              id="member-correction-heading"
              className="font-serifDevanagari font-extrabold text-lg sm:text-xl text-white leading-tight tracking-tight"
            >
              सदस्याची माहिती दुरुस्त करा
            </h3>
          </div>

          <div className="p-5 sm:p-6 bg-[#f4f7fc]/70">
            <div className="flex flex-col gap-3">
              <p className="text-sm sm:text-base text-[#193568] font-bold leading-relaxed">
                आपला नोंदणीकृत १० अंकी मोबाईल नंबर आणि अचूक ई-मेल आयडी खालील रकान्यात प्रविष्ट करा:
              </p>

              <form
                onSubmit={handleVerifyMemberForCorrection}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 w-full"
              >
                <div className="relative sm:col-span-4">
                  <Phone className="w-4 h-4 text-[#193568]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="correction-verify-phone"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    aria-label="नोंदणीकृत १० अंकी मोबाईल नंबर"
                    placeholder="१० अंकी मोबाईल नंबर"
                    value={correctionPhone}
                    onChange={(e) => {
                      setCorrectionPhone(
                        toEnglishDigits(e.target.value).replace(/[^\d]/g, '').slice(0, 10)
                      );
                      if (correctionError) setCorrectionError('');
                      if (correctionNotice) setCorrectionNotice('');
                    }}
                    className="w-full text-sm sm:text-base font-mono tabular-nums text-slate-900 bg-white border-2 border-[#193568]/30 focus:border-[#193568] rounded-md pl-10 pr-3.5 py-2.5 focus:outline-none shadow-2xs"
                  />
                </div>

                <div className="relative sm:col-span-5">
                  <Mail className="w-4 h-4 text-[#193568]/60 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="correction-verify-email"
                    type="email"
                    maxLength={180}
                    aria-label="नोंदणीकृत अचूक ई-मेल आयडी"
                    placeholder="अचूक ई-मेल आयडी (उदा. name@gmail.com)"
                    value={correctionEmail}
                    onChange={(e) => {
                      setCorrectionEmail(e.target.value);
                      if (correctionError) setCorrectionError('');
                      if (correctionNotice) setCorrectionNotice('');
                    }}
                    className="w-full text-sm sm:text-base text-slate-900 bg-white border-2 border-[#193568]/30 focus:border-[#193568] rounded-md pl-10 pr-3.5 py-2.5 focus:outline-none shadow-2xs"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isVerifyingCorrection}
                  className="sm:col-span-3 bg-[#193568] hover:bg-[#11254a] disabled:opacity-70 text-white text-sm sm:text-base font-bold px-5 py-2.5 rounded-md flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-sm border border-amber-400/40"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>{isVerifyingCorrection ? 'तपासत आहे...' : 'माहिती दुरुस्त करा'}</span>
                </button>
              </form>
            </div>

            {correctionError && (
              <div
                role="alert"
                className="mt-3.5 p-3.5 bg-rose-50 border border-rose-300 text-rose-800 text-sm font-semibold rounded-md flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{correctionError}</span>
              </div>
            )}

            {correctionNotice && (
              <div
                role="status"
                className="mt-3.5 p-3.5 bg-amber-50 border border-amber-300 text-amber-950 text-sm font-semibold rounded-md flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                <span>{correctionNotice}</span>
              </div>
            )}
          </div>
        </section>

        {/* 3. नवीन सदस्यत्व नोंदणी अर्ज Header */}
        <div ref={formSectionRef} className="mhs-glossy-white border-t-4 border-t-[#df6b16] rounded-[22px] p-5 sm:p-6 mb-5">
          <h2 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#193568]">
            नवीन आजीवन सदस्यत्व नोंदणी अर्ज
          </h2>
          <p className="text-base text-slate-600 mt-1.5 leading-relaxed">
            महासंघाचे अधिकृत आजीवन सभासदत्व मिळवण्यासाठी खालील सर्व आवश्यक माहिती अचूक भरा.
          </p>
        </div>

        {/* Main Application Form */}
        <form onSubmit={handleSubmit} className="space-y-5">
          {formAlert && (
            <div className="p-3.5 bg-rose-50 border border-rose-300 text-rose-800 text-sm rounded-md flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formAlert}</span>
            </div>
          )}

          {/* Section 1: Personal Details & Passport Photo Upload with Live Preview */}
          <div className="mhs-glossy-white rounded-[22px] p-5 sm:p-6 space-y-4">
            <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-sky-300/60 via-[#193568] to-sky-300/60" />
            <h2 className="font-serifDevanagari text-lg sm:text-xl font-bold text-[#193568] pb-2.5 border-b border-slate-200/80">
              १. वैयक्तिक माहिती व पासपोर्ट फोटो
            </h2>

            {/* Marathi Language Notice */}
            <div className="bg-amber-50/70 border border-amber-300 px-3.5 py-2.5 rounded-md text-sm sm:text-base text-slate-800 leading-relaxed">
              <strong>सूचना:</strong> अर्जातील वैयक्तिक माहिती (नाव, पत्ता, केंद्राचे नाव व छंद) <strong>फक्त मराठी भाषेतच</strong> भरावी.
            </div>

            {/* Passport Photo Upload, Interactive Crop & Live Sample ID Card Preview Section */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div>
                <label className="font-bold text-[#193568] block mb-1 text-sm sm:text-base">
                  पासपोर्ट फोटो अपलोड व सेट करा <span className="text-[#df6b16]">*</span>
                </label>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  फोटो निवडताच स्क्रीनवर क्रॉप चौकट उघडेल. चेहरा मध्यभागी सेट करून पक्का करा; खालील नमुना आय-कार्डवर आपला फोटो जसाच्या तसा कसा दिसेल हे लगेच पाहता येईल.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                {/* Left: File Upload & Re-crop Controls */}
                <div className="lg:col-span-5 space-y-2.5">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 hover:border-[#193568] bg-white rounded-xl p-4 text-center cursor-pointer transition-colors hover:bg-slate-50"
                  >
                    <Upload className="w-7 h-7 text-[#193568] mx-auto mb-1.5" />
                    <p className="text-sm font-bold text-[#193568]">
                      {photoDataUrl ? 'दुसरा फोटो निवडण्यासाठी क्लिक करा' : 'फोटो निवडण्यासाठी येथे क्लिक करा'}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      JPG / PNG · निवडल्यावर चेहरा क्रॉप करता येईल
                    </p>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoSelect}
                      className="hidden"
                    />
                  </div>

                  {photoDataUrl && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!rawCropPhotoSrc) setRawCropPhotoSrc(photoDataUrl);
                          setShowPhotoCropModal(true);
                        }}
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#193568] hover:bg-[#0b1e36] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-xs transition-colors"
                      >
                        <Crop className="w-3.5 h-3.5 text-amber-300" />
                        <span>फोटो पुन्हा अ‍ॅडजस्ट करा</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0b1e36] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Upload className="w-3.5 h-3.5 text-[#df6b16]" />
                        <span>बदला</span>
                      </button>
                    </div>
                  )}

                  {isUploadingPhoto && (
                    <p className="text-xs sm:text-sm text-[#193568] font-semibold">
                      फोटो प्रक्रिया सुरू आहे...
                    </p>
                  )}
                  {photoError && (
                    <p className="text-xs sm:text-sm text-rose-700 font-semibold">
                      {photoError}
                    </p>
                  )}
                  {photoSizeKb > 0 && !photoError && !isUploadingPhoto && (
                    <p className="text-xs sm:text-sm text-emerald-700 font-semibold flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      फोटो सेट झाला (आकार: {photoSizeKb} KB)
                    </p>
                  )}
                </div>

                {/* Right: Live Mini Sample ID Card Preview (Matches Real PDF Layout & Photo Ratio) */}
                <div className="lg:col-span-7 flex flex-col items-center">
                  <div className="w-full max-w-[390px] rounded-xl overflow-hidden shadow-md border border-slate-300 bg-white select-none">
                    {/* Top Navy Header */}
                    <div className="bg-gradient-to-r from-[#09244f] via-[#133875] to-[#0b2559] px-2.5 py-2 border-b-[2.5px] border-[#d4af37] flex items-center gap-2">
                      <img
                        src="/logo-opt.webp"
                        onError={(ev) => {
                          ev.currentTarget.onerror = null;
                          ev.currentTarget.src = '/logo.png';
                        }}
                        alt="महासंघ मानचिन्ह"
                        className="w-9 h-9 rounded-full border-2 border-[#eab308] bg-white object-contain shrink-0"
                      />
                      <div className="flex-1 text-center leading-tight pr-2">
                        <div className="text-[9px] font-bold text-amber-300">महाराष्ट्र राज्य</div>
                        <div className="font-serifDevanagari text-[13px] sm:text-sm font-black text-white">
                          केंद्रप्रमुख व अधिकारी महासंघ
                        </div>
                        <div className="text-[8px] text-slate-200 font-semibold">
                          नोंदणी क्र. श्रमिक संघ - महा/एनएसके/एन/2427
                        </div>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-2.5 sm:p-3 bg-gradient-to-b from-white to-slate-50/70">
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="flex-1 text-center pl-14">
                          <span className="font-serifDevanagari text-[11px] sm:text-xs font-extrabold text-slate-800">
                            आजीवन सदस्य
                          </span>
                        </div>
                        <div className="text-right leading-none shrink-0">
                          <span className="block text-[8px] font-bold text-slate-600">सदस्य क्र:</span>
                          <span className="block text-[9px] font-mono font-black text-[#091e42]">
                            MS/2026/XXXX
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 sm:gap-3">
                        {/* Exact ID Card Golden-Bordered Passport Photo Ratio (154:189 ≈ 360:440) */}
                        <div
                          onClick={() => {
                            if (photoDataUrl) {
                              if (!rawCropPhotoSrc) setRawCropPhotoSrc(photoDataUrl);
                              setShowPhotoCropModal(true);
                            } else {
                              fileInputRef.current?.click();
                            }
                          }}
                          title={photoDataUrl ? 'फोटो पुन्हा अ‍ॅडजस्ट करा' : 'फोटो अपलोड करा'}
                          className="w-[74px] sm:w-[82px] aspect-[360/440] rounded-lg border-[2.5px] border-[#d4af37] bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center shadow-xs cursor-pointer relative group"
                        >
                          {photoDataUrl ? (
                            <img
                              src={photoDataUrl}
                              alt="आय-कार्ड फोटो पूर्वावलोकन"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="text-center p-1 text-slate-400">
                              <ImageIcon className="w-5 h-5 mx-auto mb-0.5 opacity-60" />
                              <span className="text-[9px] block leading-tight font-bold">
                                आपला फोटो
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Live Member Details */}
                        <div className="flex-1 min-w-0 space-y-0.5 text-[10px] sm:text-[11px] leading-snug">
                          <div className="font-serifDevanagari font-black text-[#b91c1c] text-xs sm:text-[13px] truncate">
                            {fullName.trim()
                              ? `${salutation} ${fullName.trim()}`
                              : `${salutation} आपले संपूर्ण नाव`}
                          </div>
                          <div className="font-bold text-slate-800 truncate">
                            पद: {professional || 'केंद्रप्रमुख'}
                          </div>
                          <div className="font-bold text-slate-800 truncate">
                            कार्यक्षेत्र:{' '}
                            {district
                              ? taluka
                                ? `${district} (ता. ${taluka})`
                                : district
                              : 'जिल्हा (ता. तालुका)'}
                          </div>
                          <div className="font-bold text-slate-800 truncate">
                            मोबाईल:{' '}
                            <span className="font-mono">
                              {toEnglishDigits(phone).replace(/\D/g, '') || '98XXXXXXXX'}
                            </span>
                          </div>
                        </div>

                        {/* Mini QR Placeholder */}
                        <div className="hidden xs:flex sm:flex flex-col items-center shrink-0">
                          <div className="w-11 h-11 rounded border border-slate-300 bg-white flex items-center justify-center text-[8px] font-mono font-bold text-slate-400">
                            QR
                          </div>
                          <span className="text-[7px] font-bold text-slate-600 mt-1">
                            श्री. राजेंद्र खैरनार
                          </span>
                        </div>
                      </div>

                      <div className="mt-2 pt-1 border-t border-slate-200/80 flex items-center justify-between text-[8px] sm:text-[9px] font-extrabold">
                        <span className="text-[#991b1b]">आजीवन डिजिटल आय-कार्ड (नमुना)</span>
                        <span className="text-[#0b2559]">संस्थापक राज्याध्यक्ष स्वाक्षरी</span>
                      </div>
                    </div>

                    {/* Bottom Gold + Navy Strip */}
                    <div className="h-2.5 bg-gradient-to-r from-[#09244f] via-[#133875] to-[#0b2559] border-t-2 border-[#d4af37]" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-semibold text-slate-600 mt-1.5 text-center">
                    आय-कार्डवर आपला फोटो असा दिसेल (चेहरा स्पष्ट दिसत असल्याची खात्री करा)
                  </span>
                </div>
              </div>
            </div>

            {showPhotoCropModal && rawCropPhotoSrc && (
              <PassportPhotoCropperModal
                imageSrc={rawCropPhotoSrc}
                language="mr"
                onCancel={() => setShowPhotoCropModal(false)}
                onConfirm={(croppedFile) => handleConfirmCroppedPhoto(croppedFile)}
              />
            )}

            {/* Personal Details Inputs with Strict Marathi Guidance */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm sm:text-base pt-2">
              <div>
                <label className="font-bold text-[#172033] block mb-1">
                  पद / आदरार्थी (Salutation) <span className="text-[#df6b16]">*</span>
                </label>
                <select
                  value={salutation}
                  onChange={(e) => setSalutation(e.target.value)}
                  required
                  className="w-full p-2.5 bg-white border border-[#c8d2e2] rounded-md focus:outline-none focus:border-[#193568]"
                >
                  <option value="श्री">श्री</option>
                  <option value="सौ">सौ</option>
                  <option value="श्रीमती">श्रीमती</option>
                  <option value="कुमारी">कुमारी</option>
                  <option value="डॉ">डॉ</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-[#172033] block mb-1">
                  संपूर्ण नाव (प्रथम, मधले, आडनाव) <span className="text-[#df6b16]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full p-2.5 bg-white border border-[#c8d2e2] focus:border-[#193568] rounded-md focus:outline-none transition-colors"
                />
              </div>

              <div>
                <label className="font-bold text-[#172033] block mb-1">
                  WhatsApp मोबाईल नंबर <span className="text-[#df6b16]">*</span>
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => {
                    const clean = toEnglishDigits(e.target.value).replace(/\D/g, '').slice(0, 10);
                    setPhone(clean);
                  }}
                  className="w-full p-2.5 bg-white border border-[#c8d2e2] rounded-md focus:outline-none focus:border-[#193568]"
                />
              </div>

              <div>
                <label className="font-bold text-[#172033] block mb-1">
                  ई-मेल पत्ता (Email) <span className="text-[#df6b16]">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full p-2.5 bg-white border border-[#c8d2e2] rounded-md focus:outline-none focus:border-[#193568]"
                />
                <p className="text-xs sm:text-sm text-slate-500 mt-1">
                  सदस्यत्व मंजूर झाल्यावर आपले अधिकृत सदस्य क्रमांक व अभिनंदन संदेश थेट या ई-मेलवर पाठवला जाईल.
                </p>
              </div>

              <div>
                <label className="font-bold text-[#172033] block mb-1">
                  सध्या आपण कार्यरत असणारा जिल्हा निवडा <span className="text-[#df6b16]">*</span>
                </label>
                <select
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setTaluka('');
                    setCenterName('');
                  }}
                  required
                  className="w-full p-2.5 bg-white border border-[#c8d2e2] rounded-md focus:outline-none focus:border-[#193568]"
                >
                  <option value="">-- सध्या आपण कार्यरत असणारा जिल्हा निवडा --</option>
                  {MAHARASHTRA_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold text-[#172033] block mb-1">
                  सध्या आपण कार्यरत असलेला तालुका निवडा <span className="text-[#df6b16]">*</span>
                </label>
                <select
                  value={taluka}
                  onChange={(e) => setTaluka(e.target.value)}
                  required
                  disabled={!district}
                  className="w-full p-2.5 bg-white border border-[#c8d2e2] rounded-md focus:outline-none focus:border-[#193568] disabled:bg-slate-100 disabled:cursor-not-allowed font-medium text-[#172033]"
                >
                  <option value="">{district ? '-- सध्या आपण कार्यरत असलेला तालुका निवडा --' : '-- आधी जिल्हा निवडा --'}</option>
                  {availableTalukas.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              {/* तालुका निवडल्यास कार्यरत केंद्राचे नाव प्रविष्ट करण्याचा बॉक्स */}
              {taluka && (
                <div className="sm:col-span-2 bg-slate-50 p-4 rounded-md border border-slate-300 space-y-1.5">
                  <label className="font-bold text-[#193568] block text-sm sm:text-base">
                    कार्यरत केंद्राचे नाव लिहा <span className="text-[#df6b16]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={centerName}
                    onChange={(e) => setCenterName(e.target.value)}
                    className="w-full p-2.5 bg-white border border-slate-300 focus:border-[#193568] rounded-md focus:outline-none text-sm sm:text-base font-semibold text-slate-900"
                  />
                  <p className="text-xs sm:text-sm text-slate-600">
                    आपण ज्या बीट / शिक्षण केंद्रामध्ये कार्यरत आहात त्या केंद्राचे नाव मराठीत प्रविष्ट करा.
                  </p>
                </div>
              )}

              <div>
                <label className="font-bold text-[#172033] block mb-1">
                  कुटुंबातील एकूण सदस्य
                </label>
                <input
                  type="number"
                  min="1"
                  value={familyMembers}
                  onChange={(e) => setFamilyMembers(e.target.value)}
                  className="w-full p-2.5 bg-white border border-[#c8d2e2] rounded-md focus:outline-none focus:border-[#193568]"
                />
              </div>

              <div>
                <label className="font-bold text-[#172033] block mb-1">
                  छंद / विशेष आवड
                </label>
                <input
                  type="text"
                  value={hobby}
                  onChange={(e) => setHobby(e.target.value)}
                  className="w-full p-2.5 bg-white border border-[#c8d2e2] focus:border-[#193568] rounded-md focus:outline-none transition-colors"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="font-bold text-[#172033] block mb-1">
                  पूर्ण निवासी व कार्यालयीन पत्ता / कार्यक्षेत्र <span className="text-[#df6b16]">*</span>
                </label>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full p-2.5 bg-white border border-[#c8d2e2] focus:border-[#193568] rounded-md focus:outline-none transition-colors"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Educational & Professional Qualifications */}
          <div className="mhs-glossy-white rounded-[22px] p-5 sm:p-6 space-y-4">
            <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-amber-300/60 via-amber-500/85 to-amber-300/60" />
            <h2 className="font-serifDevanagari text-lg sm:text-xl font-bold text-[#193568] pb-2.5 border-b border-slate-200/80">
              २. शैक्षणिक व व्यावसायिक माहिती
            </h2>

            <div className="space-y-4 text-sm sm:text-base">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1. शैक्षणिक पात्रता */}
                <div>
                  <label className="font-bold text-[#172033] block mb-1">
                    शैक्षणिक पात्रता <span className="text-[#df6b16]">*</span>
                  </label>
                  <select
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    required
                    className="w-full p-2.5 bg-white border border-[#c8d2e2] rounded-md focus:outline-none focus:border-[#193568]"
                  >
                    <option value="">शैक्षणिक पात्रता निवडा</option>
                    <option value="बारावी (12th)">बारावी (12th)</option>
                    <option value="पदविका (Diploma)">पदविका (Diploma)</option>
                    <option value="पदवी (B.A. / B.Sc. / B.Com.)">पदवी (B.A. / B.Sc. / B.Com.)</option>
                    <option value="पदव्युत्तर पदवी (M.A. / M.Sc. / M.Com.)">पदव्युत्तर पदवी (M.A. / M.Sc. / M.Com.)</option>
                    <option value="एम.फिल. (M.Phil.)">एम.फिल. (M.Phil.)</option>
                    <option value="पीएच.डी. (Ph.D.)">पीएच.डी. (Ph.D.)</option>
                    <option value="इतर शिक्षण क्षेत्रातील पात्रता">इतर शिक्षण क्षेत्रातील पात्रता</option>
                  </select>
                </div>

                {/* 2. व्यावसायिक पात्रता (शैक्षणिक पात्रतेच्या खाली शिक्षक पदाला लागू असणाऱ्या सर्व पात्रता) */}
                <div>
                  <label className="font-bold text-[#172033] block mb-1">
                    व्यावसायिक पात्रता (शिक्षक संवर्ग) <span className="text-[#df6b16]">*</span>
                  </label>
                  <select
                    value={professionalQualification}
                    onChange={(e) => setProfessionalQualification(e.target.value)}
                    required
                    className="w-full p-2.5 bg-white border border-[#c8d2e2] rounded-md focus:outline-none focus:border-[#193568]"
                  >
                    <option value="">व्यावसायिक पात्रता निवडा</option>
                    {TEACHER_PROFESSIONAL_QUALIFICATIONS.map((qual) => (
                      <option key={qual} value={qual}>
                        {qual}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 3. सध्याचे पद / संवर्ग */}
              <div className="space-y-3">
                <div>
                  <label className="font-bold text-[#172033] block mb-1">
                    सध्याचे पद / संवर्ग <span className="text-[#df6b16]">*</span>
                  </label>
                  <select
                    value={professional}
                    onChange={(e) => setProfessional(e.target.value)}
                    required
                    className="w-full p-2.5 bg-white border border-[#c8d2e2] rounded-md focus:outline-none focus:border-[#193568]"
                  >
                    <option value="">सध्याचे पद / संवर्ग निवडा</option>
                    {OFFICIAL_CADRES.map((cadre) => (
                      <option key={cadre} value={cadre}>
                        {cadre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Section 3: Membership Fee & Consolidated Official Support Notice */}
          <div className="mhs-glossy-white rounded-[22px] p-5 sm:p-6 space-y-4">
            <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-emerald-300/60 via-emerald-600/80 to-emerald-300/60" />
            <h2 className="font-serifDevanagari text-lg sm:text-xl font-bold text-[#193568] pb-2.5 border-b border-slate-200/80">
              ३. सदस्यत्व शुल्क तपशील व पेमेंट सूचना
            </h2>

            {/* Official Fee Structure Table */}
            <div className="border border-slate-300 rounded-md overflow-hidden">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="bg-slate-100 text-[#193568] border-b border-slate-300">
                  <tr>
                    <th className="py-2.5 px-4 font-bold">शुल्काचा तपशील</th>
                    <th className="py-2.5 px-4 font-bold text-right w-36">रक्कम (INR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-800">
                  <tr>
                    <td className="py-2.5 px-4">आजीवन सदस्यत्व शुल्क (एकदाच देय)</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">₹ 100.00</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4">वार्षिक वर्गणी (दरवर्षी भरायची वर्गणी)</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">₹ 120.00</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4">पेमेंट गेटवे चार्ज</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">₹ 6.00</td>
                  </tr>
                  <tr className="bg-slate-50 font-bold text-[#193568]">
                    <td className="py-2.5 px-4">एकूण ऑनलाईन देय रक्कम</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-base">₹ 226.00</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 text-sm sm:text-base text-slate-700 leading-relaxed flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#193568] shrink-0 mt-1" />
              <span>
                अर्ज सबमिट केल्यानंतर सुरक्षित <strong>Razorpay Payment Window</strong> उघडेल. त्याद्वारे UPI (PhonePe / GPay / Paytm) किंवा डेबिट/क्रेडिट कार्डने ₹226.00 शुल्क भरता येईल.
              </span>
            </div>

            {/* Single Consolidated Support & Instruction Notice (Nandanwar Sir cited ONLY ONCE) */}
            <div className="bg-amber-50/70 border border-amber-300 rounded-md p-4 text-sm sm:text-base text-slate-800 space-y-2 leading-relaxed">
              <div className="font-bold text-base sm:text-lg text-[#193568] flex items-center gap-1.5">
                <Phone className="w-4 h-4 text-[#df6b16] shrink-0" />
                <span>महत्त्वाची सूचना व पेमेंट साहाय्य</span>
              </div>
              <ol className="list-decimal pl-5 space-y-1.5 text-slate-700">
                <li>
                  पेमेंट पूर्ण झाल्यानंतर आपले अधिकृत PDF आय-कार्ड तयार होण्यास सुमारे <strong>५ मिनिटे</strong> लागू शकतात; त्यानंतर वरील <strong>"अर्जाची स्थिती तपासा"</strong> विभागातून आय-कार्ड डाऊनलोड करता येईल.
                </li>
                <li>
                  पेमेंट कट होऊनही १० मिनिटांनंतर अर्ज मंजूर न झाल्यास अथवा पेमेंट पूर्ण करण्यासंदर्भात काही तांत्रिक अडचण असल्यास महासंघाच्या अधिकृत संपर्क क्रमांकावर किंवा <a href="mailto:contact@mahasangh.in" className="font-bold text-[#193568] underline">contact@mahasangh.in</a> वर पेमेंटचा स्क्रीनशॉट शेअर करावा.
                </li>
              </ol>
            </div>
          </div>

          {/* Terms & Conditions (सदस्यत्वाचे नियम व अटी) */}
          <div className="mhs-glossy-white rounded-[22px] p-5 sm:p-6 space-y-2.5 text-sm sm:text-base text-slate-800">
            <div className="w-12 h-0.5 rounded-full bg-gradient-to-r from-sky-300/60 via-[#193568] to-amber-400/70" />
            <h3 className="font-serifDevanagari text-base sm:text-lg font-bold text-[#193568] pb-2 border-b border-slate-200/80 flex items-center gap-2">
              <span>सदस्यत्वाचे नियम व अटी (Terms & Conditions)</span>
            </h3>
            <ol className="list-decimal pl-5 space-y-2 text-slate-700 leading-relaxed">
              <li>
                <strong>पात्रता व माहितीची सत्यता:</strong> हे सदस्यत्व केवळ शिक्षण विभागातील पात्र अधिकारी व केंद्रप्रमुख यांच्यासाठीच आहे. अर्जात भरलेली सर्व वैयक्तिक व कार्यालयीन माहिती अचूक आणि खरी असणे बंधनकारक आहे.
              </li>
              <li>
                <strong>मंजुरी व रद्द करण्याचे सर्वस्वी अधिकार:</strong> अर्जाची पडताळणी करून सदस्यत्व मंजूर करण्याचा किंवा नाकारण्याचा सर्वस्वी अधिकार महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाकडे राखीव आहे. दिलेली माहिती किंवा कागदपत्रे चुकीची अथवा बनावट आढळल्यास कोणतीही पूर्वसूचना न देता सदस्यत्व व आय-कार्ड तात्काळ रद्द केले जाईल.
              </li>
              <li>
                <strong>शुल्क व परतावा धोरण:</strong> आजीवन सदस्यत्व (₹100), वार्षिक वर्गणी (₹120) आणि पेमेंट गेटवे चार्ज (₹6.00) असे एकूण ₹226.00/- शुल्क Razorpay द्वारे भरणे आवश्यक आहे. एकदा भरलेले शुल्क कोणत्याही कारणास्तव परत (Non-Refundable) मिळणार नाही.
              </li>
              <li>
                <strong>शिस्त व नियमांतील बदल:</strong> प्रत्येक सदस्याने महासंघाची घटना व निर्णय पाळणे बंधनकारक राहील. या नियम व अटींमध्ये बदल करण्याचा अंतिम अधिकार राज्य कार्यकारिणीकडे राहीव असेल.
              </li>
            </ol>
          </div>

          {/* Section 4: Mandatory Applicant Declaration */}
          <div className={`rounded-[22px] p-5 sm:p-6 transition-colors ${
            declarationAccepted
              ? 'mhs-glossy-emerald border border-emerald-400'
              : 'mhs-glossy-white'
          }`}>
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={declarationAccepted}
                onChange={(e) => {
                  setDeclarationAccepted(e.target.checked);
                  if (formAlert) setFormAlert('');
                }}
                className="w-4 h-4 mt-1 text-[#193568] rounded border-slate-400 focus:ring-[#193568] shrink-0 cursor-pointer"
              />
              <div className="text-sm sm:text-base text-slate-800 leading-relaxed">
                <strong className="block text-base sm:text-lg text-[#193568] font-serifDevanagari mb-1">
                  ४. सदस्यत्व स्वयंघोषणापत्र <span className="text-rose-600">*</span>
                </strong>
                "मी याद्वारे घोषित करतो/करते की, मी शिक्षण विभागातील कार्यरत अधिकारी / केंद्रप्रमुख असून महासंघाच्या सदस्यत्वासाठी पात्र आहे. माझ्याद्वारे अर्जात भरलेली सर्व वैयक्तिक व कार्यालयीन माहिती पूर्णपणे सत्य आणि अचूक आहे. मी संघटनेचे नियम, अटी व उद्दिष्टे वाचली असून ती मला पूर्णपणे मान्य आहेत. अर्जातील कोणतीही माहिती चुकीची आढळल्यास माझे सदस्यत्व व आय-कार्ड तात्काळ रद्द करण्याचा आणि भरलेले शुल्क जप्त करण्याचा सर्वस्वी अधिकार महासंघाकडे राहील, याची मला पूर्ण जाणीव आहे."
              </div>
            </label>
          </div>

          {/* Existing Pending Form Recovery Banner */}
          {existingPendingMatch && (
            <div className="bg-amber-50 border border-amber-400 rounded-md p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="text-sm sm:text-base text-slate-800 space-y-1">
                <div className="font-bold text-base sm:text-lg text-[#193568] flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-[#df6b16] shrink-0" />
                  <span>आपला अर्ज यापूर्वीच जतन आहे (नवीन फॉर्म भरण्याची आवश्यकता नाही)</span>
                </div>
                <p className="leading-relaxed">
                  अर्जदार: <strong>{existingPendingMatch.app.salutation} {existingPendingMatch.app.fullName}</strong> · संदर्भ क्र.:{' '}
                  <strong className="font-mono">{existingPendingMatch.app.applicationNumber}</strong> · मोबाईल: <strong>{existingPendingMatch.app.phone}</strong>. कृपया या अर्जाचे ₹226.00 पेमेंट पूर्ण करा.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingApp(existingPendingMatch.app);
                  setShowPaymentModal(true);
                }}
                className="w-full sm:w-auto bg-[#193568] hover:bg-[#11254a] text-white font-semibold px-5 py-2.5 rounded-md text-sm sm:text-base flex items-center justify-center gap-2 shrink-0 cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>या अर्जाचे पेमेंट पूर्ण करा (₹226.00)</span>
              </button>
            </div>
          )}

          {/* Submit Button Section */}
          <div className="mhs-glossy-white rounded-[22px] p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-sm sm:text-base text-slate-600 max-w-md space-y-1.5 leading-relaxed">
              {formAlert && (
                <div className="text-sm font-semibold text-rose-700 bg-rose-50 p-2.5 rounded-md border border-rose-200 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{formAlert}</span>
                </div>
              )}
              <p>
                सर्व माहिती तपासून वरील घोषणापत्रावर टिक करा. अर्ज जतन केल्यानंतर सुरक्षित पेमेंट खिडकी उघडेल.
              </p>
            </div>
            <button
              type="submit"
              disabled={isSubmittingForm}
              className="w-full sm:w-auto bg-[#df6b16] hover:bg-[#c2590d] disabled:opacity-65 text-white font-semibold px-7 py-3 rounded-md text-base transition-colors flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>{isSubmittingForm ? 'अर्ज जतन होत आहे...' : 'अर्ज जतन करा व ₹226.00 पेमेंट करा'}</span>
            </button>
          </div>
        </form>

        {/* Success Banner After Submission */}
        {submittedApp && (
          <div ref={submittedAppRef} className="mt-8 bg-white border border-emerald-400 border-t-4 border-t-emerald-700 text-slate-800 rounded-md p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-7 h-7 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-3 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                  <h3 className="font-serifDevanagari text-xl sm:text-2xl font-bold text-[#193568]">
                    आपले आजीवन सदस्यत्व यशस्वीरित्या मंजूर झाले आहे
                  </h3>
                  <span className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold text-xs sm:text-sm">
                    मंजूर (Approved)
                  </span>
                </div>

                <div className="bg-slate-50 p-4 rounded-md border border-slate-200 space-y-2.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="text-slate-500 block text-xs sm:text-sm">अधिकृत आजीवन सदस्य क्रमांक:</span>
                      <strong className="text-base sm:text-lg text-[#193568] font-mono tabular-nums font-bold">
                        {submittedApp.memberNumber || 'MS/2026/MAHA/0001'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-xs sm:text-sm">अर्ज संदर्भ क्रमांक:</span>
                      <strong className="text-sm sm:text-base text-slate-800 font-mono">
                        {submittedApp.applicationNumber}
                      </strong>
                    </div>
                  </div>

                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                    {ORG_DETAILS.name} मध्ये आपले स्वागत आहे. आपले अधिकृत सदस्यत्व ओळखपत्र (ID Card) डाऊनलोडसाठी तयार आहे.
                  </p>

                  {emailDeliveryStatus === 'sending' && (
                    <div className="bg-blue-50 border border-blue-200 text-blue-900 rounded-md px-3 py-2 text-sm font-medium flex items-center gap-2">
                      <Mail className="w-4 h-4 text-blue-700 shrink-0" />
                      <span>आपले अभिनंदन व सदस्य क्रमांक <strong>{emailDeliveryAddress}</strong> या ई-मेलवर पाठवले जात आहे...</span>
                    </div>
                  )}

                  {emailDeliveryStatus === 'sent' && (
                    <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-md px-3 py-2 text-sm font-medium flex items-center gap-2">
                      <Mail className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>आपले मनःपूर्वक अभिनंदन व अधिकृत सदस्य क्रमांक <strong>{emailDeliveryAddress}</strong> या ई-मेलवर पाठवले आहे (कृपया Inbox / Spam तपासा).</span>
                    </div>
                  )}

                  {emailDeliveryStatus === 'skipped' && (
                    <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-md px-3 py-2 text-sm font-medium flex items-center gap-2">
                      <Mail className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>आपले सदस्यत्व मंजूर झाले असून खालील बटणावरून आपण आय-कार्ड डाऊनलोड करू शकता. (ई-मेल पाठवताना तात्पुरती तांत्रिक अडचण आली असल्यास कृपया <strong>{emailDeliveryAddress}</strong> नंतर तपासा.)</span>
                    </div>
                  )}

                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleDownloadApprovedCertificate(submittedApp)}
                      disabled={isDownloadingCert}
                      className="bg-[#df6b16] hover:bg-[#c2590d] text-white font-semibold text-sm px-5 py-2.5 rounded-md flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Download className={`w-4 h-4 ${isDownloadingCert ? 'animate-spin' : ''}`} />
                      {isDownloadingCert ? 'आय-कार्ड तयार होत आहे...' : 'अधिकृत आय-कार्ड डाऊनलोड (PDF)'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSubmittedApp(null);
                        window.scrollTo({ top: 380, behavior: 'smooth' });
                      }}
                      className="bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-sm font-semibold px-4 py-2.5 rounded-md transition-colors cursor-pointer"
                    >
                      नवीन अर्ज भरा
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Razorpay Online Payment Modal Popup (Standard Institutional Checkout) */}
        {showPaymentModal && pendingApp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/75">
            <div className="bg-white rounded-md shadow-xl border border-slate-300 w-full max-w-xl max-h-[95vh] flex flex-col overflow-y-auto relative">
              {/* Modal Header */}
              <div className="sticky top-0 z-30 bg-[#193568] text-white px-5 py-4 flex items-center justify-between shrink-0 border-b-2 border-[#efb24b]">
                <div>
                  <h3 className="font-serifDevanagari font-bold text-lg sm:text-xl leading-tight text-white">
                    अधिकृत सदस्यत्व शुल्क पेमेंट — ₹226.00
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
                    {ORG_DETAILS.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPaymentModal(false);
                    setPaymentStatusNotice('');
                  }}
                  className="px-2.5 py-1 rounded border border-white/25 hover:bg-white/10 text-white text-sm font-semibold transition-colors shrink-0 cursor-pointer"
                  title="बंद करा"
                  aria-label="पेमेंट खिडकी बंद करा"
                >
                  ✕
                </button>
              </div>

              {/* Checkout Summary & Payment Action */}
              <div className="p-5 sm:p-6 space-y-4">
                {razorpayError && (
                  <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 text-sm rounded-md flex items-center justify-between gap-2 font-medium">
                    <span>{razorpayError}</span>
                    <button
                      type="button"
                      onClick={() => setRazorpayError('')}
                      className="text-slate-600 hover:text-slate-900 font-bold"
                    >
                      ✕
                    </button>
                  </div>
                )}

                {paymentStatusNotice && (
                  <div className="p-3 bg-amber-50 border border-amber-300 text-amber-950 text-sm rounded-md font-medium leading-relaxed">
                    {paymentStatusNotice}
                  </div>
                )}

                {existingPendingMatch && existingPendingMatch.app.id === pendingApp.id && (
                  <div className="p-3 bg-amber-50 border border-amber-300 text-amber-950 text-sm rounded-md font-medium leading-relaxed">
                    <strong>टीप:</strong> आपला अर्ज यापूर्वीच जतन केलेला आहे (संदर्भ क्र.: <span className="font-mono font-bold">{pendingApp.applicationNumber}</span>). नवीन फॉर्म न भरता या अर्जाचे ₹226.00 शुल्क पूर्ण करा.
                  </div>
                )}

                {/* Order Summary Table */}
                <div className="border border-slate-300 rounded-md overflow-hidden text-sm">
                  <div className="bg-slate-100 px-4 py-2 border-b border-slate-300 font-bold text-[#193568]">
                    अर्ज व देय रकमेचा तपशील
                  </div>
                  <div className="divide-y divide-slate-200 bg-white">
                    <div className="px-4 py-2 flex justify-between gap-2">
                      <span className="text-slate-600">अर्जदाराचे नाव</span>
                      <span className="font-bold text-slate-900 text-right">{pendingApp.salutation} {pendingApp.fullName}</span>
                    </div>
                    <div className="px-4 py-2 flex justify-between gap-2">
                      <span className="text-slate-600">अर्ज संदर्भ क्रमांक</span>
                      <span className="font-mono font-semibold text-slate-900">{pendingApp.applicationNumber}</span>
                    </div>
                    <div className="px-4 py-2 flex justify-between gap-2">
                      <span className="text-slate-600">शुल्क विवरण (आजीवन ₹100 + वार्षिक ₹120 + गेटवे चार्ज ₹6.00)</span>
                      <span className="font-mono tabular-nums font-bold text-[#193568] text-base shrink-0">₹ 226.00</span>
                    </div>
                  </div>
                </div>

                {/* Primary Verified Payment Button */}
                <div className="bg-slate-50 border border-slate-200 rounded-md p-4 text-center space-y-3">
                  <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                    UPI (PhonePe / GPay / Paytm) किंवा कार्डद्वारे पेमेंट पूर्ण करा. पेमेंट पडताळणी होताच आपले अधिकृत आय-कार्ड तात्काळ तयार होईल.
                  </p>

                  <button
                    type="button"
                    onClick={() => handleStartRazorpayCheckout(pendingApp)}
                    disabled={isRazorpayLoading}
                    className="w-full px-6 py-3 bg-[#193568] hover:bg-[#11254a] text-white font-semibold text-base rounded-md flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#efb24b]" />
                    <span>{isRazorpayLoading ? 'Razorpay पेमेंट खिडकी उघडत आहे...' : 'Razorpay द्वारे सुरक्षित ₹226.00 भरा'}</span>
                  </button>

                  <p className="text-xs sm:text-sm text-slate-500">
                    अधिकृत पेमेंट पडताळणीनंतरच सदस्यत्व क्रमांक व आय-कार्ड जारी केले जाते.
                  </p>
                </div>

                {/* Secondary Direct Payment Page + Live Webhook Status Checker */}
                <div className="bg-white border border-slate-200 rounded-md p-3.5 space-y-2.5">
                  <div className="text-sm text-slate-700 leading-relaxed">
                    <strong className="text-[#193568] block mb-0.5">पॉपअप खिडकी न उघडल्यास पर्यायी सुविधा:</strong>
                    पर्यायी लिंकवरून पेमेंट केल्यास २–५ मिनिटांत अर्ज आपोआप मंजूर होतो. त्यानंतर खालील <em>"पेमेंट स्थिती तपासा"</em> बटनावर क्लिक करा.
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`https://pages.razorpay.com/pl_TyW790BRUB7ZLD/view?full_name=${encodeURIComponent(pendingApp.fullName)}&name=${encodeURIComponent(pendingApp.fullName)}&email=${encodeURIComponent(pendingApp.email)}&phone=${encodeURIComponent(pendingApp.phone)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 bg-white hover:bg-slate-50 text-[#193568] border border-slate-300 font-semibold text-sm rounded-md flex items-center gap-1.5 transition-colors"
                    >
                      <span>पर्यायी Razorpay लिंक</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      disabled={isCheckingPaymentStatus}
                      onClick={async () => {
                        if (!pendingApp) return;
                        setIsCheckingPaymentStatus(true);
                        setPaymentStatusNotice('');
                        try {
                          const remoteApp = onTrackRemote
                            ? await onTrackRemote(pendingApp.id) || await onTrackRemote(pendingApp.phone)
                            : null;
                          if (remoteApp && remoteApp.status === 'approved' && remoteApp.paymentConfirmed) {
                            await handleConfirmPaymentCompleted(pendingApp, {
                              paymentId: remoteApp.paymentRef || remoteApp.razorpayPaymentId || 'webhook_verified',
                              orderId: remoteApp.razorpayOrderId || '',
                              approvedFromServer: remoteApp,
                            });
                          } else {
                            setPaymentStatusNotice(
                              'Razorpay कडून अद्याप पेमेंट कन्फर्मेशन प्राप्त झालेले नाही (स्थिती: Pending). कृपया वरील बटनावरून पेमेंट पूर्ण करा; किंवा रक्कम कट झाली असल्यास २–५ मिनिटांनंतर पुन्हा तपासा.'
                            );
                          }
                        } finally {
                          setIsCheckingPaymentStatus(false);
                        }
                      }}
                      className="px-3.5 py-2 bg-[#df6b16] hover:bg-[#c2590d] disabled:opacity-60 text-white font-semibold text-sm rounded-md flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{isCheckingPaymentStatus ? 'तपासत आहे...' : 'पेमेंट स्थिती तपासा'}</span>
                    </button>
                  </div>
                </div>

                {/* Clean Modal Footer */}
                <div className="flex items-center justify-between flex-wrap gap-2 text-xs sm:text-sm text-slate-600 pt-2 border-t border-slate-200">
                  <span>तांत्रिक मदतीसाठी मुख्य पानावरील पेमेंट साहाय्य कक्षाशी संपर्क साधावा.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPaymentModal(false);
                      setPaymentStatusNotice('');
                    }}
                    className="px-3 py-1.5 bg-slate-100 border border-slate-300 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded transition-colors cursor-pointer"
                  >
                    बंद करा
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {verifiedCorrectionSession && (
          <MemberChangeRequestModal
            member={verifiedCorrectionSession.member}
            eligibility={verifiedCorrectionSession.eligibility}
            verifyToken={verifiedCorrectionSession.verifyToken}
            verifiedPhone={verifiedCorrectionSession.verifiedPhone}
            verifiedEmail={verifiedCorrectionSession.verifiedEmail}
            onClose={() => setVerifiedCorrectionSession(null)}
            onMemberUpdated={async (updatedMember) => {
              addApprovedMemberToCache(updatedMember);
              if (searchResult && searchResult !== 'not_found' && searchResult.id === updatedMember.id) {
                setSearchResult(updatedMember);
              }
              await onMemberUpdated?.(updatedMember);
            }}
          />
        )}
      </div>
    </div>
  );
};
