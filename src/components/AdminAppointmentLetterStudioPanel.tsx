import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileText,
  Image as ImageIcon,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Sliders,
  Type,
  Users,
  X,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  OfficialMember,
  formatAppointedPostWithTaluka,
} from '../data/rkMaharashtraData';
import { getAuthHeaders } from '../api/sqlBridge';
import { compressImageFile } from '../utils/imageCompressor';
import {
  AppointmentLetterTemplateConfig,
  DEFAULT_APPOINTMENT_LETTER_TEMPLATE,
  LETTER_FONT_OPTIONS,
  SAMPLE_APPOINTMENT_OFFICIAL,
  formatOfficialFullName,
  renderUnifiedAppointmentLetterPdf,
  sanitizeAppointmentLetterTemplate,
  triggerPdfBlobDownload,
} from '../utils/appointmentLetterTemplate';
import { AppointmentLetterA4Sheet } from './AppointmentLetterA4Sheet';

interface DispatchLogEntry {
  sentAt: string;
  email: string;
  sendCount: number;
  lastStatus: 'sent' | 'failed';
  lastReason?: string;
  lastError?: string;
  serialNo?: number;
  portalUrl?: string;
}

interface DispatchOfficialItem extends OfficialMember {
  serialNo: number;
  resolvedEmail: string;
  rawInvalidEmail?: string;
  emailSource: 'override' | 'member_mobile' | 'member_name' | 'missing';
  dispatchLog: DispatchLogEntry | null;
  portalToken: string;
}

interface DistrictSummaryStat {
  district: string;
  total: number;
  withEmail: number;
  sentCount: number;
  pendingCount: number;
}

interface DispatchSummary {
  totalOfficials: number;
  totalDistricts: number;
  withEmail: number;
  missingEmail: number;
  sentCount: number;
}

interface AdminAppointmentLetterStudioPanelProps {
  onFeedback: (text: string, type?: 'success' | 'error') => void;
}

type EditorSectionKey = 'visibility' | 'assets' | 'typography' | 'content';

const DEFAULT_EMAIL_GREETING_MESSAGE =
  'महाराष्ट्र राज्य केंद्रप्रमुख व अधिकारी महासंघाच्या वतीने आपल्या या गौरवपूर्ण नियुक्तीबद्दल मनःपूर्वक अभिनंदन! आपले स्वाक्षरीयुक्त A4 नियुक्तीपत्र या ईमेलसोबत PDF स्वरूपात जोडले आहे तसेच खालील सुरक्षित पोर्टल लिंकवरूनही आपण ते कधीही डाऊनलोड करू शकता.';

const isValidEmailAddress = (email?: string | null): boolean => {
  const clean = String(email || '').trim();
  return Boolean(clean) && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
};

export const AdminAppointmentLetterStudioPanel: React.FC<
  AdminAppointmentLetterStudioPanelProps
