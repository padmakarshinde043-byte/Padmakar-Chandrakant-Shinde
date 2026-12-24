import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  UserCheck,
} from 'lucide-react';
import {
  MAHARASHTRA_36_DISTRICTS,
  OfficialMember,
  AppointedPostItem,
  DEFAULT_APPOINTED_POSTS,
} from '../data/rkMaharashtraData';
import {
  MembershipApplication,
  ORG_DETAILS,
} from '../data/mahasanghData';
import {
  fetchOfficials,
  fetchAppointedPosts,
} from '../services/rkFirebaseService';
import {
  isSqlBackendActive,
} from '../api/sqlBridge';
import {
  fetchApprovedMembersCached,
} from '../firebase';
import {
  VipPublicProfile,
  buildVipDisplayOptionLabel,
  validateVipPasswordStrength,
} from '../utils/vipAuth';
import { MahasanghContactSystem } from './MahasanghContactSystem';

interface VipLoginTabProps {
  onExitVip: () => void;
}

function getOfficialsFromStorageSync(): OfficialMember[] {
  try {
    const raw = localStorage.getItem('rk_maharashtra_officials_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return [];
}

function getPostsFromStorageSync(): AppointedPostItem[] {
  try {
    const raw = localStorage.getItem('rk_maharashtra_appointed_posts_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return DEFAULT_APPOINTED_POSTS;
}

function matchesDistrictName(memberDistrict: unknown, targetDistrict: string): boolean {
  const left = String(memberDistrict || '').trim();
  const right = String(targetDistrict || '').trim();
  if (!left || !right) return false;
  if (left === right) return true;
  if (
    (left === 'अहमदनगर' || left === 'अहिल्यानगर') &&
    (right === 'अहमदनगर' || right === 'अहिल्यानगर')
  ) {
    return true;
  }
  return false;
}

const VIP_TOKEN_STORAGE_KEY = 'mahasangh_vip_session_token_v1';

export const VipLoginTab: React.FC<VipLoginTabProps> = ({ onExitVip }) => {
  const [vipUsers, setVipUsers] = useState<VipPublicProfile[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState<boolean>(true);
  const [selectedVipId, setSelectedVipId] = useState<string>('');
  const [authMode, setAuthMode] = useState<'login' | 'change_password'>('login');

  // Form fields
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string>('');
  const [authSuccess, setAuthSuccess] = useState<string>('');

  // Authenticated VIP Session State
  const [vipSessionToken, setVipSessionToken] = useState<string>(() => {
    try {
      return sessionStorage.getItem(VIP_TOKEN_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [loggedInVip, setLoggedInVip] = useState<VipPublicProfile | null>(null);
  const [isCheckingSession, setIsCheckingSession] = useState<boolean>(true);

  // Logged-in Dashboard Change Password Modal
  const [showDashChangeModal, setShowDashChangeModal] = useState<boolean>(false);
  const [dashOldPass, setDashOldPass] = useState<string>('');
  const [dashNewPass1, setDashNewPass1] = useState<string>('');
  const [dashNewPass2, setDashNewPass2] = useState<string>('');
  const [dashPassError, setDashPassError] = useState<string>('');
  const [dashPassSuccess, setDashPassSuccess] = useState<string>('');
  const [isChangingDashPass, setIsChangingDashPass] = useState<boolean>(false);

  // Mahasangh Contact System State (Identical to State President Contact System)
  const [currentDistrict, setCurrentDistrict] = useState<string>('नाशिक');
  const [officials, setOfficials] = useState<OfficialMember[]>(() => getOfficialsFromStorageSync());
  const [postsList, setPostsList] = useState<AppointedPostItem[]>(() => getPostsFromStorageSync());
  const [districtApprovedMembers, setDistrictApprovedMembers] = useState<MembershipApplication[]>([]);
  const [loadedMembersDistrict, setLoadedMembersDistrict] = useState<string>('');
  const [isLoadingDistrictMembers, setIsLoadingDistrictMembers] = useState<boolean>(false);
  const [districtMembersError, setDistrictMembersError] = useState<string>('');

  const persistVipToken = useCallback((token?: string) => {
    const clean = String(token || '').trim();
    setVipSessionToken(clean);
    try {
      if (clean) {
        sessionStorage.setItem(VIP_TOKEN_STORAGE_KEY, clean);
      } else {
        sessionStorage.removeItem(VIP_TOKEN_STORAGE_KEY);
      }
    } catch {}
  }, []);

  const loadVipUsers = useCallback(async () => {
    setIsLoadingUsers(true);
    try {
      const res = await fetch('/api/vip-auth/users', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.users)) {
        setVipUsers(data.users);
        setSelectedVipId((prev) => {
          if (prev && data.users.some((u: VipPublicProfile) => u.id === prev)) {
            return prev;
          }
          return '';
        });
      }
    } catch {
      // ignore fetch error
    } finally {
      setIsLoadingUsers(false);
    }
  }, []);

  // Restore existing VIP session if valid
  useEffect(() => {
    let active = true;
    const restoreSession = async () => {
      setIsCheckingSession(true);
      try {
        const headers: Record<string, string> = {};
        if (vipSessionToken) {
          headers.Authorization = `Bearer ${vipSessionToken}`;
        }
        const res = await fetch('/api/vip-auth/me', {
          credentials: 'include',
          cache: 'no-store',
          headers,
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (active && data?.authenticated && data?.vip) {
            setLoggedInVip(data.vip);
            if (
              data.vip.district &&
              MAHARASHTRA_36_DISTRICTS.includes(data.vip.district)
            ) {
              setCurrentDistrict(data.vip.district);
            }
          } else if (active && vipSessionToken) {
            persistVipToken('');
          }
        } else if (active && vipSessionToken) {
          persistVipToken('');
        }
      } catch {
        // ignore
      } finally {
        if (active) setIsCheckingSession(false);
      }
    };

    loadVipUsers();
    restoreSession();
    return () => {
      active = false;
    };
  }, [loadVipUsers, persistVipToken, vipSessionToken]);

  const selectedVip = useMemo(
    () => vipUsers.find((u) => u.id === selectedVipId) || null,
    [vipUsers, selectedVipId]
  );

  const isFirstTimeSetup = Boolean(selectedVip && !selectedVip.hasPassword);

  const handleSelectVipChange = (nextId: string) => {
    setSelectedVipId(nextId);
    setPassword('');
    setConfirmPassword('');
    setCurrentPassword('');
    setAuthError('');
    setAuthSuccess('');
    setAuthMode('login');
  };

  // Load Contact System metadata (officials & posts) after login
  useEffect(() => {
    if (!loggedInVip) return;
    let active = true;
    Promise.all([fetchOfficials(false), fetchAppointedPosts(false)])
      .then(([loadedOfficials, loadedPosts]) => {
        if (!active) return;
        if (Array.isArray(loadedOfficials)) setOfficials(loadedOfficials);
        if (Array.isArray(loadedPosts) && loadedPosts.length > 0) setPostsList(loadedPosts);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [loggedInVip]);

  const loadDistrictApprovedMembers = useCallback(
    async (targetDistrict: string, forceRefresh = false) => {
      if (!targetDistrict || !loggedInVip) return;
      if (!forceRefresh && loadedMembersDistrict === targetDistrict && districtApprovedMembers.length > 0) {
        return;
      }
      setIsLoadingDistrictMembers(true);
      setDistrictMembersError('');
      try {
        let items: MembershipApplication[] = [];
        let loadedFromServer = false;

        if (await isSqlBackendActive()) {
          try {
            const url = `/api/db/applications/district-members?district=${encodeURIComponent(
              targetDistrict
            )}${forceRefresh ? '&refresh=1' : ''}&_t=${Date.now()}`;
            const headers: Record<string, string> = {};
            if (vipSessionToken) {
              headers.Authorization = `Bearer ${vipSessionToken}`;
            }
            const res = await fetch(url, {
              credentials: 'include',
              cache: 'no-store',
              headers,
            });
            if (res.ok) {
              const data = await res.json().catch(() => ({}));
              if (data?.status === 'success' && data?.mysqlActive && Array.isArray(data.items)) {
                items = data.items;
                loadedFromServer = true;
              }
            }
          } catch {
            // fallback below
          }
        }

        if (!loadedFromServer) {
          const allApproved = await fetchApprovedMembersCached(forceRefresh);
          items = (allApproved || []).filter((m) => matchesDistrictName(m.district, targetDistrict));
        }

        const sorted = [...items].sort((a, b) =>
          String(a.fullName || '').localeCompare(String(b.fullName || ''), 'mr')
        );
        setDistrictApprovedMembers(sorted);
        setLoadedMembersDistrict(targetDistrict);
      } catch (err: any) {
        setDistrictMembersError(err?.message || 'जिल्ह्याची सदस्य यादी लोड करताना अडचण आली.');
      } finally {
        setIsLoadingDistrictMembers(false);
      }
    },
    [loggedInVip, loadedMembersDistrict, districtApprovedMembers.length, vipSessionToken]
  );

  useEffect(() => {
    if (loggedInVip && currentDistrict) {
      loadDistrictApprovedMembers(currentDistrict);
    }
  }, [loggedInVip, currentDistrict, loadDistrictApprovedMembers]);

  const handleFirstTimeSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (!selectedVip) {
      setAuthError('Please select your VIP name from the dropdown.');
      return;
    }
    const check = validateVipPasswordStrength(password);
    if (!check.ok) {
      setAuthError(check.message || 'Invalid password.');
      return;
    }
    if (password.trim() !== confirmPassword.trim()) {
      setAuthError('New password and confirm password do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/vip-auth/setup-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vipId: selectedVip.id,
          newPassword: password.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success') {
        setAuthError(data?.message || 'Unable to set initial password.');
        await loadVipUsers();
        return;
      }

      persistVipToken(data.token);
      setLoggedInVip(data.vip);
      if (data.vip?.district && MAHARASHTRA_36_DISTRICTS.includes(data.vip.district)) {
        setCurrentDistrict(data.vip.district);
      }
      setPassword('');
      setConfirmPassword('');
    } catch {
      setAuthError('Network error while setting up your password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (!selectedVip) {
      setAuthError('Please select your VIP name from the dropdown.');
      return;
    }
    if (!password.trim()) {
      setAuthError('Please enter your password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/vip-auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vipId: selectedVip.id,
          password: password.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.status === 'require_initial_password') {
        await loadVipUsers();
        setAuthError('Password was reset. Please create a new password below.');
        return;
      }
      if (!res.ok || data?.status !== 'success') {
        setAuthError(data?.message || 'Incorrect password.');
        return;
      }

      persistVipToken(data.token);
      setLoggedInVip(data.vip);
      if (data.vip?.district && MAHARASHTRA_36_DISTRICTS.includes(data.vip.district)) {
        setCurrentDistrict(data.vip.district);
      }
      setPassword('');
    } catch {
      setAuthError('Network error during sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePreLoginChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccess('');
    if (!selectedVip) {
      setAuthError('Please select your VIP name first.');
      return;
    }
    if (!currentPassword.trim()) {
      setAuthError('Please enter your current password.');
      return;
    }
    const check = validateVipPasswordStrength(password);
    if (!check.ok) {
      setAuthError(check.message || 'Invalid new password.');
      return;
    }
    if (password.trim() !== confirmPassword.trim()) {
      setAuthError('New password and confirm password do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/vip-auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vipId: selectedVip.id,
          currentPassword: currentPassword.trim(),
          newPassword: password.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success') {
        setAuthError(data?.message || 'Unable to update password.');
        return;
      }

      persistVipToken(data.token);
      setLoggedInVip(data.vip);
      if (data.vip?.district && MAHARASHTRA_36_DISTRICTS.includes(data.vip.district)) {
        setCurrentDistrict(data.vip.district);
      }
      setCurrentPassword('');
      setPassword('');
      setConfirmPassword('');
    } catch {
      setAuthError('Network error while updating password.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDashboardChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setDashPassError('');
    setDashPassSuccess('');
    if (!loggedInVip) return;
    if (!dashOldPass.trim()) {
      setDashPassError('Please enter your current password.');
      return;
    }
    const check = validateVipPasswordStrength(dashNewPass1);
    if (!check.ok) {
      setDashPassError(check.message || 'Invalid new password.');
      return;
    }
    if (dashNewPass1.trim() !== dashNewPass2.trim()) {
      setDashPassError('New passwords do not match.');
      return;
    }

    setIsChangingDashPass(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (vipSessionToken) headers.Authorization = `Bearer ${vipSessionToken}`;
      const res = await fetch('/api/vip-auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          vipId: loggedInVip.id,
          currentPassword: dashOldPass.trim(),
          newPassword: dashNewPass1.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.status !== 'success') {
        setDashPassError(data?.message || 'Unable to update password.');
        return;
      }
      persistVipToken(data.token);
      setLoggedInVip(data.vip);
      setDashOldPass('');
      setDashNewPass1('');
      setDashNewPass2('');
      setDashPassSuccess('Your password has been updated successfully.');
      window.setTimeout(() => {
        setShowDashChangeModal(false);
        setDashPassSuccess('');
      }, 1500);
    } catch {
      setDashPassError('Network error while updating password.');
    } finally {
      setIsChangingDashPass(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/vip-auth/logout', { method: 'POST', credentials: 'include' });
    } catch {}
    persistVipToken('');
    setLoggedInVip(null);
    setDistrictApprovedMembers([]);
    setLoadedMembersDistrict('');
    setPassword('');
    setConfirmPassword('');
    setCurrentPassword('');
    setAuthError('');
    setAuthSuccess('');
    loadVipUsers();
  };

  if (isCheckingSession) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] flex flex-col items-center justify-center p-6 text-[#0b1e36]">
        <div className="w-10 h-10 rounded-full border-[3px] border-[#efb24b]/30 border-t-[#193568] animate-spin mb-3" />
        <p className="text-sm font-semibold text-slate-600">Loading VIP Executive Portal...</p>
      </div>
    );
  }

  // =========================================================================
  // AUTHENTICATED VIEW: VIP Executive Dashboard (President Contact System)
  // =========================================================================
  if (loggedInVip) {
    return (
      <div className="vip-portal min-h-screen bg-[#f4f6fa] text-slate-900 flex flex-col">
        {/* Executive Top Bar */}
        <header className="sticky top-0 z-40 bg-[#0b1e36] text-white border-b-2 border-[#efb24b] shadow-sm">
          <div className="max-w-[1280px] mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/logo-opt.webp"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/logo.png';
                }}
                alt="Mahasangh Emblem"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white object-contain ring-2 ring-[#efb24b] shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Crown className="w-4 h-4 text-[#efb24b] shrink-0" />
                  <h1 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                    VIP Executive Portal
                  </h1>
                </div>
                <p className="text-xs text-slate-300 truncate">
                  {loggedInVip.name}
                  {loggedInVip.designation ? ` · ${loggedInVip.designation}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDashOldPass('');
                  setDashNewPass1('');
                  setDashNewPass2('');
                  setDashPassError('');
                  setDashPassSuccess('');
                  setShowDashChangeModal(true);
                }}
                className="min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <KeyRound className="w-4 h-4 text-[#efb24b] shrink-0" />
                <span>Change Password</span>
              </button>

              <button
                type="button"
                onClick={onExitVip}
                className="min-h-[40px] px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs sm:text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Main Portal</span>
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#efb24b] hover:bg-[#e5a336] text-[#0b1e36] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Primary Feature: Identical State President Contact System */}
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6">
          <MahasanghContactSystem
            selectedDistrict={currentDistrict}
            onDistrictChange={(nextDistrict) => setCurrentDistrict(nextDistrict)}
            officials={officials}
            postsList={postsList}
            approvedMembers={districtApprovedMembers}
            isLoadingMembers={isLoadingDistrictMembers}
            membersError={districtMembersError}
            onRefreshDistrict={() => loadDistrictApprovedMembers(currentDistrict, true)}
          />
        </main>

        {/* Change Password Modal */}
        {showDashChangeModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Change VIP Password"
            className="fixed inset-0 z-50 bg-[#0b1e36]/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
              <div className="bg-[#0b1e36] text-white px-5 py-4 flex items-center justify-between border-b-2 border-[#efb24b]">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#efb24b]" />
                  <h2 className="text-base font-bold">Change Your Password</h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDashChangeModal(false)}
                  className="text-slate-300 hover:text-white text-sm font-semibold px-2 py-1 cursor-pointer"
                >
                  Close
                </button>
              </div>

              <form onSubmit={handleDashboardChangePassword} className="p-5 space-y-4">
                {dashPassError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{dashPassError}</span>
                  </div>
                )}
                {dashPassSuccess && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{dashPassSuccess}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Current Password
                  </label>
                  <input
                    type="password"
                    value={dashOldPass}
                    onChange={(e) => setDashOldPass(e.target.value)}
                    placeholder="Enter current password"
                    autoComplete="current-password"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    New Password
                  </label>
                  <input
                    type="password"
                    value={dashNewPass1}
                    onChange={(e) => setDashNewPass1(e.target.value)}
                    placeholder="Minimum 4 characters"
                    autoComplete="new-password"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    value={dashNewPass2}
                    onChange={(e) => setDashNewPass2(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowDashChangeModal(false)}
                    className="min-h-[42px] px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isChangingDashPass}
                    className="min-h-[42px] px-5 py-2 rounded-lg bg-[#0b1e36] hover:bg-[#193568] text-[#efb24b] text-sm font-bold cursor-pointer disabled:opacity-50"
                  >
                    {isChangingDashPass ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // PRE-LOGIN VIEW: Executive English VIP Login Page
  // =========================================================================
  return (
    <div className="vip-portal min-h-screen bg-[#f4f6fa] text-slate-900 flex flex-col">
      {/* Clean Top Bar */}
      <div className="bg-[#0b1e36] text-white border-b-2 border-[#efb24b]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/logo-opt.webp"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = '/logo.png';
              }}
              alt="Mahasangh Official Logo"
              className="w-10 h-10 rounded-full bg-white object-contain ring-2 ring-[#efb24b] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#efb24b] truncate">
                Maharashtra Rajya Kendrapramukh Va Adhikari Mahasangh
              </p>
              <p className="text-xs text-slate-300 truncate">
                Reg. No. {ORG_DETAILS.registrationNo}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitVip}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>Back to Home</span>
          </button>
        </div>
      </div>

      {/* Centered Executive Login Surface */}
      <div className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
          {/* Royal Header Strip */}
          <div className="bg-[#0b1e36] px-6 py-6 sm:px-8 sm:py-7 text-white border-b-4 border-[#efb24b]">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-[#193568] border border-[#efb24b]/60 flex items-center justify-center shrink-0">
                <Crown className="w-6 h-6 text-[#efb24b]" />
              </div>
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  VIP Login
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                  Executive Contact Directory & Direct Communication Portal
                </p>
              </div>
            </div>
          </div>

          {/* Login / First-Time Password Setup Form */}
          <div className="p-6 sm:p-8 space-y-5">
            {authError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-semibold flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            {authSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-semibold flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authSuccess}</span>
              </div>
            )}

            {/* Step 1: Select VIP Name Dropdown */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="vip-user-select"
                  className="text-sm font-bold text-[#0b1e36]"
                >
                  Select Your Name
                </label>
                <button
                  type="button"
                  onClick={loadVipUsers}
                  disabled={isLoadingUsers}
                  className="text-xs font-semibold text-[#193568] hover:text-[#0b1e36] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingUsers ? 'animate-spin' : ''}`} />
                  <span>Refresh List</span>
                </button>
              </div>

              <select
                id="vip-user-select"
                value={selectedVipId}
                onChange={(e) => handleSelectVipChange(e.target.value)}
                disabled={isLoadingUsers}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-[#0b1e36] focus:outline-none focus:ring-2 focus:ring-[#193568]"
              >
                <option value="">
                  {isLoadingUsers
                    ? 'Loading authorized VIP names...'
                    : vipUsers.length === 0
                      ? 'No VIP names marked yet'
                      : '-- Choose your name from the VIP list --'}
                </option>
                {vipUsers.map((vip) => (
                  <option key={vip.id} value={vip.id}>
                    {buildVipDisplayOptionLabel(vip)}
                  </option>
                ))}
              </select>

              {!isLoadingUsers && vipUsers.length === 0 && (
                <p className="mt-2.5 text-xs text-slate-600 leading-relaxed">
                  No VIP members are currently active. Super Admin can mark authorized leaders or officials under{' '}
                  <strong className="text-[#0b1e36]">Super Admin → VIP Login Users</strong>.
                </p>
              )}
            </div>

            {/* Dynamic Form Based on Selected VIP User */}
            {selectedVip && isFirstTimeSetup && (
              <form onSubmit={handleFirstTimeSetup} className="space-y-4 pt-2 border-t border-slate-200">
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs sm:text-sm leading-relaxed">
                  <div className="font-bold flex items-center gap-1.5 text-[#0b1e36]">
                    <UserCheck className="w-4 h-4 text-[#df6b16] shrink-0" />
                    <span>First-Time Password Setup</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-700">
                    Welcome, <strong>{selectedVip.name}</strong>. Please create a personal password below to activate your VIP account.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="vip-create-password"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    Create Password
                  </label>
                  <div className="relative">
                    <input
                      id="vip-create-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter new password (min 4 characters)"
                      autoComplete="new-password"
                      className="w-full min-h-[46px] pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="vip-confirm-password"
                    className="block text-xs font-bold text-slate-700 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="vip-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    autoComplete="new-password"
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0b1e36] hover:bg-[#193568] text-[#efb24b] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 transition-colors"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>{isSubmitting ? 'Creating Password...' : 'Create Password & Sign In'}</span>
                </button>
              </form>
            )}

            {selectedVip && !isFirstTimeSetup && (
              <div className="space-y-4 pt-2 border-t border-slate-200">
                {/* Segmented Control: Sign In vs Change Password */}
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError('');
                      setAuthSuccess('');
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      authMode === 'login'
                        ? 'bg-white text-[#0b1e36] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('change_password');
                      setAuthError('');
                      setAuthSuccess('');
                      setPassword('');
                      setConfirmPassword('');
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                      authMode === 'change_password'
                        ? 'bg-white text-[#0b1e36] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Change Password
                  </button>
                </div>

                {authMode === 'login' ? (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <label
                        htmlFor="vip-login-password"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Password for {selectedVip.name}
                      </label>
                      <div className="relative">
                        <input
                          id="vip-login-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your VIP password"
                          autoComplete="current-password"
                          className="w-full min-h-[46px] pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((p) => !p)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#0b1e36] hover:bg-[#193568] text-[#efb24b] font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>{isSubmitting ? 'Signing In...' : 'Sign In'}</span>
                    </button>

                    <p className="text-xs text-slate-500 text-center leading-relaxed">
                      Forgot your password? Contact Super Admin to reset your VIP password.
                    </p>
                  </form>
                ) : (
                  <form onSubmit={handlePreLoginChangePassword} className="space-y-3.5">
                    <div>
                      <label
                        htmlFor="vip-current-password"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Current Password
                      </label>
                      <input
                        id="vip-current-password"
                        type={showPassword ? 'text' : 'password'}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter existing password"
                        autoComplete="current-password"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="vip-new-password"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        New Password
                      </label>
                      <div className="relative">
                        <input
                          id="vip-new-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create new password (min 4 characters)"
                          autoComplete="new-password"
                          className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((p) => !p)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="vip-confirm-new-password"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Confirm New Password
                      </label>
                      <input
                        id="vip-confirm-new-password"
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        autoComplete="new-password"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#193568]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#193568] hover:bg-[#0b1e36] text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      <KeyRound className="w-4 h-4 text-[#efb24b] shrink-0" />
                      <span>{isSubmitting ? 'Updating...' : 'Update Password & Sign In'}</span>
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
