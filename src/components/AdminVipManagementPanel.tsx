import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Crown,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Leader, MembershipApplication } from '../data/mahasanghData';
import { OfficialMember, MAHARASHTRA_36_DISTRICTS } from '../data/rkMaharashtraData';
import { fetchOfficials } from '../services/rkFirebaseService';
import { getAuthHeaders } from '../api/sqlBridge';
import { toEnglishDigits } from '../utils/formatters';
import { VipPublicProfile, normalizeVipPhone10 } from '../utils/vipAuth';

interface AdminVipManagementPanelProps {
  dynamicLeaders: Leader[];
  applications: MembershipApplication[];
}

interface CandidatePerson {
  sourceType: 'leader' | 'official' | 'member';
  sourceId: string;
  name: string;
  designation: string;
  district: string;
  phone: string;
}

export const AdminVipManagementPanel: React.FC<AdminVipManagementPanelProps> = ({
  dynamicLeaders,
  applications,
}) => {
  const [vipUsers, setVipUsers] = useState<VipPublicProfile[]>([]);
  const [officialsList, setOfficialsList] = useState<OfficialMember[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSavingId, setIsSavingId] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Quick-Pick Directory Search
  const [directorySearch, setDirectorySearch] = useState<string>('');
  const [directoryFilter, setDirectoryFilter] = useState<'all' | 'leader' | 'official' | 'member'>('all');

  // Custom Manual VIP Form
  const [customName, setCustomName] = useState<string>('');
  const [customDesignation, setCustomDesignation] = useState<string>('');
  const [customDistrict, setCustomDistrict] = useState<string>('');
  const [customPhone, setCustomPhone] = useState<string>('');
  const [isAddingCustom, setIsAddingCustom] = useState<boolean>(false);

  // Confirm Reset / Delete inline tracking
  const [confirmAction, setConfirmAction] = useState<{
    id: string;
    type: 'reset' | 'delete';
    name: string;
  } | null>(null);

  const loadData = useCallback(async (forceOfficials = false) => {
    setIsLoading(true);
    try {
      const [vipRes, loadedOfficials] = await Promise.all([
        fetch('/api/admin/vip-users', {
          credentials: 'include',
          cache: 'no-store',
          headers: { ...getAuthHeaders() },
        }),
        fetchOfficials(forceOfficials).catch(() => []),
      ]);
      if (vipRes.ok) {
        const data = await vipRes.json().catch(() => ({}));
        if (Array.isArray(data?.users)) {
          setVipUsers(data.users);
        }
      }
      if (Array.isArray(loadedOfficials)) {
        setOfficialsList(loadedOfficials);
      }
    } catch {
      setFeedback({ type: 'error', text: 'VIP यादी लोड करताना अडचण आली.' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // Build searchable candidate pool from State Leaders, Officials, and Approved Members
  const candidates = useMemo<CandidatePerson[]>(() => {
    const out: CandidatePerson[] = [];
    const seen = new Set<string>();

    const pushCandidate = (c: CandidatePerson) => {
      const cleanName = String(c.name || '').trim();
      if (!cleanName || /^[-–—.\s]+$/.test(cleanName) || cleanName === 'रिक्त') return;
      const key = `${cleanName.toLowerCase()}::${(c.district || '').toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ ...c, name: cleanName });
    };

    for (const l of dynamicLeaders) {
      pushCandidate({
        sourceType: 'leader',
        sourceId: `leader:${l.id || l.name}`,
        name: l.name,
        designation: l.role || 'राज्य पदाधिकारी',
        district: l.region || 'महाराष्ट्र राज्य',
        phone: normalizeVipPhone10(l.phone),
      });
    }

    for (const off of officialsList) {
      const fullName = [off.salutation, off.firstName, off.middleName, off.lastName]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      pushCandidate({
        sourceType: 'official',
        sourceId: `official:${off.id}`,
        name: fullName,
        designation: off.appointedPost || 'पदाधिकारी',
        district: off.district || '',
        phone: normalizeVipPhone10(off.mobile),
      });
    }

    for (const app of applications) {
      if (app.status !== 'approved') continue;
      const fullName = [app.salutation, app.fullName].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
      pushCandidate({
        sourceType: 'member',
        sourceId: `member:${app.id}`,
        name: fullName,
        designation: app.professional || 'नोंदणीकृत सभासद',
        district: app.district || '',
        phone: normalizeVipPhone10(app.phone),
      });
    }

    return out;
  }, [dynamicLeaders, officialsList, applications]);

  const vipSourceLookup = useMemo(() => {
    const bySource = new Set<string>();
    const byNameDist = new Set<string>();
    for (const v of vipUsers) {
      if (v.sourceId) bySource.add(v.sourceId);
      byNameDist.add(`${v.name.toLowerCase()}::${(v.district || '').toLowerCase()}`);
    }
    return { bySource, byNameDist };
  }, [vipUsers]);

  const filteredCandidates = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    const qDigits = toEnglishDigits(q).replace(/\D/g, '');
    return candidates
      .filter((c) => {
        if (directoryFilter !== 'all' && c.sourceType !== directoryFilter) return false;
        if (!q) return true;
        const text = `${c.name} ${c.designation} ${c.district} ${c.phone}`.toLowerCase();
        if (text.includes(q)) return true;
        if (qDigits.length >= 3 && c.phone.includes(qDigits)) return true;
        return false;
      })
      .slice(0, 40);
  }, [candidates, directorySearch, directoryFilter]);

  const handleMarkCandidateAsVip = async (candidate: CandidatePerson) => {
    setFeedback(null);
    setIsSavingId(candidate.sourceId);
    try {
      const res = await fetch('/api/admin/vip-users', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          name: candidate.name,
          designation: candidate.designation,
          district: candidate.district,
          phone: candidate.phone,
          sourceType: candidate.sourceType,
          sourceId: candidate.sourceId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success') {
        setFeedback({ type: 'error', text: data?.message || 'VIP जोडताना अडचण आली.' });
        return;
      }
      if (Array.isArray(data.users)) {
        setVipUsers(data.users);
      }
      setFeedback({
        type: 'success',
        text: `'${candidate.name}' यांना VIP लॉगिन यादीत समाविष्ट केले आहे.`,
      });
    } catch {
      setFeedback({ type: 'error', text: 'सर्व्हरशी संपर्क होऊ शकला नाही.' });
    } finally {
      setIsSavingId('');
    }
  };

  const handleAddCustomVip = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!customName.trim()) {
      setFeedback({ type: 'error', text: 'कृपया VIP व्यक्तीचे पूर्ण नाव प्रविष्ट करा.' });
      return;
    }

    setIsAddingCustom(true);
    try {
      const res = await fetch('/api/admin/vip-users', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          name: customName.trim(),
          designation: customDesignation.trim(),
          district: customDistrict.trim(),
          phone: customPhone.trim(),
          sourceType: 'custom',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success') {
        setFeedback({ type: 'error', text: data?.message || 'VIP जोडताना अडचण आली.' });
        return;
      }
      if (Array.isArray(data.users)) {
        setVipUsers(data.users);
      }
      setCustomName('');
      setCustomDesignation('');
      setCustomDistrict('');
      setCustomPhone('');
      setFeedback({ type: 'success', text: 'नवीन VIP व्यक्ती यशस्वीरित्या जोडली गेली.' });
    } catch {
      setFeedback({ type: 'error', text: 'सर्व्हरशी संपर्क होऊ शकला नाही.' });
    } finally {
      setIsAddingCustom(false);
    }
  };

  const handleToggleActive = async (vip: VipPublicProfile) => {
    setFeedback(null);
    setIsSavingId(vip.id);
    try {
      const res = await fetch(`/api/admin/vip-users/${encodeURIComponent(vip.id)}`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({ isActive: !vip.isActive }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.users)) {
        setVipUsers(data.users);
        setFeedback({
          type: 'success',
          text: `'${vip.name}' यांची VIP लॉगिन स्थिती अद्ययावत केली.`,
        });
      }
    } catch {
      setFeedback({ type: 'error', text: 'स्थिती बदलताना अडचण आली.' });
    } finally {
      setIsSavingId('');
    }
  };

  const handleConfirmResetOrDelete = async () => {
    if (!confirmAction) return;
    setFeedback(null);
    setIsSavingId(confirmAction.id);
    try {
      if (confirmAction.type === 'reset') {
        const res = await fetch(
          `/api/admin/vip-users/${encodeURIComponent(confirmAction.id)}/reset-password`,
          {
            method: 'POST',
            credentials: 'include',
            headers: { ...getAuthHeaders() },
          }
        );
        const data = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(data?.users)) {
          setVipUsers(data.users);
          setFeedback({
            type: 'success',
            text: `'${confirmAction.name}' यांचा पासवर्ड रिसेट केला आहे. आता ते VIP लॉगिन मधून नवीन पासवर्ड सेट करू शकतात.`,
          });
        } else {
          setFeedback({ type: 'error', text: data?.message || 'पासवर्ड रिसेट करता आला नाही.' });
        }
      } else {
        const res = await fetch(
          `/api/admin/vip-users/${encodeURIComponent(confirmAction.id)}`,
          {
            method: 'DELETE',
            credentials: 'include',
            headers: { ...getAuthHeaders() },
          }
        );
        const data = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(data?.users)) {
          setVipUsers(data.users);
          setFeedback({
            type: 'success',
            text: `'${confirmAction.name}' यांना VIP यादीतून काढले आहे.`,
          });
        } else {
          setFeedback({ type: 'error', text: data?.message || 'नोंद काढता आली नाही.' });
        }
      }
    } catch {
      setFeedback({ type: 'error', text: 'सर्व्हरशी संपर्क होऊ शकला नाही.' });
    } finally {
      setConfirmAction(null);
      setIsSavingId('');
    }
  };

  const stats = useMemo(() => {
    const total = vipUsers.length;
    const active = vipUsers.filter((v) => v.isActive).length;
    const withPassword = vipUsers.filter((v) => v.hasPassword).length;
    return { total, active, withPassword, pendingSetup: total - withPassword };
  }, [vipUsers]);

  return (
    <div className="space-y-6">
      {/* Header & Summary Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="bg-[#0b1e36] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#efb24b]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#193568] border border-[#efb24b]/50 text-[#efb24b] flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-bold text-white">
                VIP Login Users व्यवस्थापन (3-Tap Logo Login)
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                मुख्य लोगोवर ३ वेळा क्लिक करून उघडणाऱ्या VIP Login पानावर फक्त इथे मार्क केलेल्यांचीच नावे दिसतील.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => loadData(true)}
            disabled={isLoading}
            className="min-h-[38px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>रिफ्रेश करा</span>
          </button>
        </div>

        {/* Tabular Stats Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 bg-slate-50 border-b border-slate-200">
          <div className="px-4 py-3">
            <div className="text-xs text-slate-500 font-semibold">एकूण VIP</div>
            <div className="text-xl font-bold text-[#0b1e36] tabular-nums mt-0.5">
              {toEnglishDigits(stats.total)}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-xs text-slate-500 font-semibold">लॉगिनमध्ये सक्रिय</div>
            <div className="text-xl font-bold text-emerald-700 tabular-nums mt-0.5">
              {toEnglishDigits(stats.active)}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-xs text-slate-500 font-semibold">पासवर्ड तयार</div>
            <div className="text-xl font-bold text-[#193568] tabular-nums mt-0.5">
              {toEnglishDigits(stats.withPassword)}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-xs text-slate-500 font-semibold">पासवर्ड प्रलंबित / रिसेट</div>
            <div className="text-xl font-bold text-amber-700 tabular-nums mt-0.5">
              {toEnglishDigits(stats.pendingSetup)}
            </div>
          </div>
        </div>

        {feedback && (
          <div
            className={`mx-4 mt-4 p-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-start gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Confirm Modal / Inline Prompt for Password Reset or Delete */}
        {confirmAction && (
          <div className="mx-4 mt-4 p-4 rounded-xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs sm:text-sm text-[#0b1e36] font-semibold">
              {confirmAction.type === 'reset'
                ? `'${confirmAction.name}' यांचा पासवर्ड रिसेट करायचा का? त्यानंतर ते स्वतः नवीन पासवर्ड सेट करू शकतील.`
                : `'${confirmAction.name}' यांना VIP लॉगिन यादीतून कायमचे काढायचे का?`}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                रद्द करा
              </button>
              <button
                type="button"
                onClick={handleConfirmResetOrDelete}
                disabled={isSavingId === confirmAction.id}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer disabled:opacity-50 ${
                  confirmAction.type === 'reset'
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {confirmAction.type === 'reset' ? 'होय, पासवर्ड रिसेट करा' : 'होय, काढा'}
              </button>
            </div>
          </div>
        )}

        {/* Marked VIP Users List */}
        <div className="p-4 sm:p-5">
          <h3 className="text-sm font-bold text-[#0b1e36] mb-3">
            सध्याचे VIP वापरकर्ते ({toEnglishDigits(vipUsers.length)})
          </h3>

          {isLoading ? (
            <div className="py-8 text-center text-xs text-slate-500">VIP यादी लोड होत आहे...</div>
          ) : vipUsers.length === 0 ? (
            <div className="py-8 px-4 text-center rounded-xl border border-dashed border-slate-300 bg-slate-50">
              <p className="text-sm font-bold text-slate-700">अद्याप कोणालाही VIP मार्क केलेले नाही.</p>
              <p className="text-xs text-slate-500 mt-1">
                खालील यादीतून पदाधिकारी/सदस्य निवडा किंवा नवीन नाव जोडा.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
              {vipUsers.map((vip) => (
                <div
                  key={vip.id}
                  className="p-3.5 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm sm:text-[15px] text-[#0b1e36] break-words">
                        {vip.name}
                      </span>
                      <span className="text-xs text-slate-500">
                        · {vip.isActive ? 'लॉगिनमध्ये सक्रिय' : 'लॉगिनमधून बंद'}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          vip.hasPassword ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        · {vip.hasPassword ? 'पासवर्ड सेट आहे' : 'पासवर्ड सेट बाकी'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      {[vip.designation, vip.district, vip.phone ? toEnglishDigits(vip.phone) : '']
                        .filter(Boolean)
                        .join(' · ') || 'पदाधिकारी / VIP'}
                    </p>
                  </div>

                  {/* Per-Row Controls (Includes Reset Password next to each name!) */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(vip)}
                      disabled={isSavingId === vip.id}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                        vip.isActive
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                          : 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {vip.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{vip.isActive ? 'सक्रिय' : 'बंद'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({ id: vip.id, type: 'reset', name: vip.name })
                      }
                      disabled={isSavingId === vip.id || !vip.hasPassword}
                      title={
                        vip.hasPassword
                          ? 'या VIP वापरकर्त्याचा पासवर्ड रिसेट करा'
                          : 'पासवर्ड आधीच रिसेट / अद्याप तयार केलेला नाही'
                      }
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Password</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({ id: vip.id, type: 'delete', name: vip.name })
                      }
                      disabled={isSavingId === vip.id}
                      title="VIP यादीतून काढा"
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>काढा</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quick-Pick Directory to Mark Leaders / Officials / Members as VIP */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0b1e36] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#df6b16]" />
              <span>पदाधिकारी व सदस्यांमधून VIP मार्क करा</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              राज्य कार्यकारिणी, जिल्हा पदाधिकारी किंवा मंजूर सभासदांचे नाव शोधून एका क्लिकवर VIP मार्क करा.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-semibold self-start sm:self-auto">
            {(
              [
                { k: 'all', label: 'सर्व' },
                { k: 'leader', label: 'राज्य नेते' },
                { k: 'official', label: 'पदाधिकारी' },
                { k: 'member', label: 'सभासद' },
              ] as const
            ).map((f) => (
              <button
                key={f.k}
                type="button"
                onClick={() => setDirectoryFilter(f.k)}
                className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                  directoryFilter === f.k
                    ? 'bg-white text-[#0b1e36] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={directorySearch}
            onChange={(e) => setDirectorySearch(e.target.value)}
            placeholder="नाव, पद, जिल्हा किंवा मोबाईल नंबरने शोधा..."
            className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
          />
        </div>

        <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-200 border border-slate-200 rounded-xl">
          {filteredCandidates.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">
              शोधलेल्या नावाप्रमाणे नोंद आढळली नाही.
            </div>
          ) : (
            filteredCandidates.map((c) => {
              const alreadyMarked =
                vipSourceLookup.bySource.has(c.sourceId) ||
                vipSourceLookup.byNameDist.has(
                  `${c.name.toLowerCase()}::${(c.district || '').toLowerCase()}`
                );
              return (
                <div
                  key={c.sourceId}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#0b1e36] truncate">{c.name}</div>
                    <div className="text-xs text-slate-500 truncate">
                      {[c.designation, c.district, c.phone].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  {alreadyMarked ? (
                    <span className="shrink-0 text-xs font-bold text-emerald-700 inline-flex items-center gap-1 px-2.5 py-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      VIP मार्क आहे
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleMarkCandidateAsVip(c)}
                      disabled={isSavingId === c.sourceId}
                      className="shrink-0 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0b1e36] hover:bg-[#193568] text-[#efb24b] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>VIP मार्क करा</span>
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add Custom VIP Manually */}
      <form
        onSubmit={handleAddCustomVip}
        className="bg-white rounded-2xl border border-slate-200 shadow-xs p-4 sm:p-5 space-y-4"
      >
        <div>
          <h3 className="text-base font-bold text-[#0b1e36] flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#193568]" />
            <span>नवीन VIP नाव स्वतः जोडा (Custom Entry)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            वरील यादीत नसलेल्या विशेष निमंत्रित किंवा वरिष्ठ मान्यवरांचे नाव थेट इथून जोडा.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">पूर्ण नाव *</label>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="उदा. श्री. ..."
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">पदनाम</label>
            <input
              type="text"
              value={customDesignation}
              onChange={(e) => setCustomDesignation(e.target.value)}
              placeholder="उदा. राज्य कार्याध्यक्ष"
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">जिल्हा / कार्यक्षेत्र</label>
            <select
              value={customDistrict}
              onChange={(e) => setCustomDistrict(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#193568]"
            >
              <option value="">महाराष्ट्र राज्य / ऐच्छिक</option>
              {MAHARASHTRA_36_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">मोबाईल क्रमांक</label>
            <input
              type="tel"
              value={customPhone}
              onChange={(e) => setCustomPhone(e.target.value)}
              placeholder="10 अंकी मोबाईल (ऐच्छिक)"
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isAddingCustom}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0b1e36] hover:bg-[#193568] text-[#efb24b] text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Crown className="w-4 h-4" />
            <span>{isAddingCustom ? 'जतन होत आहे...' : 'VIP यादीत जोडा'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