> = ({ onFeedback }) => {
  // 1. Unified Template State (persisted on server DB)
  const [template, setTemplate] = useState<AppointmentLetterTemplateConfig>(
    DEFAULT_APPOINTMENT_LETTER_TEMPLATE
  );
  const [savedSnapshotJson, setSavedSnapshotJson] = useState<string>(() =>
    JSON.stringify(DEFAULT_APPOINTMENT_LETTER_TEMPLATE)
  );
  const [isLoadingTemplate, setIsLoadingTemplate] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  const [isDownloadingSamplePdf, setIsDownloadingSamplePdf] = useState(false);

  // Studio UI controls
  const [activeEditorSection, setActiveEditorSection] =
    useState<EditorSectionKey>('typography');
  const [previewScale, setPreviewScale] = useState<number>(0.68);
  const [previewOfficialId, setPreviewOfficialId] = useState<string>('__sample__');

  // 2. District Email Dispatch State (real server DB officials + matched member emails)
  const [dispatchItems, setDispatchItems] = useState<DispatchOfficialItem[]>([]);
  const [districtStats, setDistrictStats] = useState<DistrictSummaryStat[]>([]);
  const [dispatchSummary, setDispatchSummary] = useState<DispatchSummary>({
    totalOfficials: 0,
    totalDistricts: 0,
    withEmail: 0,
    missingEmail: 0,
    sentCount: 0,
  });
  const [isLoadingDispatch, setIsLoadingDispatch] = useState(false);
  const [dispatchError, setDispatchError] = useState('');

  const [selectedDistrict, setSelectedDistrict] = useState<string>('__ALL__');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'pending' | 'sent' | 'missing_email' | 'failed'
  >('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});

  // Inline email editing in main table
  const [editingEmailId, setEditingEmailId] = useState<string | null>(null);
  const [editingEmailDraft, setEditingEmailDraft] = useState<string>('');
  const [isSavingInlineEmail, setIsSavingInlineEmail] = useState(false);

  // Quick-edit & send drafts for Pending / Invalid / Failed Email Panel
  const [quickEmailDrafts, setQuickEmailDrafts] = useState<Record<string, string>>({});
  const [quickRowBusy, setQuickRowBusy] = useState<Record<string, 'saving' | 'sending'>>({});
  const [showPendingIssuesPanel, setShowPendingIssuesPanel] = useState(true);

  // Preview modal for any real official
  const [previewModalOfficial, setPreviewModalOfficial] =
    useState<DispatchOfficialItem | null>(null);
  const [isDownloadingOfficialPdf, setIsDownloadingOfficialPdf] = useState(false);

  // Single email compose modal
  const [singleEmailModalItem, setSingleEmailModalItem] =
    useState<DispatchOfficialItem | null>(null);
  const [singleRecipientEmail, setSingleRecipientEmail] = useState('');
  const [singleSubject, setSingleSubject] = useState('');
  const [singleMessage, setSingleMessage] = useState(DEFAULT_EMAIL_GREETING_MESSAGE);
  const [singleResendReason, setSingleResendReason] = useState('');
  const [isSendingSingleEmail, setIsSendingSingleEmail] = useState(false);

  // Bulk email modal + live throttled queue
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkModalMode, setBulkModalMode] = useState<'district' | 'selected'>('district');
  const [bulkMessage, setBulkMessage] = useState(DEFAULT_EMAIL_GREETING_MESSAGE);
  const [bulkResendReason, setBulkResendReason] = useState('');
  const [bulkSkipAlreadySent, setBulkSkipAlreadySent] = useState(true);
  const [isBulkSending, setIsBulkSending] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{
    total: number;
    processed: number;
    succeeded: number;
    failed: number;
    skippedPending: number;
    currentName: string;
    failedIds: string[];
  } | null>(null);
  const cancelBulkRef = useRef(false);

  const hasUnsavedTemplateChanges = useMemo(
    () => JSON.stringify(template) !== savedSnapshotJson,
    [template, savedSnapshotJson]
  );

  const updateTemplate = useCallback(
    <K extends keyof AppointmentLetterTemplateConfig>(
      key: K,
      value: AppointmentLetterTemplateConfig[K]
    ) => {
      setTemplate((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const loadTemplateFromServer = useCallback(async () => {
    setIsLoadingTemplate(true);
    try {
      const res = await fetch('/api/appointment-letter/template', {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json();
      if (res.ok && data?.template) {
        const clean = sanitizeAppointmentLetterTemplate(data.template);
        setTemplate(clean);
        setSavedSnapshotJson(JSON.stringify(clean));
      }
    } catch {
      // Fall back silently to default template
    } finally {
      setIsLoadingTemplate(false);
    }
  }, []);

  const loadDispatchListFromServer = useCallback(async (keepSelectedDistrict = true) => {
    setIsLoadingDispatch(true);
    setDispatchError('');
    try {
      const res = await fetch('/api/appointment-letter/dispatch-list', {
        credentials: 'include',
        headers: { ...getAuthHeaders() },
        cache: 'no-store',
      });
      const data = await res.json();
      if (!res.ok || data?.status !== 'success') {
        throw new Error(data?.message || 'पदाधिकारी यादी लोड होऊ शकली नाही.');
      }
      const nextItems: DispatchOfficialItem[] = Array.isArray(data.items)
        ? data.items
        : [];
      const nextDistricts: DistrictSummaryStat[] = Array.isArray(data.districts)
        ? data.districts
        : [];
      setDispatchItems(nextItems);
      setDistrictStats(nextDistricts);
      if (data.summary) {
        setDispatchSummary(data.summary);
      }
      if (!keepSelectedDistrict && nextDistricts.length > 0) {
        setSelectedDistrict(nextDistricts[0].district);
      }
    } catch (err: any) {
      setDispatchError(err?.message || 'पदाधिकारी यादी लोड करताना त्रुटी आली.');
    } finally {
      setIsLoadingDispatch(false);
    }
  }, []);

  useEffect(() => {
    loadTemplateFromServer();
    loadDispatchListFromServer(true);
  }, [loadTemplateFromServer, loadDispatchListFromServer]);

  const handleSaveTemplate = async () => {
    setIsSavingTemplate(true);
    try {
      const res = await fetch('/api/appointment-letter/template', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify(template),
      });
      const data = await res.json();
      if (!res.ok || data?.status !== 'success') {
        throw new Error(data?.message || 'टेम्पलेट जतन होऊ शकले नाही.');
      }
      const clean = sanitizeAppointmentLetterTemplate(data.template);
      setTemplate(clean);
      setSavedSnapshotJson(JSON.stringify(clean));
      onFeedback(
        'नियुक्तीपत्र टेम्पलेट सर्व्हरवर यशस्वीरित्या सेव्ह झाले! हेच टेम्पलेट नमुना PDF, ईमेल PDF व पोर्टल लिंकवर लागू राहील.',
        'success'
      );
    } catch (err: any) {
      onFeedback('टेम्पलेट सेव्ह करताना त्रुटी: ' + (err?.message || ''), 'error');
    } finally {
      setIsSavingTemplate(false);
    }
  };

  const handleResetTemplateToDefault = () => {
    setTemplate({ ...DEFAULT_APPOINTMENT_LETTER_TEMPLATE });
    onFeedback(
      'अधिकृत मूळ सेटिंग्ज पूर्ववत केल्या आहेत. कायमस्वरूपी लागू करण्यासाठी "टेम्पलेट सेव्ह करा" क्लिक करा.',
      'success'
    );
  };

  const handleUploadAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'headerImageUrl' | 'bgImageUrl' | 'customImageUrl' | 'sign1ImageUrl' | 'sign2ImageUrl',
    maxW: number,
    maxH: number
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { base64 } = await compressImageFile(file, maxW, maxH, 0.86);
      updateTemplate(field, base64);
    } catch {
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (typeof ev.target?.result === 'string') {
          updateTemplate(field, ev.target.result);
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const activePreviewMember = useMemo(() => {
    if (previewOfficialId === '__sample__') {
      return { member: SAMPLE_APPOINTMENT_OFFICIAL, serialNo: 1 };
    }
    const found = dispatchItems.find((i) => i.id === previewOfficialId);
    if (found) {
      return { member: found, serialNo: found.serialNo || 1 };
    }
    return { member: SAMPLE_APPOINTMENT_OFFICIAL, serialNo: 1 };
  }, [previewOfficialId, dispatchItems]);

  const handleDownloadSamplePdf = async () => {
    setIsDownloadingSamplePdf(true);
    try {
      const result = await renderUnifiedAppointmentLetterPdf({
        member: activePreviewMember.member,
        serialNo: activePreviewMember.serialNo,
        template,
      });
      triggerPdfBlobDownload(result.blob, result.fileName);
      onFeedback(
        `अधिकृत नमुना A4 PDF यशस्वीरित्या डाऊनलोड झाले (${result.sizeKb} KB).`,
        'success'
      );
    } catch (err: any) {
      onFeedback('नमुना PDF तयार करताना त्रुटी: ' + (err?.message || ''), 'error');
    } finally {
      setIsDownloadingSamplePdf(false);
    }
  };

  const handleDownloadSingleOfficialPdf = async (item: DispatchOfficialItem) => {
    setIsDownloadingOfficialPdf(true);
    try {
      const result = await renderUnifiedAppointmentLetterPdf({
        member: item,
        serialNo: item.serialNo || 1,
        template,
      });
      triggerPdfBlobDownload(result.blob, result.fileName);
      onFeedback(
        `'${formatOfficialFullName(item)}' यांचे नियुक्तीपत्र PDF डाऊनलोड झाले (${result.sizeKb} KB).`,
        'success'
      );
    } catch (err: any) {
      onFeedback('PDF तयार करताना त्रुटी: ' + (err?.message || ''), 'error');
    } finally {
      setIsDownloadingOfficialPdf(false);
    }
  };

  // Officials within the currently selected district (or all districts)
  const districtScopedOfficials = useMemo(() => {
    if (selectedDistrict === '__ALL__') return dispatchItems;
    return dispatchItems.filter((item) => item.district === selectedDistrict);
  }, [dispatchItems, selectedDistrict]);

  const districtValidEmailOfficials = useMemo(
    () => districtScopedOfficials.filter((item) => isValidEmailAddress(item.resolvedEmail)),
    [districtScopedOfficials]
  );

  const districtPendingValidCount = useMemo(
    () =>
      districtValidEmailOfficials.filter(
        (item) =>
          !(
            item.dispatchLog?.lastStatus === 'sent' &&
            (item.dispatchLog?.sendCount || 0) > 0
          )
      ).length,
    [districtValidEmailOfficials]
  );

  // Officials with missing email, invalid email format, or failed last send
  const districtIssueOfficials = useMemo(() => {
    return districtScopedOfficials.filter((item) => {
      const hasValidEmail = isValidEmailAddress(item.resolvedEmail);
      const isFailed = item.dispatchLog?.lastStatus === 'failed';
      return !hasValidEmail || isFailed;
    });
  }, [districtScopedOfficials]);

  // Filtered district officials list for main table
  const filteredOfficials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return districtScopedOfficials.filter((item) => {
      const hasValidEmail = isValidEmailAddress(item.resolvedEmail);
      const isSent =
        item.dispatchLog?.lastStatus === 'sent' &&
        (item.dispatchLog?.sendCount || 0) > 0;
      const isFailed = item.dispatchLog?.lastStatus === 'failed';

      if (statusFilter === 'sent' && !isSent) return false;
      if (statusFilter === 'pending' && (isSent || !hasValidEmail)) return false;
      if (statusFilter === 'missing_email' && hasValidEmail) return false;
      if (statusFilter === 'failed' && !isFailed && hasValidEmail) return false;

      if (q) {
        const hay = [
          formatOfficialFullName(item),
          item.appointedPost,
          item.district,
          item.taluka,
          item.workingPlace,
          item.mobile,
          item.resolvedEmail,
          `MS/2026/${String(item.serialNo).padStart(2, '0')}`,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [districtScopedOfficials, statusFilter, searchQuery]);

  const selectedOfficialsList = useMemo(
    () => dispatchItems.filter((item) => Boolean(selectedIds[item.id])),
    [dispatchItems, selectedIds]
  );

  const visibleSelectableOfficials = useMemo(
    () => filteredOfficials.filter((item) => isValidEmailAddress(item.resolvedEmail)),
    [filteredOfficials]
  );

  const allVisibleSelected =
    visibleSelectableOfficials.length > 0 &&
    visibleSelectableOfficials.every((item) => Boolean(selectedIds[item.id]));

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = { ...prev };
        visibleSelectableOfficials.forEach((item) => {
          delete next[item.id];
        });
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = { ...prev };
        visibleSelectableOfficials.forEach((item) => {
          next[item.id] = true;
        });
        return next;
      });
    }
  };

  const persistEmailOverride = async (officialId: string, cleanEmail: string) => {
    const res = await fetch('/api/appointment-letter/update-email', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ officialId, email: cleanEmail }),
    });
    const data = await res.json();
    if (!res.ok || data?.status !== 'success') {
      throw new Error(data?.message || 'ईमेल सेव्ह होऊ शकला नाही.');
    }
  };

  const handleSaveInlineEmail = async (officialId: string) => {
    const cleanEmail = editingEmailDraft.trim();
    if (cleanEmail && !isValidEmailAddress(cleanEmail)) {
      onFeedback('कृपया वैध ईमेल पत्ता प्रविष्ट करा.', 'error');
      return;
    }
    setIsSavingInlineEmail(true);
    try {
      await persistEmailOverride(officialId, cleanEmail);
      setEditingEmailId(null);
      setEditingEmailDraft('');
      await loadDispatchListFromServer(true);
      onFeedback('पदाधिकाऱ्याचा ईमेल पत्ता यशस्वीरित्या अद्ययावत झाला.', 'success');
    } catch (err: any) {
      onFeedback('ईमेल अद्ययावत करताना त्रुटी: ' + (err?.message || ''), 'error');
    } finally {
      setIsSavingInlineEmail(false);
    }
  };

  const openSingleEmailModal = (item: DispatchOfficialItem) => {
    const fullName = formatOfficialFullName(item);
    const serialPadded = String(item.serialNo || 1).padStart(2, '0');
    setSingleEmailModalItem(item);
    setSingleRecipientEmail(item.resolvedEmail || '');
    setSingleSubject(
      `नियुक्तीपत्र (MS/2026/${serialPadded}) — ${fullName} | महासंघ`
    );
    setSingleMessage(DEFAULT_EMAIL_GREETING_MESSAGE);
    setSingleResendReason('');
  };

  const sendEmailForSingleItem = async (params: {
    item: DispatchOfficialItem;
    recipientEmail: string;
    subject?: string;
    customMessage?: string;
    resendReason?: string;
  }): Promise<{ ok: boolean; error?: string; log?: DispatchLogEntry }> => {
    const { item, recipientEmail, subject, customMessage, resendReason } = params;

    // Fast link-only dispatch: zero heavy PDF attachment, instant download link on mahasangh.in
    const res = await fetch('/api/appointment-letter/send-email', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify({
        officialId: item.id,
        recipientEmail: recipientEmail.trim(),
        subject: subject?.trim() || '',
        customMessage: customMessage?.trim() || '',
        resendReason: resendReason?.trim() || '',
      }),
    });

    const data = await res.json();
    if (!res.ok || data?.status !== 'success') {
      return {
        ok: false,
        error: data?.message || 'ईमेल प्रेषण अयशस्वी झाले.',
        log: data?.log,
      };
    }

    return { ok: true, log: data.log };
  };

  const sendBulkEmailChunk = async (params: {
    entries: Array<{
      officialId: string;
      recipientEmail: string;
      subject?: string;
      resendReason?: string;
    }>;
    customMessage?: string;
    resendReason?: string;
  }): Promise<{
    results: Array<{ officialId: string; ok: boolean; error?: string; log?: DispatchLogEntry }>;
    batchError?: string;
  }> => {
    const res = await fetch('/api/appointment-letter/send-bulk', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders(),
      },
      body: JSON.stringify({
        items: params.entries,
        customMessage: params.customMessage?.trim() || '',
        resendReason: params.resendReason?.trim() || '',
      }),
    });
    const data = await res.json().catch(() => ({} as any));
    if (!res.ok || data?.status !== 'success' || !Array.isArray(data?.results)) {
      const errMsg = data?.message || 'बॅच ईमेल प्रेषण अयशस्वी झाले.';
      return {
        batchError: errMsg,
        results: params.entries.map((e) => ({
          officialId: e.officialId,
          ok: false,
          error: errMsg,
        })),
      };
    }
    return { results: data.results };
  };

  const handleConfirmSingleEmailSend = async () => {
    if (!singleEmailModalItem) return;
    const cleanRecipient = singleRecipientEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanRecipient)) {
      onFeedback('कृपया वैध प्राप्तकर्ता ईमेल पत्ता प्रविष्ट करा.', 'error');
      return;
    }
    const alreadySent =
      singleEmailModalItem.dispatchLog?.lastStatus === 'sent' &&
      (singleEmailModalItem.dispatchLog?.sendCount || 0) > 0;
    if (alreadySent && !singleResendReason.trim()) {
      onFeedback('हा ईमेल आधीच पाठवला आहे. पुन्हा पाठवण्यासाठी कृपया कारण नमूद करा.', 'error');
      return;
    }

    setIsSendingSingleEmail(true);
    try {
      // Persist email override if changed
      if (cleanRecipient !== singleEmailModalItem.resolvedEmail) {
        await fetch('/api/appointment-letter/update-email', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders(),
          },
          body: JSON.stringify({
            officialId: singleEmailModalItem.id,
            email: cleanRecipient,
          }),
        }).catch(() => {});
      }

      const result = await sendEmailForSingleItem({
        item: singleEmailModalItem,
        recipientEmail: cleanRecipient,
        subject: singleSubject,
        customMessage: singleMessage,
        resendReason: singleResendReason,
      });

      if (!result.ok) {
        onFeedback(result.error || 'ईमेल पाठवताना त्रुटी आली.', 'error');
        await loadDispatchListFromServer(true);
        return;
      }

      onFeedback(
        `'${formatOfficialFullName(singleEmailModalItem)}' यांना तत्काळ PDF डाऊनलोड लिंकसह नियुक्तीपत्र ईमेल '${cleanRecipient}' वर पाठवला!`,
        'success'
      );
      setSingleEmailModalItem(null);
      await loadDispatchListFromServer(true);
    } catch (err: any) {
      onFeedback('ईमेल पाठवताना त्रुटी: ' + (err?.message || ''), 'error');
    } finally {
      setIsSendingSingleEmail(false);
    }
  };

  // Save or Save & Send directly from the Pending/Invalid/Failed Quick-Fix Panel
  const handleQuickSaveEmail = async (item: DispatchOfficialItem) => {
    const draft = (quickEmailDrafts[item.id] ?? item.resolvedEmail ?? '').trim();
    if (!isValidEmailAddress(draft)) {
      onFeedback('कृपया वैध ईमेल पत्ता प्रविष्ट करा (उदा. name@gmail.com).', 'error');
      return;
    }
    setQuickRowBusy((prev) => ({ ...prev, [item.id]: 'saving' }));
    try {
      await persistEmailOverride(item.id, draft);
      setQuickEmailDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      await loadDispatchListFromServer(true);
      onFeedback(
        `'${formatOfficialFullName(item)}' यांचा ईमेल पत्ता (${draft}) सेव्ह झाला.`,
        'success'
      );
    } catch (err: any) {
      onFeedback('ईमेल सेव्ह करताना त्रुटी: ' + (err?.message || ''), 'error');
    } finally {
      setQuickRowBusy((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  };

  const handleQuickSaveAndSendEmail = async (item: DispatchOfficialItem) => {
    const draft = (quickEmailDrafts[item.id] ?? item.resolvedEmail ?? '').trim();
    if (!isValidEmailAddress(draft)) {
      onFeedback('कृपया वैध ईमेल पत्ता प्रविष्ट करा (उदा. name@gmail.com).', 'error');
      return;
    }
    setQuickRowBusy((prev) => ({ ...prev, [item.id]: 'sending' }));
    try {
      if (draft !== item.resolvedEmail) {
        await persistEmailOverride(item.id, draft);
      }
      const serialPadded = String(item.serialNo || 1).padStart(2, '0');
      const fullName = formatOfficialFullName(item);
      const res = await sendEmailForSingleItem({
        item,
        recipientEmail: draft,
        subject: `नियुक्तीपत्र (MS/2026/${serialPadded}) — ${fullName} | महासंघ`,
        customMessage: bulkMessage || DEFAULT_EMAIL_GREETING_MESSAGE,
        resendReason:
          item.dispatchLog?.lastStatus === 'failed'
            ? 'अयशस्वी ईमेल दुरुस्त करून पुन्हा पाठवला'
            : '',
      });
      if (!res.ok) {
        onFeedback(res.error || 'ईमेल प्रेषण अयशस्वी झाले.', 'error');
        await loadDispatchListFromServer(true);
        return;
      }
      setQuickEmailDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      await loadDispatchListFromServer(true);
      onFeedback(
        `'${fullName}' यांना '${draft}' वर तत्काळ PDF डाऊनलोड लिंकसह नियुक्तीपत्र ईमेल पाठवला!`,
        'success'
      );
    } catch (err: any) {
      onFeedback('ईमेल पाठवताना त्रुटी: ' + (err?.message || ''), 'error');
    } finally {
      setQuickRowBusy((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
    }
  };

  const quickEditedValidEntries = useMemo(() => {
    return districtIssueOfficials
      .map((item) => {
        const draft = (quickEmailDrafts[item.id] ?? '').trim();
        return { item, email: draft };
      })
      .filter((entry) => isValidEmailAddress(entry.email));
  }, [districtIssueOfficials, quickEmailDrafts]);

  const handleQuickSaveAndSendAllEdited = async () => {
    if (quickEditedValidEntries.length === 0) {
      onFeedback('कृपया आधी किमान एका सदस्याचा वैध ईमेल पत्ता प्रविष्ट करा.', 'error');
      return;
    }

    setIsBulkSending(true);
    cancelBulkRef.current = false;

    const failedIds: string[] = [];
    let succeeded = 0;
    let failed = 0;
    const CHUNK_SIZE = 10;

    setBulkProgress({
      total: quickEditedValidEntries.length,
      processed: 0,
      succeeded: 0,
      failed: 0,
      skippedPending: 0,
      currentName: formatOfficialFullName(quickEditedValidEntries[0].item),
      failedIds: [],
    });

    for (let start = 0; start < quickEditedValidEntries.length; start += CHUNK_SIZE) {
      if (cancelBulkRef.current) break;
      const chunk = quickEditedValidEntries.slice(start, start + CHUNK_SIZE);
      const batchLabel = `${formatOfficialFullName(chunk[0].item)}${
        chunk.length > 1 ? ` (+${chunk.length - 1} इतर)` : ''
      }`;

      setBulkProgress({
        total: quickEditedValidEntries.length,
        processed: start,
        succeeded,
        failed,
        skippedPending: 0,
        currentName: batchLabel,
        failedIds: [...failedIds],
      });

      // Persist edited email overrides for this chunk first
      await Promise.all(
        chunk.map(({ item, email }) => persistEmailOverride(item.id, email).catch(() => {}))
      );

      try {
        const chunkRes = await sendBulkEmailChunk({
          entries: chunk.map(({ item, email }) => {
            const fullName = formatOfficialFullName(item);
            const serialPadded = String(item.serialNo || 1).padStart(2, '0');
            return {
              officialId: item.id,
              recipientEmail: email,
              subject: `नियुक्तीपत्र (MS/2026/${serialPadded}) — ${fullName} | महासंघ`,
              resendReason:
                item.dispatchLog?.lastStatus === 'failed'
                  ? 'पेंडिंग / अयशस्वी ईमेल दुरुस्त करून पाठवला'
                  : '',
            };
          }),
          customMessage: bulkMessage || DEFAULT_EMAIL_GREETING_MESSAGE,
        });

        const clearedIds: string[] = [];
        for (const r of chunkRes.results) {
          if (r.ok) {
            succeeded += 1;
            clearedIds.push(r.officialId);
          } else {
            failed += 1;
            failedIds.push(r.officialId);
          }
        }
        if (clearedIds.length > 0) {
          setQuickEmailDrafts((prev) => {
            const next = { ...prev };
            for (const id of clearedIds) delete next[id];
            return next;
          });
        }
      } catch {
        for (const { item } of chunk) {
          failed += 1;
          failedIds.push(item.id);
        }
      }

      setBulkProgress({
        total: quickEditedValidEntries.length,
        processed: Math.min(start + chunk.length, quickEditedValidEntries.length),
        succeeded,
        failed,
        skippedPending: 0,
        currentName: batchLabel,
        failedIds: [...failedIds],
      });
    }

    setIsBulkSending(false);
    await loadDispatchListFromServer(true);

    if (failed === 0) {
      onFeedback(
        `एडिट केलेल्या सर्व ${succeeded} पेंडिंग पदाधिकाऱ्यांना तत्काळ डाऊनलोड लिंकसह नियुक्तीपत्र ईमेल पाठवले!`,
        'success'
      );
    } else {
      onFeedback(
        `एडिट केलेल्यांपैकी ${succeeded} ईमेल यशस्वी, ${failed} अयशस्वी झाले.`,
        'error'
      );
    }
  };

  const runBulkSendQueue = async (
    targets: DispatchOfficialItem[],
    skippedPendingCount = 0
  ) => {
    const validTargets = targets.filter((item) => isValidEmailAddress(item.resolvedEmail));
    if (validTargets.length === 0) {
      onFeedback(
        'पाठवण्यासाठी वैध ईमेल असलेले कोणतेही पात्र पदाधिकारी उपलब्ध नाहीत. खालील पेंडिंग यादीत ईमेल जोडून पाठवा.',
        'error'
      );
      return;
    }
    setShowBulkModal(false);
    setIsBulkSending(true);
    cancelBulkRef.current = false;

    const failedIds: string[] = [];
    let succeeded = 0;
    let failed = 0;
    const CHUNK_SIZE = 10;

    setBulkProgress({
      total: validTargets.length,
      processed: 0,
      succeeded: 0,
      failed: 0,
      skippedPending: skippedPendingCount,
      currentName: formatOfficialFullName(validTargets[0]),
      failedIds: [],
    });

    for (let start = 0; start < validTargets.length; start += CHUNK_SIZE) {
      if (cancelBulkRef.current) break;
      const chunk = validTargets.slice(start, start + CHUNK_SIZE);
      const batchLabel = `${formatOfficialFullName(chunk[0])}${
        chunk.length > 1 ? ` (+${chunk.length - 1} इतर)` : ''
      }`;

      setBulkProgress({
        total: validTargets.length,
        processed: start,
        succeeded,
        failed,
        skippedPending: skippedPendingCount,
        currentName: batchLabel,
        failedIds: [...failedIds],
      });

      try {
        const chunkRes = await sendBulkEmailChunk({
          entries: chunk.map((item) => ({
            officialId: item.id,
            recipientEmail: item.resolvedEmail,
          })),
          customMessage: bulkMessage,
          resendReason: bulkResendReason,
        });

        const okIds: string[] = [];
        for (const r of chunkRes.results) {
          if (r.ok) {
            succeeded += 1;
            okIds.push(r.officialId);
          } else {
            failed += 1;
            failedIds.push(r.officialId);
          }
        }
        if (okIds.length > 0) {
          setSelectedIds((prev) => {
            const next = { ...prev };
            for (const id of okIds) delete next[id];
            return next;
          });
        }
      } catch {
        for (const item of chunk) {
          failed += 1;
          failedIds.push(item.id);
        }
      }

      setBulkProgress({
        total: validTargets.length,
        processed: Math.min(start + chunk.length, validTargets.length),
        succeeded,
        failed,
        skippedPending: skippedPendingCount,
        currentName: batchLabel,
        failedIds: [...failedIds],
      });
    }

    setIsBulkSending(false);
    await loadDispatchListFromServer(true);

    if (failed > 0 || skippedPendingCount > 0) {
      setShowPendingIssuesPanel(true);
    }

    const pendingSuffix =
      skippedPendingCount > 0
        ? ` · ${skippedPendingCount} जणांचे ईमेल नसल्याने पेंडिंग ठेवले आहेत (खाली एडिट करून पाठवता येतील)`
        : '';

    if (failed === 0) {
      onFeedback(
        `${succeeded} वैध ईमेलधारकांना तत्काळ डाऊनलोड लिंकसह नियुक्तीपत्र ईमेल यशस्वीरित्या पाठवले!${pendingSuffix}`,
        'success'
      );
    } else {
      onFeedback(
        `${succeeded} ईमेल यशस्वी, ${failed} अयशस्वी झाले${pendingSuffix}. अयशस्वी नोंदी खालील पेंडिंग यादीत ईमेल दुरुस्त करून पाठवता येतील.`,
        'error'
      );
    }
  };

  const bulkScopeOfficials = useMemo(
    () => (bulkModalMode === 'district' ? districtScopedOfficials : selectedOfficialsList),
    [bulkModalMode, districtScopedOfficials, selectedOfficialsList]
  );

  const bulkMissingOrInvalidOfficials = useMemo(
    () => bulkScopeOfficials.filter((item) => !isValidEmailAddress(item.resolvedEmail)),
    [bulkScopeOfficials]
  );

  const bulkValidEmailOfficials = useMemo(
    () => bulkScopeOfficials.filter((item) => isValidEmailAddress(item.resolvedEmail)),
    [bulkScopeOfficials]
  );

  const bulkAlreadySentCount = useMemo(
    () =>
      bulkValidEmailOfficials.filter(
        (item) =>
          item.dispatchLog?.lastStatus === 'sent' &&
          (item.dispatchLog?.sendCount || 0) > 0
      ).length,
    [bulkValidEmailOfficials]
  );

  const bulkEligibleTargets = useMemo(() => {
    return bulkValidEmailOfficials.filter((item) => {
      const isSent =
        item.dispatchLog?.lastStatus === 'sent' &&
        (item.dispatchLog?.sendCount || 0) > 0;
      if (bulkSkipAlreadySent && isSent) return false;
      return true;
    });
  }, [bulkValidEmailOfficials, bulkSkipAlreadySent]);

  return (
    <div className="space-y-6">
      {/* ===================================================================== */}
      {/* PART A: UNIFIED APPOINTMENT LETTER STUDIO                             */}
      {/* ===================================================================== */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {/* Studio Header */}
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-base sm:text-lg font-bold text-[#193568] flex items-center gap-2">
              <Award className="w-5 h-5 text-[#b8860b] shrink-0" />
              <span>३. एकत्रित नियुक्तीपत्र स्टुडिओ (A4 Live Studio)</span>
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              राज्याध्यक्ष अधिकृत डिझाइनवर आधारित एकच टेम्पलेट — सर्व बदल सजीव प्रिव्ह्यू, नमुना PDF, ईमेल PDF व पोर्टल लिंकवर एकसारखे लागू होतात.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasUnsavedTemplateChanges && (
              <span className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-md">
                न जतन केलेले बदल
              </span>
            )}
            <button
              type="button"
              onClick={handleResetTemplateToDefault}
              className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              title="अधिकृत मूळ डिझाइनवर परत या"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>मूळ डिझाइन</span>
            </button>
            <button
              type="button"
              onClick={handleSaveTemplate}
              disabled={isSavingTemplate || isLoadingTemplate}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
            >
              {isSavingTemplate ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{isSavingTemplate ? 'सेव्ह होत आहे...' : 'टेम्पलेट सेव्ह करा'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadSamplePdf}
              disabled={isDownloadingSamplePdf}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#193568] hover:bg-[#11254a] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
            >
              {isDownloadingSamplePdf ? (
                <RefreshCw className="w-4 h-4 animate-spin text-[#efb24b]" />
              ) : (
                <Download className="w-4 h-4 text-[#efb24b]" />
              )}
              <span>
                {isDownloadingSamplePdf ? 'PDF तयार होत आहे...' : 'नमुना PDF डाऊनलोड'}
              </span>
            </button>
          </div>
        </div>

        {/* Studio Workspace: Left Inspector + Right Sticky Live A4 Preview */}
        <div className="grid grid-cols-1 xl:grid-cols-12">
          {/* Left Inspector Controls */}
          <div className="xl:col-span-5 border-b xl:border-b-0 xl:border-r border-slate-200 bg-slate-50/70 flex flex-col">
            {/* Section Switcher Tabs */}
            <div className="p-3 bg-white border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'typography', label: 'फॉन्ट व A4 मांडणी', icon: Type },
                  { id: 'visibility', label: 'घटक दाखवा/लपवा', icon: Eye },
                  { id: 'assets', label: 'लेटरहेड व सही', icon: ImageIcon },
                  { id: 'content', label: 'मजकूर संपादन', icon: Sliders },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeEditorSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveEditorSection(tab.id)}
                    className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors border ${
                      active
                        ? 'bg-[#193568] text-white border-[#193568]'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Control Panel */}
            <div className="p-4 space-y-4 text-xs overflow-y-auto xl:max-h-[760px]">
              {activeEditorSection === 'typography' && (
                <div className="space-y-4">
                  <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
                    <div className="font-bold text-slate-800">मराठी फॉन्ट व पूर्ण A4 संतुलन</div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        फॉन्ट शैली (Font Family)
                      </label>
                      <select
                        value={template.fontFamily}
                        onChange={(e) => updateTemplate('fontFamily', e.target.value)}
                        className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-xs font-semibold text-slate-800"
                      >
                        {LETTER_FONT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1 tabular-nums">
                          <span>मजकूर फॉन्ट साइज</span>
                          <span className="font-mono text-[#193568]">{template.bodyFontSize}px</span>
                        </div>
                        <input
                          type="range"
                          min={12}
                          max={20}
                          step={0.5}
                          value={template.bodyFontSize}
                          onChange={(e) =>
                            updateTemplate('bodyFontSize', Number(e.target.value))
                          }
                          className="w-full accent-[#193568]"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1 tabular-nums">
                          <span>ओळींमधील अंतर (Line Height)</span>
                          <span className="font-mono text-[#193568]">
                            {template.lineHeight.toFixed(2)}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1.35}
                          max={2.05}
                          step={0.02}
                          value={template.lineHeight}
                          onChange={(e) =>
                            updateTemplate('lineHeight', Number(e.target.value))
                          }
                          className="w-full accent-[#193568]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1 tabular-nums">
                          <span>लेटरहेड उंची</span>
                          <span className="font-mono text-[#193568]">
                            {template.headerMaxHeight}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={100}
                          max={230}
                          step={2}
                          value={template.headerMaxHeight}
                          onChange={(e) =>
                            updateTemplate('headerMaxHeight', Number(e.target.value))
                          }
                          className="w-full accent-[#193568]"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1 tabular-nums">
                          <span>वरचे अंतर (Vertical Offset)</span>
                          <span className="font-mono text-[#193568]">
                            {template.contentTopOffset}px
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-25}
                          max={45}
                          step={1}
                          value={template.contentTopOffset}
                          onChange={(e) =>
                            updateTemplate('contentTopOffset', Number(e.target.value))
                          }
                          className="w-full accent-[#193568]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
                    <div className="font-bold text-slate-800">संघटनात्मक रंगसंगती</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {(
                        [
                          { key: 'textColor', label: 'मुख्य मजकूर' },
                          { key: 'primaryColor', label: 'नेव्ही निळा' },
                          { key: 'accentColor', label: 'मरून शीर्षक' },
                          { key: 'goldColor', label: 'सोनेरी बॉर्डर' },
                        ] as const
                      ).map((c) => (
                        <label
                          key={c.key}
                          className="flex flex-col gap-1 text-[11px] font-semibold text-slate-600"
                        >
                          <span>{c.label}</span>
                          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded p-1">
                            <input
                              type="color"
                              value={template[c.key]}
                              onChange={(e) => updateTemplate(c.key, e.target.value)}
                              className="w-7 h-7 rounded border-0 cursor-pointer bg-transparent"
                            />
                            <span className="font-mono text-[10px] text-slate-600 uppercase">
                              {template[c.key]}
                            </span>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeEditorSection === 'visibility' && (
                <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-800">
                    नियुक्तीपत्रातील घटक दाखवा / लपवा
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        { key: 'showHeaderBanner', label: 'अधिकृत लेटरहेड बॅनर (/heding.jpg)' },
                        { key: 'showOutward', label: 'नियुक्ती पत्र क्र. व दिनांक' },
                        { key: 'showTitle', label: 'नियुक्तीपत्र शीर्षक (चॉकलेटी बॉक्स)' },
                        { key: 'showRecipient', label: 'प्रति (पदाधिकारी तपशील)' },
                        { key: 'showSubject', label: 'विषय ओळ (Subject)' },
                        { key: 'showBody', label: 'मुख्य मजकूर (परिच्छेद १ व २)' },
                        { key: 'showCallout', label: 'बहाल पद चौकट (Callout Box)' },
                        { key: 'showPara3', label: 'समारोप व शुभेच्छा परिच्छेद' },
                        { key: 'showSign1', label: 'स्वाक्षरी १ (राज्य सरचिटणीस)' },
                        { key: 'showSign2', label: 'स्वाक्षरी २ (संस्थापक राज्याध्यक्ष)' },
                      ] as const
                    ).map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center gap-2.5 p-2.5 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 cursor-pointer font-medium text-slate-700 min-h-[40px]"
                      >
                        <input
                          type="checkbox"
                          checked={template[item.key]}
                          onChange={(e) => updateTemplate(item.key, e.target.checked)}
                          className="w-4 h-4 rounded text-[#193568] accent-[#193568]"
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {activeEditorSection === 'assets' && (
                <div className="space-y-4">
                  <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
                    <div className="font-bold text-slate-800">लेटरहेड, पार्श्वभूमी व शिक्का</div>
                    <div className="space-y-2.5">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-semibold text-slate-700">
                            लेटरहेड बॅनर (डीफॉल्ट: /heding.jpg)
                          </label>
                          {template.headerImageUrl !== '/heding.jpg' && (
                            <button
                              type="button"
                              onClick={() => updateTemplate('headerImageUrl', '/heding.jpg')}
                              className="text-[11px] text-[#193568] underline cursor-pointer"
                            >
                              मूळ लेटरहेड ठेवा
                            </button>
                          )}
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadAsset(e, 'headerImageUrl', 1400, 450)}
                          className="w-full p-1.5 bg-slate-50 border border-slate-300 rounded text-[11px]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-semibold text-slate-700">
                            A4 पार्श्वभूमी इमेज (ऐच्छिक)
                          </label>
                          {template.bgImageUrl && (
                            <button
                              type="button"
                              onClick={() => updateTemplate('bgImageUrl', '')}
                              className="text-[11px] text-rose-700 underline cursor-pointer"
                            >
                              काढून टाका
                            </button>
                          )}
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadAsset(e, 'bgImageUrl', 1200, 1700)}
                          className="w-full p-1.5 bg-slate-50 border border-slate-300 rounded text-[11px]"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[11px] font-semibold text-slate-700">
                            विशेष शिक्का / अतिरिक्त प्रतिमा (ऐच्छिक)
                          </label>
                          {template.customImageUrl && (
                            <button
                              type="button"
                              onClick={() => updateTemplate('customImageUrl', '')}
                              className="text-[11px] text-rose-700 underline cursor-pointer"
                            >
                              काढून टाका
                            </button>
                          )}
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadAsset(e, 'customImageUrl', 600, 300)}
                          className="w-full p-1.5 bg-slate-50 border border-slate-300 rounded text-[11px]"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
                    <div className="font-bold text-slate-800">स्वाक्षरी व पदनाम व्यवस्थापन</div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="font-bold text-slate-700 text-[11px]">स्वाक्षरी १ (डावीकडे)</div>
                        <input
                          type="text"
                          value={template.sign1Name}
                          onChange={(e) => updateTemplate('sign1Name', e.target.value)}
                          placeholder="नाव"
                          className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-semibold"
                        />
                        <textarea
                          rows={2}
                          value={template.sign1Role}
                          onChange={(e) => updateTemplate('sign1Role', e.target.value)}
                          placeholder="पदनाम"
                          className="w-full p-2 bg-white border border-slate-300 rounded text-xs"
                        />
                        <div>
                          <div className="flex justify-between mb-1 text-[10px] text-slate-600">
                            <span>स्वाक्षरी प्रतिमा (ऐच्छिक)</span>
                            {template.sign1ImageUrl && (
                              <button
                                type="button"
                                onClick={() => updateTemplate('sign1ImageUrl', '')}
                                className="text-rose-700 underline cursor-pointer"
                              >
                                काढा
                              </button>
                            )}
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleUploadAsset(e, 'sign1ImageUrl', 500, 220)}
                            className="w-full p-1 bg-white border border-slate-300 rounded text-[10px]"
                          />
                        </div>
                      </div>

                      <div className="space-y-2 p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                        <div className="font-bold text-[#851216] text-[11px]">स्वाक्षरी २ (राज्याध्यक्ष)</div>
                        <input
                          type="text"
                          value={template.sign2Name}
                          onChange={(e) => updateTemplate('sign2Name', e.target.value)}
                          placeholder="नाव"
                          className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-semibold"
                        />
                        <textarea
                          rows={2}
                          value={template.sign2Role}
                          onChange={(e) => updateTemplate('sign2Role', e.target.value)}
                          placeholder="पदनाम"
                          className="w-full p-2 bg-white border border-slate-300 rounded text-xs"
                        />
                        <div>
                          <div className="flex justify-between mb-1 text-[10px] text-slate-600">
                            <span>सही प्रतिमा (/sign.jpg)</span>
                            {template.sign2ImageUrl !== '/sign.jpg' && (
                              <button
                                type="button"
                                onClick={() => updateTemplate('sign2ImageUrl', '/sign.jpg')}
                                className="text-[#193568] underline cursor-pointer"
                              >
                                मूळ सही
                              </button>
                            )}
                          </div>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => handleUploadAsset(e, 'sign2ImageUrl', 500, 220)}
                            className="w-full p-1 bg-white border border-slate-300 rounded text-[10px]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeEditorSection === 'content' && (
                <div className="bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-800">नियुक्तीपत्र मजकूर संपादन</div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                        शीर्षक पट्टी (Title)
                      </label>
                      <input
                        type="text"
                        value={template.titleText}
                        onChange={(e) => updateTemplate('titleText', e.target.value)}
                        className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                        अभिवादन (Greeting)
                      </label>
                      <input
                        type="text"
                        value={template.greetingText}
                        onChange={(e) => updateTemplate('greetingText', e.target.value)}
                        className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-semibold"
                      />
                    </div>
                  </div>

                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                    <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={template.useDynamicSubject}
                        onChange={(e) =>
                          updateTemplate('useDynamicSubject', e.target.checked)
                        }
                        className="w-4 h-4 rounded accent-[#193568]"
                      />
                      <span>पदानुसार स्वयंचलित विषय (तालुका / जिल्हा / विभाग / राज्य)</span>
                    </label>
                    {!template.useDynamicSubject && (
                      <input
                        type="text"
                        value={template.customSubjectText}
                        onChange={(e) =>
                          updateTemplate('customSubjectText', e.target.value)
                        }
                        className="w-full p-2 bg-white border border-slate-300 rounded text-xs font-semibold"
                        placeholder="कस्टम विषय ओळ..."
                      />
                    )}
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      परिच्छेद १ (संघटना परिचय)
                    </label>
                    <textarea
                      rows={3}
                      value={template.para1Text}
                      onChange={(e) => updateTemplate('para1Text', e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded text-xs leading-relaxed"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      परिच्छेद २ (कार्यगौरव व निवड)
                    </label>
                    <textarea
                      rows={3}
                      value={template.para2Text}
                      onChange={(e) => updateTemplate('para2Text', e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded text-xs leading-relaxed"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                        पद चौकट वरील ओळ
                      </label>
                      <input
                        type="text"
                        value={template.calloutPrefixText}
                        onChange={(e) =>
                          updateTemplate('calloutPrefixText', e.target.value)
                        }
                        className="w-full p-2 bg-white border border-slate-300 rounded text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                        पद चौकट खालील ओळ
                      </label>
                      <input
                        type="text"
                        value={template.calloutSuffixText}
                        onChange={(e) =>
                          updateTemplate('calloutSuffixText', e.target.value)
                        }
                        className="w-full p-2 bg-white border border-slate-300 rounded text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      परिच्छेद ३ (समारोप व शुभेच्छा)
                    </label>
                    <textarea
                      rows={3}
                      value={template.para3Text}
                      onChange={(e) => updateTemplate('para3Text', e.target.value)}
                      className="w-full p-2 bg-white border border-slate-300 rounded text-xs leading-relaxed"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Live A4 Preview Pane */}
          <div className="xl:col-span-7 bg-slate-100 p-4 flex flex-col gap-3">
            <div className="bg-white rounded-lg border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-bold text-[#193568] shrink-0">सजीव A4 प्रिव्ह्यू:</span>
                <select
                  value={previewOfficialId}
                  onChange={(e) => setPreviewOfficialId(e.target.value)}
                  className="max-w-[240px] px-2 py-1 bg-slate-50 border border-slate-300 rounded text-xs font-medium text-slate-800 truncate"
                >
                  <option value="__sample__">नमुना पदाधिकारी (श्री. संतोष पाटील - बीड)</option>
                  {dispatchItems.slice(0, 80).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.district} · {formatOfficialFullName(o)} ({o.appointedPost})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">झूम:</span>
                {[0.55, 0.68, 0.8, 0.92].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setPreviewScale(z)}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-bold cursor-pointer border ${
                      previewScale === z
                        ? 'bg-[#193568] text-white border-[#193568]'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {Math.round(z * 100)}%
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-auto py-2 flex justify-center">
              <AppointmentLetterA4Sheet
                member={activePreviewMember.member}
                serialNo={activePreviewMember.serialNo}
                template={template}
                scale={previewScale}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* PART B: DISTRICT-WISE REAL EMAIL DISPATCH MANAGER                     */}
      {/* ===================================================================== */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#193568] text-white border-b-2 border-[#b8860b] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-base sm:text-lg font-bold flex items-center gap-2">
              <Mail className="w-5 h-5 text-[#efb24b] shrink-0" />
              <span>४. जिल्हानिहाय नियुक्तीपत्र ईमेल वितरण प्रणाली (contact@mahasangh.in)</span>
            </h4>
            <p className="text-xs text-slate-200 mt-0.5">
              जिल्हाध्यक्ष लॉगिनद्वारे नोंदवलेले सर्व जिल्ह्यांतील पदाधिकारी, सदस्य अर्जातून जुळवलेले ईमेल पत्ते आणि अधिकृत PDF + पोर्टल लिंक ईमेल प्रेषण.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadDispatchListFromServer(true)}
            disabled={isLoadingDispatch}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDispatch ? 'animate-spin' : ''}`} />
            <span>यादी रिफ्रेश करा</span>
          </button>
        </div>

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 border-b border-slate-200 bg-slate-50 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">एकूण पदाधिकारी</div>
            <div className="text-xl font-bold text-[#193568] font-mono tabular-nums mt-0.5">
              {dispatchSummary.totalOfficials}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">सक्रिय जिल्हे</div>
            <div className="text-xl font-bold text-slate-800 font-mono tabular-nums mt-0.5">
              {dispatchSummary.totalDistricts}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">ईमेल उपलब्ध</div>
            <div className="text-xl font-bold text-emerald-700 font-mono tabular-nums mt-0.5">
              {dispatchSummary.withEmail}
            </div>
          </div>
          <div className="p-3.5">
            <div className="text-[11px] font-semibold text-slate-500">ईमेल उपलब्ध नाही</div>
            <div className="text-xl font-bold text-amber-700 font-mono tabular-nums mt-0.5">
              {dispatchSummary.missingEmail}
            </div>
          </div>
          <div className="p-3.5 col-span-2 sm:col-span-1">
            <div className="text-[11px] font-semibold text-slate-500">ईमेल पाठवलेले</div>
            <div className="text-xl font-bold text-[#851216] font-mono tabular-nums mt-0.5">
              {dispatchSummary.sentCount}
            </div>
          </div>
        </div>

        {/* District Selector, Filters & Bulk Action Bar */}
        <div className="p-4 bg-white border-b border-slate-200 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                जिल्हा निवडा (पदाधिकारी संख्येसह)
              </label>
              <select
                value={selectedDistrict}
                onChange={(e) => {
                  setSelectedDistrict(e.target.value);
                  setSelectedIds({});
                }}
                className="w-full min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs sm:text-sm font-bold text-[#193568]"
              >
                <option value="__ALL__">
                  सर्व जिल्हे ({dispatchSummary.totalOfficials} पदाधिकारी)
                </option>
                {districtStats.map((d) => (
                  <option key={d.district} value={d.district}>
                    {d.district} — {d.total} पदाधिकारी ({d.withEmail} ईमेल · {d.sentCount} पाठवले)
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                प्रेषण स्थिती फिल्टर
              </label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full min-h-[42px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800"
              >
                <option value="all">सर्व नोंदी ({districtScopedOfficials.length})</option>
                <option value="pending">ईमेल पाठवणे बाकी (वैध ईमेल)</option>
                <option value="sent">आधीच पाठवलेले</option>
                <option value="missing_email">ईमेल उपलब्ध नाही / चुकीचा</option>
                <option value="failed">अयशस्वी / चुकीचा ईमेल</option>
              </select>
            </div>

            <div className="md:col-span-5">
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                शोधा (नाव / पद / तालुका / मोबाईल / ईमेल)
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="पदाधिकारी नाव, तालुका किंवा मोबाईल टाका..."
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* Bulk Selection & Non-Blocking District Dispatch Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
              <button
                type="button"
                onClick={toggleSelectAllVisible}
                disabled={visibleSelectableOfficials.length === 0 || isBulkSending}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Users className="w-3.5 h-3.5 text-[#193568]" />
                <span>
                  {allVisibleSelected
                    ? 'निवड रद्द करा'
                    : `पात्र सर्व निवडा (${visibleSelectableOfficials.length})`}
                </span>
              </button>

              {selectedOfficialsList.length > 0 && (
                <span className="font-semibold text-[#193568] tabular-nums">
                  निवडलेले: {selectedOfficialsList.length} पदाधिकारी
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {bulkProgress && bulkProgress.failedIds.length > 0 && !isBulkSending && (
                <button
                  type="button"
                  onClick={() => {
                    const retryTargets = dispatchItems.filter(
                      (item) =>
                        bulkProgress.failedIds.includes(item.id) &&
                        isValidEmailAddress(item.resolvedEmail)
                    );
                    runBulkSendQueue(retryTargets, 0);
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>अयशस्वी पुन्हा पाठवा ({bulkProgress.failedIds.length})</span>
                </button>
              )}

              {selectedOfficialsList.length > 0 && (
                <button
                  type="button"
                  disabled={isBulkSending}
                  onClick={() => {
                    setBulkModalMode('selected');
                    setShowBulkModal(true);
                  }}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#193568] bg-white hover:bg-slate-50 text-[#193568] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 transition-colors"
                >
                  <Send className="w-3.5 h-3.5 text-[#df6b16]" />
                  <span>निवडलेल्यांना पाठवा ({selectedOfficialsList.length})</span>
                </button>
              )}

              <button
                type="button"
                disabled={districtValidEmailOfficials.length === 0 || isBulkSending}
                onClick={() => {
                  setBulkModalMode('district');
                  setShowBulkModal(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#193568] hover:bg-[#11254a] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 transition-colors tabular-nums"
                title="ईमेल नसलेले सदस्य पेंडिंग राहतील; सर्व वैध ईमेलधारकांना लगेच मेल जातील"
              >
                <Send className="w-3.5 h-3.5 text-[#efb24b]" />
                <span>
                  {selectedDistrict === '__ALL__'
                    ? `सर्व पात्र ईमेल पाठवा (${districtPendingValidCount > 0 ? districtPendingValidCount : districtValidEmailOfficials.length}/${districtScopedOfficials.length})`
                    : `${selectedDistrict} जिल्हा ईमेल पाठवा (${districtPendingValidCount > 0 ? districtPendingValidCount : districtValidEmailOfficials.length}/${districtScopedOfficials.length})`}
                </span>
              </button>
            </div>
          </div>

          {/* Non-blocking dispatch info note */}
          {districtIssueOfficials.length > 0 && (
            <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
              <span>
                <strong className="text-[#193568]">
                  {selectedDistrict === '__ALL__' ? 'सर्व जिल्हे' : `${selectedDistrict} जिल्हा`}:
                </strong>{' '}
                एकूण <strong className="font-mono tabular-nums">{districtScopedOfficials.length}</strong> पैकी{' '}
                <strong className="text-emerald-700 font-mono tabular-nums">
                  {districtValidEmailOfficials.length}
                </strong>{' '}
                वैध ईमेलना तात्काळ मेल पाठवता येतील —{' '}
                <strong className="text-amber-800 font-mono tabular-nums">
                  {districtIssueOfficials.length}
                </strong>{' '}
                पेंडिंग / चुकीचे ईमेल खालील बॉक्समध्ये एडिट करून नंतर पाठवता येतील (प्रेषण थांबणार नाही).
              </span>
            </div>
          )}

          {/* Live Bulk Queue Progress Bar */}
          {bulkProgress && (isBulkSending || bulkProgress.processed > 0) && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-bold text-[#193568] flex items-center gap-2 tabular-nums">
                  {isBulkSending ? (
                    <RefreshCw className="w-4 h-4 animate-spin text-[#df6b16]" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  )}
                  <span>
                    {isBulkSending
                      ? `ईमेल पाठवत आहे (${bulkProgress.processed}/${bulkProgress.total}): ${bulkProgress.currentName}`
                      : `सामूहिक प्रेषण पूर्ण: ${bulkProgress.succeeded} यशस्वी · ${bulkProgress.failed} अयशस्वी${
                          bulkProgress.skippedPending > 0
                            ? ` · ${bulkProgress.skippedPending} पेंडिंग (ईमेल नाही/चुकीचा)`
                            : ''
                        }`}
                  </span>
                </div>
                {isBulkSending ? (
                  <button
                    type="button"
                    onClick={() => {
                      cancelBulkRef.current = true;
                    }}
                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    थांबवा
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setBulkProgress(null)}
                    className="text-slate-500 hover:text-slate-800 text-[11px] font-semibold cursor-pointer"
                  >
                    बंद करा
                  </button>
                )}
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#193568] transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (bulkProgress.processed / Math.max(1, bulkProgress.total)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Dedicated Pending / Missing / Invalid / Failed Emails Quick-Edit & Send Panel */}
          {districtIssueOfficials.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50/40 overflow-hidden">
              <div className="w-full px-4 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowPendingIssuesPanel((prev) => !prev)}
                  className="flex items-center gap-2 text-left cursor-pointer flex-1 min-w-[240px]"
                >
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-amber-950">
                      ईमेल नसलेले / चुकीचे किंवा अयशस्वी (पेंडिंग) — येथे ईमेल एडिट करून पाठवा ({districtIssueOfficials.length})
                    </div>
                    <div className="text-[11px] text-amber-900/80">
                      या सदस्यांमुळे जिल्ह्यातील इतर ईमेल प्रेषण थांबणार नाही. येथे योग्य ईमेल टाकून थेट &apos;सेव्ह करून पाठवा&apos; क्लिक करा.
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {quickEditedValidEntries.length > 0 && (
                    <button
                      type="button"
                      disabled={isBulkSending}
                      onClick={handleQuickSaveAndSendAllEdited}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>एडिट केलेले सर्व पाठवा ({quickEditedValidEntries.length})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowPendingIssuesPanel((prev) => !prev)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white/80 hover:bg-white text-xs font-bold text-amber-900 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>{showPendingIssuesPanel ? 'लपवा' : 'यादी पहा'}</span>
                    {showPendingIssuesPanel ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {showPendingIssuesPanel && (
                <div className="max-h-[360px] overflow-y-auto divide-y divide-amber-200/80 bg-white">
                  {districtIssueOfficials.map((item) => {
                    const fullName = formatOfficialFullName(item);
                    const displayPost = formatAppointedPostWithTaluka(
                      item.appointedPost,
                      item.taluka
                    );
                    const serialPadded = String(item.serialNo || 1).padStart(2, '0');
                    const draftValue =
                      quickEmailDrafts[item.id] !== undefined
                        ? quickEmailDrafts[item.id]
                        : item.resolvedEmail || item.rawInvalidEmail || '';
                    const rowBusy = quickRowBusy[item.id];
                    const hasAnyEmailText = Boolean(item.resolvedEmail?.trim());
                    const isEmailValid = isValidEmailAddress(item.resolvedEmail);
                    const isFailed = item.dispatchLog?.lastStatus === 'failed';

                    let issueLabel = 'ईमेल पत्ता उपलब्ध नाही (पेंडिंग)';
                    if (item.rawInvalidEmail && !hasAnyEmailText) {
                      issueLabel = `चुकीचा ईमेल ('${item.rawInvalidEmail}') — दुरुस्त करा`;
                    } else if (hasAnyEmailText && !isEmailValid) {
                      issueLabel = 'चुकीचा ईमेल फॉरमॅट — दुरुस्त करा';
                    } else if (isFailed) {
                      issueLabel = item.dispatchLog?.lastError
                        ? `प्रेषण अयशस्वी: ${item.dispatchLog.lastError}`
                        : 'प्रेषण अयशस्वी — ईमेल तपासून पुन्हा पाठवा';
                    }

                    return (
                      <div
                        key={item.id}
                        className="p-3 sm:px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 hover:bg-amber-50/30"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono text-[11px] font-bold text-[#851216] tabular-nums">
                              MS/2026/{serialPadded}
                            </span>
                            <span className="font-bold text-xs sm:text-[13px] text-[#193568]">
                              {fullName}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-600">
                              ({displayPost} · {item.district})
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]">
                            <span className="font-mono text-slate-600 tabular-nums">
                              मो.: {item.mobile || '—'}
                            </span>
                            <span className="font-semibold text-rose-700">{issueLabel}</span>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 lg:w-[430px] shrink-0">
                          <input
                            type="email"
                            value={draftValue}
                            disabled={Boolean(rowBusy) || isBulkSending}
                            onChange={(e) =>
                              setQuickEmailDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            placeholder="योग्य ईमेल पत्ता टाका (उदा. name@gmail.com)"
                            className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 focus:border-[#193568] bg-white text-xs font-mono text-slate-800"
                          />
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={Boolean(rowBusy) || isBulkSending || !draftValue.trim()}
                              onClick={() => handleQuickSaveEmail(item)}
                              className="min-h-[38px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                            >
                              {rowBusy === 'saving' ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Save className="w-3.5 h-3.5 text-[#193568]" />
                              )}
                              <span>सेव्ह</span>
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(rowBusy) || isBulkSending || !draftValue.trim()}
                              onClick={() => handleQuickSaveAndSendEmail(item)}
                              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#193568] hover:bg-[#11254a] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-45"
                            >
                              {rowBusy === 'sending' ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#efb24b]" />
                              ) : (
                                <Send className="w-3.5 h-3.5 text-[#efb24b]" />
                              )}
                              <span>
                                {rowBusy === 'sending' ? 'पाठवत आहे...' : 'सेव्ह करून पाठवा'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {dispatchError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{dispatchError}</span>
            </div>
          )}
        </div>

        {/* Officials Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    disabled={visibleSelectableOfficials.length === 0 || isBulkSending}
                    onChange={toggleSelectAllVisible}
                    aria-label="सर्व निवडा"
                    className="w-4 h-4 rounded accent-[#193568] cursor-pointer"
                  />
                </th>
                <th className="py-3 px-3 w-28">जावक क्र.</th>
                <th className="py-3 px-3">पदाधिकारी नाव व नियुक्त पद</th>
                <th className="py-3 px-3">जिल्हा / तालुका</th>
                <th className="py-3 px-3 min-w-[230px]">मोबाईल व नोंदणीकृत ईमेल</th>
                <th className="py-3 px-3 text-center w-36">ईमेल स्थिती</th>
                <th className="py-3 px-3 text-center w-44">कृती</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {isLoadingDispatch ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <RefreshCw className="w-6 h-6 animate-spin text-[#193568] mx-auto mb-2" />
                    सर्व जिल्ह्यांतील पदाधिकारी व सदस्य ईमेल जुळवले जात आहेत...
                  </td>
                </tr>
              ) : filteredOfficials.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    निवडलेल्या फिल्टरमध्ये कोणतेही पदाधिकारी आढळले नाहीत.
                  </td>
                </tr>
              ) : (
                filteredOfficials.map((item) => {
                  const fullName = formatOfficialFullName(item);
                  const displayPost = formatAppointedPostWithTaluka(
                    item.appointedPost,
                    item.taluka
                  );
                  const serialPadded = String(item.serialNo || 1).padStart(2, '0');
                  const isSent =
                    item.dispatchLog?.lastStatus === 'sent' &&
                    (item.dispatchLog?.sendCount || 0) > 0;
                  const isFailed = item.dispatchLog?.lastStatus === 'failed';
                  const isEditingThisEmail = editingEmailId === item.id;

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        selectedIds[item.id] ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="py-3 px-3 text-center align-top">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedIds[item.id])}
                          disabled={!isValidEmailAddress(item.resolvedEmail) || isBulkSending}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setSelectedIds((prev) => {
                              const next = { ...prev };
                              if (checked) next[item.id] = true;
                              else delete next[item.id];
                              return next;
                            });
                          }}
                          title={
                            isValidEmailAddress(item.resolvedEmail)
                              ? 'ईमेलसाठी निवडा'
                              : 'आधी वैध ईमेल पत्ता जोडा / दुरुस्त करा'
                          }
                          className="w-4 h-4 rounded accent-[#193568] cursor-pointer disabled:opacity-40"
                        />
                      </td>

                      <td className="py-3 px-3 font-mono font-bold text-[#851216] tabular-nums align-top whitespace-nowrap">
                        MS/2026/{serialPadded}
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="font-bold text-[#193568] text-[13px] leading-snug">
                          {fullName}
                        </div>
                        <div className="text-[11px] font-semibold text-amber-900 mt-0.5">
                          {displayPost}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-slate-700 align-top">
                        <div className="font-semibold text-slate-800">{item.district}</div>
                        {item.taluka && (
                          <div className="text-[11px] text-slate-500">तालुका: {item.taluka}</div>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top">
                        <div className="font-mono text-[11px] text-slate-700 tabular-nums">
                          {item.mobile || '—'}
                        </div>

                        {isEditingThisEmail ? (
                          <div className="mt-1.5 flex items-center gap-1">
                            <input
                              type="email"
                              value={editingEmailDraft}
                              onChange={(e) => setEditingEmailDraft(e.target.value)}
                              placeholder="name@example.com"
                              className="flex-1 min-w-[160px] px-2 py-1 border border-[#193568] rounded text-[11px] font-mono bg-white"
                              autoFocus
                            />
                            <button
                              type="button"
                              disabled={isSavingInlineEmail}
                              onClick={() => handleSaveInlineEmail(item.id)}
                              className="p-1.5 rounded bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer disabled:opacity-50"
                              title="ईमेल सेव्ह करा"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEmailId(null);
                                setEditingEmailDraft('');
                              }}
                              className="p-1.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
                              title="रद्द करा"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="mt-1 flex items-center gap-1.5">
                            {item.resolvedEmail ? (
                              <span
                                className={`font-mono text-[11px] truncate max-w-[195px] ${
                                  isValidEmailAddress(item.resolvedEmail)
                                    ? 'text-slate-800'
                                    : 'text-rose-700 font-semibold'
                                }`}
                                title={
                                  isValidEmailAddress(item.resolvedEmail)
                                    ? item.resolvedEmail
                                    : `चुकीचा ईमेल: ${item.resolvedEmail}`
                                }
                              >
                                {item.resolvedEmail}
                                {!isValidEmailAddress(item.resolvedEmail) && ' (चुकीचा)'}
                              </span>
                            ) : (
                              <span className="text-[11px] font-semibold text-rose-700">
                                ईमेल उपलब्ध नाही (पेंडिंग)
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEmailId(item.id);
                                setEditingEmailDraft(item.resolvedEmail || '');
                              }}
                              className="p-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
                              title="ईमेल पत्ता जोडा / दुरुस्त करा"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        {!isEditingThisEmail && item.resolvedEmail && (
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {item.emailSource === 'override'
                              ? 'सुपर अॅडमिनद्वारे संपादित'
                              : 'सदस्य नोंदणी अर्जातून'}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-center align-top">
                        {isSent ? (
                          <div className="space-y-0.5">
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[11px]">
                              पाठवले ({item.dispatchLog?.sendCount}x)
                            </span>
                            <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                              {item.dispatchLog?.sentAt?.slice(0, 10)}
                            </div>
                          </div>
                        ) : isFailed ? (
                          <div className="space-y-0.5">
                            <span
                              className="inline-block px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 font-bold text-[11px]"
                              title={item.dispatchLog?.lastError || ''}
                            >
                              अयशस्वी
                            </span>
                            {item.dispatchLog?.lastError && (
                              <div className="text-[10px] text-rose-600 truncate max-w-[125px] mx-auto">
                                {item.dispatchLog.lastError}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-[11px]">
                            बाकी
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-center align-top">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewModalOfficial(item)}
                            className="min-h-[34px] px-2.5 py-1.5 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[#193568] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            title="नियुक्तीपत्र पहा व PDF डाऊनलोड करा"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>पहा</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBulkSending}
                            onClick={() => openSingleEmailModal(item)}
                            className="min-h-[34px] px-2.5 py-1.5 rounded-md bg-[#193568] hover:bg-[#11254a] text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3 h-3 text-[#efb24b]" />
                            <span>{isSent ? 'पुन्हा पाठवा' : 'ईमेल'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* MODAL 1: OFFICIAL A4 LETTER PREVIEW & DIRECT PDF DOWNLOAD             */}
      {/* ===================================================================== */}
      {previewModalOfficial && (
        <div
          className="fixed inset-0 z-[99999] bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-300 shadow-2xl max-w-4xl w-full max-h-[94dvh] flex flex-col overflow-hidden">
            <div className="px-4 py-3 bg-[#193568] text-white flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#b8860b]">
              <div className="text-sm font-bold flex items-center gap-2">
                <Award className="w-4 h-4 text-[#efb24b]" />
                <span>
                  {formatOfficialFullName(previewModalOfficial)} — MS/2026/
                  {String(previewModalOfficial.serialNo || 1).padStart(2, '0')}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <a
                  href={`/appointment-letter?token=${encodeURIComponent(
                    previewModalOfficial.portalToken
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[36px] px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white border border-white/25 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>पोर्टल लिंक</span>
                </a>
                <button
                  type="button"
                  disabled={isDownloadingOfficialPdf}
                  onClick={() => handleDownloadSingleOfficialPdf(previewModalOfficial)}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-md bg-[#df6b16] hover:bg-[#c2590d] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isDownloadingOfficialPdf ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isDownloadingOfficialPdf ? 'तयार होत आहे...' : 'PDF डाऊनलोड'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewModalOfficial(null)}
                  className="min-h-[36px] px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white text-xs font-semibold cursor-pointer"
                >
                  बंद करा
                </button>
              </div>
            </div>

            <div className="overflow-auto p-4 sm:p-6 bg-slate-100 flex justify-center">
              <AppointmentLetterA4Sheet
                member={previewModalOfficial}
                serialNo={previewModalOfficial.serialNo || 1}
                template={template}
                scale={0.85}
              />
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 2: SINGLE OFFICIAL REAL SMTP EMAIL COMPOSER                     */}
      {/* ===================================================================== */}
      {singleEmailModalItem && (
        <div
          className="fixed inset-0 z-[99999] bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-300 shadow-2xl max-w-xl w-full p-5 space-y-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-[#193568] flex items-center gap-2">
                <Mail className="w-5 h-5 text-[#df6b16]" />
                <span>नियुक्तीपत्र ईमेल प्रेषण (त्वरित PDF डाऊनलोड लिंक)</span>
              </h3>
              <button
                type="button"
                onClick={() => setSingleEmailModalItem(null)}
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="font-bold text-[#193568] text-sm">
                  {formatOfficialFullName(singleEmailModalItem)}
                </div>
                <div className="text-slate-600 mt-0.5">
                  {formatAppointedPostWithTaluka(
                    singleEmailModalItem.appointedPost,
                    singleEmailModalItem.taluka
                  )}{' '}
                  · {singleEmailModalItem.district} ·{' '}
                  <span className="font-mono text-[#851216] font-bold">
                    MS/2026/{String(singleEmailModalItem.serialNo || 1).padStart(2, '0')}
                  </span>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  प्राप्तकर्ता ईमेल पत्ता:
                </label>
                <input
                  type="email"
                  value={singleRecipientEmail}
                  onChange={(e) => setSingleRecipientEmail(e.target.value)}
                  placeholder="official@example.com"
                  className="w-full min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  ईमेल विषय (Subject):
                </label>
                <input
                  type="text"
                  value={singleSubject}
                  onChange={(e) => setSingleSubject(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold"
                />
              </div>

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  अभिनंदनपर संदेश (ईमेलमध्ये जोडला जाईल):
                </label>
                <textarea
                  rows={4}
                  value={singleMessage}
                  onChange={(e) => setSingleMessage(e.target.value)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-xs leading-relaxed"
                />
              </div>

              {singleEmailModalItem.dispatchLog?.lastStatus === 'sent' &&
                (singleEmailModalItem.dispatchLog?.sendCount || 0) > 0 && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-1.5">
                    <div className="font-bold text-amber-900">
                      हा ईमेल आधीच पाठवला आहे ({singleEmailModalItem.dispatchLog.sentAt.slice(0, 10)} ·{' '}
                      {singleEmailModalItem.dispatchLog.sendCount} वेळा)
                    </div>
                    <label className="font-semibold text-amber-900 block">
                      पुन्हा पाठवण्याचे कारण (आवश्यक):
                    </label>
                    <input
                      type="text"
                      value={singleResendReason}
                      onChange={(e) => setSingleResendReason(e.target.value)}
                      placeholder="उदा. ईमेल पत्ता अद्ययावत केला / टेम्पलेट दुरुस्त केले..."
                      className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-amber-300 rounded text-xs"
                    />
                  </div>
                )}

              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-emerald-950 text-[11px] leading-relaxed">
                <strong>जलद प्रेषण (जड PDF अटॅचमेंटशिवाय):</strong> <code>contact@mahasangh.in</code> वरून हलका अधिकृत ईमेल व <strong>१-क्लिक थेट A4 PDF डाऊनलोड लिंक</strong> पाठवली जाईल. यामुळे ईमेल झटपट पोहोचतो आणि सर्व्हर/डेटाबेसवर कोणताही ताण पडत नाही.
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSingleEmailModalItem(null)}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  रद्द करा
                </button>
                <button
                  type="button"
                  disabled={isSendingSingleEmail}
                  onClick={handleConfirmSingleEmailSend}
                  className="min-h-[40px] px-5 py-2 rounded-lg bg-[#193568] hover:bg-[#11254a] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSendingSingleEmail ? (
                    <RefreshCw className="w-4 h-4 animate-spin text-[#efb24b]" />
                  ) : (
                    <Send className="w-4 h-4 text-[#efb24b]" />
                  )}
                  <span>
                    {isSendingSingleEmail ? 'ईमेल पाठवत आहे...' : 'जलद ईमेल व लिंक पाठवा'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: BULK DISTRICT EMAIL DISPATCH CONFIRMATION                    */}
      {/* ===================================================================== */}
      {showBulkModal && (
        <div
          className="fixed inset-0 z-[99999] bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-xl border border-slate-300 shadow-2xl max-w-lg w-full p-5 space-y-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="font-bold text-base text-[#193568] flex items-center gap-2">
                <Send className="w-4 h-4 text-[#df6b16]" />
                <span>
                  {bulkModalMode === 'district'
                    ? selectedDistrict === '__ALL__'
                      ? 'सर्व जिल्ह्यांतील ईमेल प्रेषण पुष्टीकरण'
                      : `${selectedDistrict} जिल्हा ईमेल प्रेषण पुष्टीकरण`
                    : 'निवडलेल्या पदाधिकाऱ्यांना ईमेल प्रेषण पुष्टीकरण'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="p-1 text-slate-500 hover:text-slate-800 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2 bg-slate-50 p-3 rounded-lg border border-slate-200 tabular-nums">
                <div>
                  <div className="text-[11px] text-slate-500">एकूण पदाधिकारी</div>
                  <div className="text-lg font-bold text-[#193568] font-mono">
                    {bulkScopeOfficials.length}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">ईमेल पाठवले जाणारे</div>
                  <div className="text-lg font-bold text-emerald-700 font-mono">
                    {bulkEligibleTargets.length}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">पेंडिंग (ईमेल नाही/चुकीचा)</div>
                  <div className="text-lg font-bold text-amber-700 font-mono">
                    {bulkMissingOrInvalidOfficials.length}
                  </div>
                </div>
              </div>

              {bulkMissingOrInvalidOfficials.length > 0 && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-950 text-[11px] leading-relaxed">
                  <strong>नोंद:</strong> एकूण {bulkScopeOfficials.length} पैकी{' '}
                  <strong>{bulkMissingOrInvalidOfficials.length}</strong> सदस्यांचा ईमेल आयडी नाही किंवा चुकीचा आहे. ते पेंडिंग यादीत सुरक्षित राहतील व उर्वरित{' '}
                  <strong>{bulkEligibleTargets.length}</strong> वैध ईमेलधारकांना लगेच नियुक्तीपत्र पाठवले जाईल. पेंडिंग सदस्यांचे ईमेल तुम्ही नंतर कधीही एडिट करून पाठवू शकता.
                </div>
              )}

              {bulkAlreadySentCount > 0 && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bulkSkipAlreadySent}
                      onChange={(e) => setBulkSkipAlreadySent(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#193568]"
                    />
                    <span>
                      आधीच ईमेल पाठवलेले {bulkAlreadySentCount} पदाधिकारी वगळा (डुप्लिकेट टाळा)
                    </span>
                  </label>
                  {!bulkSkipAlreadySent && (
                    <input
                      type="text"
                      value={bulkResendReason}
                      onChange={(e) => setBulkResendReason(e.target.value)}
                      placeholder="पुन्हा पाठवण्याचे कारण नमूद करा..."
                      className="w-full min-h-[38px] px-2.5 py-1.5 bg-white border border-slate-300 rounded text-xs"
                    />
                  )}
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  सर्वांसाठी अभिनंदनपर संदेश:
                </label>
                <textarea
                  rows={4}
                  value={bulkMessage}
                  onChange={(e) => setBulkMessage(e.target.value)}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-lg text-xs leading-relaxed"
                />
              </div>

              <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg text-emerald-950 text-[11px] leading-relaxed">
                <strong>जलद बॅच प्रेषण (Link-Only Mode):</strong> जड PDF अटॅचमेंटऐवजी प्रत्येक पात्र पदाधिकाऱ्याला त्यांच्या नावाची सुरक्षित <strong>१-क्लिक A4 PDF डाऊनलोड लिंक</strong> १०-१० च्या जलद बॅचमध्ये पाठवली जाईल. यामुळे ईमेल अतिशय वेगाने जातात आणि होस्टिंग/डेटाबेसवर अत्यल्प ताण येतो.
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  रद्द करा
                </button>
                <button
                  type="button"
                  disabled={
                    bulkEligibleTargets.length === 0 ||
                    (!bulkSkipAlreadySent &&
                      bulkAlreadySentCount > 0 &&
                      !bulkResendReason.trim())
                  }
                  onClick={() =>
                    runBulkSendQueue(
                      bulkEligibleTargets,
                      bulkMissingOrInvalidOfficials.length
                    )
                  }
                  className="min-h-[40px] px-5 py-2 rounded-lg bg-[#193568] hover:bg-[#11254a] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                >
                  <Send className="w-4 h-4 text-[#efb24b]" />
                  <span>{bulkEligibleTargets.length} वैध ईमेल पाठवा</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
