import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { PageNavigationBar } from './components/PageNavigationBar';
import { HomeTab } from './components/HomeTab';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PushNotificationPrompt } from './components/PushNotificationPrompt';
import { WebsiteFeedbackModal } from './components/WebsiteFeedbackModal';
import { MemberLoginModal } from './components/MemberLoginModal';
import { MemberPortalProfile } from './utils/memberAuth';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import {
  clearStoredMemberSession,
  fetchMemberSessionMe,
  getStoredMemberSession,
  logoutMemberSession,
} from './utils/memberAuthClient';
import { useMobilePageSwipe } from './hooks/useMobilePageSwipe';

const loadAboutTab = () => import('./components/AboutTab');
const loadLeadershipTab = () => import('./components/LeadershipTab');
const loadDistrictLeadershipTab = () => import('./components/DistrictLeadershipTab');
const loadAdvisoryBoardTab = () => import('./components/AdvisoryBoardTab');
const loadNewsTab = () => import('./components/NewsTab');
const loadMembershipTab = () => import('./components/MembershipTab');
const loadContactTab = () => import('./components/ContactTab');
const loadAdminTab = () => import('./components/AdminTab');
const loadAppointmentsTab = () => import('./components/AppointmentsTab');
const loadPrivacyPolicyTab = () => import('./components/PrivacyPolicyTab');
const loadCenterUpdatePage = () => import('./components/CenterUpdatePage');
const loadFounderProfileTab = () => import('./components/FounderProfileTab');
const loadPublicAppointmentLetterPage = () => import('./components/PublicAppointmentLetterPage');
const loadKendraPortalTab = () => import('./components/KendraPortalTab');
const loadVipLoginTab = () => import('./components/VipLoginTab');
const loadItWingFormTab = () => import('./components/ItWingFormTab');

const AboutTab = lazy(() => loadAboutTab().then((m) => ({ default: m.AboutTab })));
const LeadershipTab = lazy(() => loadLeadershipTab().then((m) => ({ default: m.LeadershipTab })));
const DistrictLeadershipTab = lazy(() => loadDistrictLeadershipTab().then((m) => ({ default: m.DistrictLeadershipTab })));
const AdvisoryBoardTab = lazy(() => loadAdvisoryBoardTab().then((m) => ({ default: m.AdvisoryBoardTab })));
const NewsTab = lazy(() => loadNewsTab().then((m) => ({ default: m.NewsTab })));
const MembershipTab = lazy(() => loadMembershipTab().then((m) => ({ default: m.MembershipTab })));
const ContactTab = lazy(() => loadContactTab().then((m) => ({ default: m.ContactTab })));
const AdminTab = lazy(() => loadAdminTab().then((m) => ({ default: m.AdminTab })));
const AppointmentsTab = lazy(() => loadAppointmentsTab().then((m) => ({ default: m.AppointmentsTab })));
const PrivacyPolicyTab = lazy(() => loadPrivacyPolicyTab().then((m) => ({ default: m.PrivacyPolicyTab })));
const CenterUpdatePage = lazy(() => loadCenterUpdatePage().then((m) => ({ default: m.CenterUpdatePage })));
const FounderProfileTab = lazy(() => loadFounderProfileTab().then((m) => ({ default: m.FounderProfileTab })));
const PublicAppointmentLetterPage = lazy(() =>
  loadPublicAppointmentLetterPage().then((m) => ({ default: m.PublicAppointmentLetterPage }))
);
const KendraPortalTab = lazy(() =>
  loadKendraPortalTab().then((m) => ({ default: m.KendraPortalTab }))
);
const VipLoginTab = lazy(() =>
  loadVipLoginTab().then((m) => ({ default: m.VipLoginTab }))
);
const ItWingFormTab = lazy(() =>
  loadItWingFormTab().then((m) => ({ default: m.ItWingFormTab }))
);

const prefetchTabChunk = (tabId: string) => {
  switch (tabId) {
    case 'about':
    case 'objectives':
      loadAboutTab();
      break;
    case 'leadership':
    case 'women_leadership':
    case 'division_leadership':
      loadLeadershipTab();
      break;
    case 'district_leadership':
      loadDistrictLeadershipTab();
      break;
    case 'advisory':
      loadAdvisoryBoardTab();
      break;
    case 'appointments':
      loadAppointmentsTab();
      break;
    case 'news':
    case 'circulars':
      loadNewsTab();
      break;
    case 'membership':
      loadMembershipTab();
      fetchApprovedMembersCached(false).catch(() => {});
      break;
    case 'contact':
      loadContactTab();
      break;
    case 'privacy':
      loadPrivacyPolicyTab();
      break;
    case 'founder_profile':
      loadFounderProfileTab();
      break;
    case 'admin':
      loadAdminTab();
      break;
    case 'vip_login':
      loadVipLoginTab();
      break;
    case 'it_wing':
      loadItWingFormTab();
      break;
    default:
      break;
  }
};

const TabLoadingFallback: React.FC = () => (
  <div className="min-h-[52vh] flex flex-col items-center justify-center py-16 px-4 bg-[#fbf8f2] text-[#0b1e36]">
    <div className="w-9 h-9 rounded-full border-[3px] border-amber-500/30 border-t-[#df6b16] animate-spin mb-3" />
    <p className="text-sm font-bold text-[#0b1e36]/80">विभाग उघडत आहे...</p>
  </div>
);
import {
  INITIAL_NEWS,
  INITIAL_APPLICATIONS,
  INITIAL_GOV_ORDERS,
  INITIAL_GR_SECTIONS,
  INITIAL_LATEST_BANNERS,
  NewsItem,
  MembershipApplication,
  GovOrder,
  LatestBannerItem,
} from './data/mahasanghData';
import {
  testConnectionOncePerSession,
  fetchNewsCached,
  fetchGovOrders,
  fetchGovOrderSections,
  saveNewsToFirestore,
  saveApplicationToFirestore,
  trackSingleApplicationDetailed,
  purgeStaleApplicationFromCachesByContact,
  fetchApplicationsForAdmin,
  fetchApprovedMembersCached,
  getRegisteredMembersCountOncePerSession,
  getCachedRegisteredMembersCountSync,
  safeCacheApplications,
  safeStorageGet,
  approveApplicationInFirestore,
  rejectApplicationInFirestore,
  deleteApplicationFromFirestore,
  updateMemberInFirestore,
  saveContactToFirestore,
  deleteNewsFromFirestore,
  sortNewsDescending,
  fetchLatestBannersCached,
  saveLatestBannerToFirestore,
  deleteLatestBannerFromFirestore,
  sortLatestBannersDescending,
  updateLatestBannersCache,
} from './firebase';
import {
  shouldRemoveFromCacheOnDelete,
  normalizePhone10,
} from './utils/applicationCleanup';
import {
  resolveTabFromLocation,
  resolveInitialTabOnLoad,
  normalizeTabId,
  syncBrowserUrlForTab,
  syncDocumentMetaForTab,
} from './utils/routes';

export function App() {
  const [currentTab, setCurrentTabState] = useState<string>(() => resolveInitialTabOnLoad());
  const [visitedTabs, setVisitedTabs] = useState<Record<string, boolean>>(() => ({
    [currentTab]: true,
  }));
  const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);
  const [isRefreshingNews, setIsRefreshingNews] = useState(false);
  const [isLoadingAdminApps, setIsLoadingAdminApps] = useState(false);
  const [registeredMembersCount, setRegisteredMembersCount] = useState<number | null>(() =>
    getCachedRegisteredMembersCountSync()
  );
  const [memberProfile, setMemberProfile] = useState<MemberPortalProfile | null>(
    () => getStoredMemberSession().profile
  );
  const [isMemberLoginModalOpen, setIsMemberLoginModalOpen] = useState(false);

  // Unified tab navigation: updates React state AND pushes clean page URL to browser address bar
  const navigateToTab = useCallback((nextTab: string) => {
    const normalized = normalizeTabId(nextTab);
    setCurrentTabState(normalized);
    syncBrowserUrlForTab(normalized, 'push');
  }, []);

  const { swipeHint, swipeHandlers } = useMobilePageSwipe({
    currentTab,
    onNavigate: navigateToTab,
    onPrefetchTab: prefetchTabChunk,
    disabled: isMemberLoginModalOpen,
  });

  // Track visited tabs, keep document <title> + canonical link synced, and normalize legacy hash routes
  useEffect(() => {
    const normalized = normalizeTabId(currentTab);
    setVisitedTabs((prev) => (prev[normalized] ? prev : { ...prev, [normalized]: true }));
    syncDocumentMetaForTab(normalized);
  }, [currentTab]);

  // On initial mount, sync the address bar to the resolved initial tab (resets to '/' on public page reload, or normalizes legacy hash/alias paths)
  useEffect(() => {
    syncBrowserUrlForTab(currentTab, 'replace');
    fetchMemberSessionMe()
      .then((res) => {
        if (res.authenticated && res.profile) {
          setMemberProfile(res.profile);
        } else {
          setMemberProfile(null);
        }
      })
      .catch(() => {});
  }, []);

  // Applications state (Starts from local storage, defaults to empty array)
  const [applications, setApplications] = useState<MembershipApplication[]>(() => {
    try {
      const saved = safeStorageGet('mahasangh_applications');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [govOrders, setGovOrders] = useState<GovOrder[]>(() => {
    try {
      const saved = localStorage.getItem('mahasangh_gov_orders_cache_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_GOV_ORDERS;
  });

  const [govOrderSections, setGovOrderSections] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('mahasangh_gov_order_sections_cache_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return INITIAL_GR_SECTIONS;
  });

  // News state (Starts from local storage or cached data, always newest first)
  const [newsList, setNewsList] = useState<NewsItem[]>(() => {
    try {
      const saved = localStorage.getItem('mahasangh_news_cache_v2');
      if (saved) return sortNewsDescending(JSON.parse(saved));
    } catch (e) {
      console.error(e);
    }
    return sortNewsDescending(INITIAL_NEWS);
  });

  const [latestBanners, setLatestBanners] = useState<LatestBannerItem[]>(() => {
    try {
      localStorage.removeItem('mahasangh_latest_banners_cache_v1');
      localStorage.removeItem('mahasangh_latest_banners_cache_time_v1');
      const saved = localStorage.getItem('mahasangh_latest_banners_cache_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return sortLatestBannersDescending(
            parsed.filter((b: LatestBannerItem) => b?.id !== 'banner-1' && b?.id !== 'banner-2')
          );
        }
      }
    } catch {}
    return INITIAL_LATEST_BANNERS;
  });

  const handleRefreshLatestBanners = async () => {
    const fresh = await fetchLatestBannersCached(true);
    setLatestBanners(fresh);
  };

  const handleAddLatestBanner = async (banner: LatestBannerItem) => {
    await saveLatestBannerToFirestore(banner);
    setLatestBanners((prev) => {
      const next = sortLatestBannersDescending([banner, ...prev.filter((b) => b.id !== banner.id)]);
      updateLatestBannersCache(next);
      return next;
    });
  };

  const handleDeleteLatestBanner = async (bannerId: string) => {
    await deleteLatestBannerFromFirestore(bannerId);
    setLatestBanners((prev) => {
      const next = prev.filter((b) => b.id !== bannerId);
      updateLatestBannersCache(next);
      return next;
    });
  };

  // Listen to browser Back/Forward (popstate) and hashchange events across all pages
  useEffect(() => {
    const handleLocationChange = () => {
      const resolved = resolveTabFromLocation();
      setCurrentTabState(resolved);
    };

    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  // Global Right Click & Copy (Ctrl+C / Selection) Protection across website
  useEffect(() => {
    const isEditableElement = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
      if (target.isContentEditable) return true;
      return Boolean(
        target.closest(
          'input, textarea, select, [contenteditable="true"], .allow-copy, .admin-panel, .kendra-portal-root, .vip-portal'
        )
      );
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      return false;
    };

    const handleCopyOrCutOrSelect = (e: Event) => {
      if (isEditableElement(e.target)) return;
      e.preventDefault();
      return false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;
      const key = (e.key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ['c', 'x', 'a', 'u', 's', 'p'].includes(key)) {
        e.preventDefault();
        return false;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && ['i', 'j', 'c'].includes(key)) {
        e.preventDefault();
        return false;
      }
    };

    document.addEventListener('contextmenu', handleContextMenu, { capture: true });
    document.addEventListener('copy', handleCopyOrCutOrSelect, { capture: true });
    document.addEventListener('cut', handleCopyOrCutOrSelect, { capture: true });
    document.addEventListener('selectstart', handleCopyOrCutOrSelect, { capture: true });
    document.addEventListener('dragstart', handleCopyOrCutOrSelect, { capture: true });
    document.addEventListener('keydown', handleKeyDown, { capture: true });

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu, { capture: true } as any);
      document.removeEventListener('copy', handleCopyOrCutOrSelect, { capture: true } as any);
      document.removeEventListener('cut', handleCopyOrCutOrSelect, { capture: true } as any);
      document.removeEventListener('selectstart', handleCopyOrCutOrSelect, { capture: true } as any);
      document.removeEventListener('dragstart', handleCopyOrCutOrSelect, { capture: true } as any);
      document.removeEventListener('keydown', handleKeyDown, { capture: true } as any);
    };
  }, []);

  // On initial mount (and when switching from /admin or /center-update to public site):
  // Immediately load only Home-critical data (banners + member count) and defer secondary tab prefetches
  // to browser idle time so FCP/LCP/TBT stay fast with zero network waterfall congestion.
  const hasLoadedPublicStartupRef = useRef(false);
  const hasLoadedNewsAndOrdersRef = useRef(false);

  const loadSecondaryPublicData = useCallback(() => {
    if (hasLoadedNewsAndOrdersRef.current) return;
    hasLoadedNewsAndOrdersRef.current = true;
    Promise.allSettled([fetchNewsCached(false), fetchGovOrders(false), fetchGovOrderSections(false)])
      .then(([newsRes, govRes, secRes]) => {
        if (newsRes.status === 'fulfilled') setNewsList(newsRes.value);
        if (govRes.status === 'fulfilled') setGovOrders(govRes.value);
        if (secRes.status === 'fulfilled') setGovOrderSections(secRes.value);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (currentTab === 'news' || currentTab === 'circulars') {
      loadSecondaryPublicData();
    }
  }, [currentTab, loadSecondaryPublicData]);

  useEffect(() => {
    if (
      currentTab === 'admin' ||
      currentTab === 'vip_login' ||
      currentTab === 'it_wing' ||
      currentTab === 'center_update' ||
      currentTab === 'kendra_portal' ||
      hasLoadedPublicStartupRef.current
    )
      return;
    hasLoadedPublicStartupRef.current = true;

    // 1. Critical Home data only (above-the-fold count + latest banners)
    Promise.allSettled([
      fetchLatestBannersCached(false),
      getRegisteredMembersCountOncePerSession(),
    ])
      .then(([bannerRes, countRes]) => {
        if (bannerRes.status === 'fulfilled' && Array.isArray(bannerRes.value)) setLatestBanners(bannerRes.value);
        if (countRes.status === 'fulfilled' && typeof countRes.value === 'number') {
          setRegisteredMembersCount(countRes.value);
        }
      })
      .catch((err) => {
        console.warn('Data init error:', err);
      });

    // 2. Defer lightweight background prefetches until browser is idle (skip when offline or on Data Saver / 2G)
    const runDeferredPrefetches = () => {
      if (typeof navigator !== 'undefined') {
        if (!navigator.onLine) return;
        const conn = (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
        if (conn?.saveData || conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g') {
          return;
        }
      }
      testConnectionOncePerSession().catch(() => {});
      loadSecondaryPublicData();
    };

    const w = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const idleId = w.requestIdleCallback(runDeferredPrefetches, { timeout: 3000 });
      return () => w.cancelIdleCallback?.(idleId);
    }
    const timerId = window.setTimeout(runDeferredPrefetches, 2500);
    return () => window.clearTimeout(timerId);
  }, [currentTab, loadSecondaryPublicData]);

  useEffect(() => {
    // Listen to photo hydration across components
    const handlePhotosHydrated = (e: Event) => {
      const customEvent = e as CustomEvent;
      const photosMap = customEvent.detail as Record<string, string>;
      if (photosMap && typeof photosMap === 'object') {
        setApplications((prev) =>
          prev.map((app) => (photosMap[app.id] && !app.photo ? { ...app, photo: photosMap[app.id], hasPhoto: true } : app))
        );
      }
    };
    window.addEventListener('mahasangh_app_photos_hydrated', handlePhotosHydrated);

    // Instant local synchronization when admin publishes news or circulars
    const handleNewsSync = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && Array.isArray(customEvent.detail)) {
        setNewsList(customEvent.detail);
      }
    };
    window.addEventListener('mahasangh_news_updated', handleNewsSync);
    const handleBannersSync = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail && Array.isArray(customEvent.detail)) {
        setLatestBanners(customEvent.detail);
      }
    };
    window.addEventListener('mahasangh_banners_updated', handleBannersSync);
    const handleApprovedSync = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (Array.isArray(customEvent.detail)) {
        setApplications((prev) => {
          const pendingOrLocal = prev.filter((p) => p.status !== 'approved');
          if (pendingOrLocal.length === 0) return customEvent.detail;
          const approvedIds = new Set(customEvent.detail.map((a: MembershipApplication) => a.id));
          return [...customEvent.detail, ...pendingOrLocal.filter((p) => !approvedIds.has(p.id))];
        });
      }
    };
    const handleGovOrderSectionsSync = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (Array.isArray(customEvent.detail)) {
        setGovOrderSections(customEvent.detail);
      }
    };
    window.addEventListener('mahasangh_gov_order_sections_updated', handleGovOrderSectionsSync);
    window.addEventListener('mahasangh_approved_updated', handleApprovedSync);
    return () => {
      window.removeEventListener('mahasangh_app_photos_hydrated', handlePhotosHydrated);
      window.removeEventListener('mahasangh_news_updated', handleNewsSync);
      window.removeEventListener('mahasangh_banners_updated', handleBannersSync);
      window.removeEventListener('mahasangh_gov_order_sections_updated', handleGovOrderSectionsSync);
      window.removeEventListener('mahasangh_approved_updated', handleApprovedSync);
    };
  }, []);

  // Applications loading:
  // - Admin Panel fetches once right after successful login (inside AdminTab) + via manual Refresh button (zero background polling/reads).
  // - Public Membership tab shares deduplicated approved-directory fetch with RegisteredMembersDirectory.
  useEffect(() => {
    if (currentTab === 'membership') {
      fetchApprovedMembersCached(false)
        .then((approved) => {
          if (Array.isArray(approved)) {
            setApplications(approved);
            setRegisteredMembersCount(approved.length);
          }
        })
        .catch((err) => console.warn('Public approved members cache load notice:', err));
    }
  }, [currentTab]);

  // Exit Admin or standalone Center Update page to Main Public Website
  const handleExitAdmin = () => {
    navigateToTab('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Manual News & GR Refresh
  const handleRefreshNews = async () => {
    setIsRefreshingNews(true);
    try {
      const [freshNews, freshGovOrders, freshSections] = await Promise.all([
        fetchNewsCached(true),
        fetchGovOrders(true),
        fetchGovOrderSections(true),
      ]);
      setNewsList(freshNews);
      setGovOrders(freshGovOrders);
      setGovOrderSections(freshSections);
    } catch (err) {
      console.warn('Failed to refresh news/GR:', err);
    } finally {
      setIsRefreshingNews(false);
    }
  };

  // Add application (optionally skip Firestore write if already written atomically)
  const handleAddApplication = async (
    newApp: MembershipApplication,
    options?: { skipFirestore?: boolean }
  ) => {
    setApplications((prev) => {
      const updated = [newApp, ...prev.filter((a) => a.id !== newApp.id)];
      safeCacheApplications(updated);
      return updated;
    });

    if (options?.skipFirestore) return;

    try {
      await saveApplicationToFirestore(newApp);
    } catch (err) {
      console.warn('Saved application locally, Firestore sync error:', err);
    }
  };

  // Self-heal stale local caches & React state when Firestore confirms a record was deleted
  const handlePurgeLocalContact = (params: { phone?: string; email?: string; queryTerm?: string }) => {
    purgeStaleApplicationFromCachesByContact({ phone: params.phone, email: params.email });
    setApplications((prev) => {
      const q = (params.queryTerm || '').trim().toLowerCase();
      const qDigits = q.replace(/\D/g, '');
      const filtered = prev.filter((a) => {
        if (params.phone || params.email) {
          if (
            shouldRemoveFromCacheOnDelete(
              a,
              { id: '', phone: params.phone, email: params.email },
              { removeAllMatchingPhone: true }
            )
          ) {
            return false;
          }
        }
        if (q) {
          const sameAppNo = a.applicationNumber && a.applicationNumber.toLowerCase() === q;
          const sameMemberNo = a.memberNumber && a.memberNumber.toLowerCase() === q;
          const samePhone = qDigits.length >= 10 && normalizePhone10(a.phone) === qDigits.slice(-10);
          if (sameAppNo || sameMemberNo || samePhone) {
            return false;
          }
        }
        return true;
      });
      safeCacheApplications(filtered);
      return filtered;
    });
  };

  // Single-document tracking (At most a few targeted reads)
  const handleTrackRemote = async (queryTerm: string): Promise<MembershipApplication | null> => {
    try {
      const { app: found, verifiedFromServer } = await trackSingleApplicationDetailed(queryTerm);
      if (found) {
        // Update or insert found app locally so edited details / photos reflect immediately
        setApplications((prev) => {
          const exists = prev.some((a) => a.id === found.id);
          const updated = exists
            ? prev.map((a) => (a.id === found.id ? found : a))
            : [found, ...prev];
          safeCacheApplications(updated);
          return updated;
        });
      } else if (verifiedFromServer) {
        // Firestore confirmed this exact identifier does not exist (deleted) -> clean stale local copies
        const digits = queryTerm.replace(/\D/g, '');
        handlePurgeLocalContact({
          phone: digits.length >= 10 ? digits.slice(-10) : undefined,
          queryTerm,
        });
      }
      return found;
    } catch (err) {
      console.warn('Remote tracking error:', err);
      return null;
    }
  };

  // Admin: Fetch applications on demand (pass forceRefresh=true for manual Refresh / after cleanup)
  const handleFetchAdminApplications = async (forceRefresh = false) => {
    setIsLoadingAdminApps(true);
    try {
      const promises: Promise<any>[] = [fetchApplicationsForAdmin(forceRefresh)];
      if (!hasLoadedPublicStartupRef.current) {
        hasLoadedPublicStartupRef.current = true;
        promises.push(
          fetchLatestBannersCached(false).then((b) => Array.isArray(b) && setLatestBanners(b)).catch(() => {}),
          fetchNewsCached(false).then((n) => Array.isArray(n) && setNewsList(n)).catch(() => {}),
          fetchGovOrders(false).then((g) => Array.isArray(g) && setGovOrders(g)).catch(() => {})
        );
      }
      const [list] = await Promise.all(promises);
      if (Array.isArray(list)) {
        setApplications(list);
        safeCacheApplications(list);
      }
    } catch (err) {
      console.warn('Fetch admin applications error:', err);
    } finally {
      setIsLoadingAdminApps(false);
    }
  };

  // Admin: Approve application (syncs state & localStorage; skips Firestore write if already committed atomically)
  const handleApproveApplication = async (
    id: string,
    memberNumber: string,
    options?: { skipFirestore?: boolean }
  ) => {
    setApplications((prev) => {
      const updated = prev.map((app) =>
        app.id === id
          ? {
              ...app,
              status: 'approved' as const,
              memberNumber,
              paymentConfirmed: true,
              approvedAt: app.approvedAt || new Date().toISOString(),
            }
          : app
      );
      safeCacheApplications(updated);
      return updated;
    });

    if (options?.skipFirestore) return;

    try {
      await approveApplicationInFirestore(id, memberNumber);
    } catch (err) {
      console.warn('Approved locally, Firestore sync error:', err);
    }
  };

  // Admin: Reject application (Single write, syncs state & localStorage & Firestore)
  const handleRejectApplication = async (id: string, reason: string) => {
    setApplications((prev) => {
      const updated = prev.map((app) =>
        app.id === id
          ? {
              ...app,
              status: 'rejected' as const,
              rejectReason: reason,
              rejectedAt: new Date().toISOString(),
            }
          : app
      );
      safeCacheApplications(updated);
      return updated;
    });

    try {
      await rejectApplicationInFirestore(id, reason);
    } catch (err) {
      console.warn('Rejected locally, Firestore sync error:', err);
    }
  };

  // Admin: Delete application permanently (deletes Firestore doc + duplicates/ghosts, then purges state & all caches)
  const handleDeleteApplication = async (id: string) => {
    const targetApp = applications.find((app) => app.id === id);
    const res = await deleteApplicationFromFirestore(id, targetApp);

    setApplications((prev) => {
      const targetMeta = {
        id,
        applicationNumber: targetApp?.applicationNumber,
        phone: targetApp?.phone,
        email: targetApp?.email,
        status: targetApp?.status,
      };
      const updated = prev.filter(
        (app) =>
          !res.deletedDocIds.includes(app.id) &&
          !shouldRemoveFromCacheOnDelete(app, targetMeta, {
            removeAllMatchingPhone: res.removedAllForPhone,
          })
      );
      safeCacheApplications(updated);
      return updated;
    });
  };

  // Admin: Full Member Edit / Update (memberNumber & all fields, syncs state, cache & MySQL backend)
  const handleUpdateMember = async (updatedMember: MembershipApplication) => {
    await updateMemberInFirestore(updatedMember);

    setApplications((prev) => {
      const exists = prev.some((app) => app.id === updatedMember.id);
      const updated = exists
        ? prev.map((app) => (app.id === updatedMember.id ? updatedMember : app))
        : [updatedMember, ...prev];
      safeCacheApplications(updated);
      return updated;
    });
  };

  // Admin: Add news (Single write, sorted newest first)
  const handleAddNews = async (newNews: NewsItem) => {
    const itemWithTime = {
      ...newNews,
      createdAt: newNews.createdAt || new Date().toISOString(),
    };
    setNewsList((prev) => sortNewsDescending([itemWithTime, ...prev.filter((x) => x.id !== newNews.id)]));

    try {
      await saveNewsToFirestore(itemWithTime);
    } catch (err) {
      console.warn('Saved news locally, Firestore sync error:', err);
    }
  };

  // Admin: Update existing news / circular
  const handleUpdateNews = async (updatedNews: NewsItem) => {
    setNewsList((prev) =>
      sortNewsDescending(prev.map((item) => (item.id === updatedNews.id ? updatedNews : item)))
    );

    try {
      await saveNewsToFirestore(updatedNews);
    } catch (err) {
      console.warn('Updated news locally, Firestore sync error:', err);
    }
  };

  // Admin: Delete news / circular
  const handleDeleteNews = async (newsId: string) => {
    setNewsList((prev) => prev.filter((item) => item.id !== newsId));

    try {
      await deleteNewsFromFirestore(newsId);
    } catch (err) {
      console.warn('Deleted news locally, Firestore sync error:', err);
    }
  };

  // Public: Send contact message (Single write, 0 reads)
  const handleSaveContact = async (contact: {
    id: string;
    name: string;
    phone: string;
    email?: string;
    district?: string;
    subject?: string;
    message: string;
    photo?: string;
    createdAt: string;
  }) => {
    try {
      await saveContactToFirestore(contact);
    } catch (err) {
      console.warn('Saved contact locally / log:', err);
    }
  };

  const handleSelectNews = (news: NewsItem) => {
    setSelectedNews(news);
    navigateToTab('news');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // Standalone One-Time Working Center Update View (/center-update)
  // Clean shareable link for members missing their working center name
  // =========================================================================
  if (currentTab === 'center_update') {
    return (
      <Suspense fallback={<TabLoadingFallback />}>
        <CenterUpdatePage onGoHome={handleExitAdmin} />
      </Suspense>
    );
  }

  if (currentTab === 'appointment_letter') {
    return (
      <Suspense fallback={<TabLoadingFallback />}>
        <PublicAppointmentLetterPage onGoHome={handleExitAdmin} />
      </Suspense>
    );
  }

  if (currentTab === 'kendra_portal') {
    return (
      <>
        <Suspense fallback={<TabLoadingFallback />}>
          <KendraPortalTab
            member={memberProfile}
            onOpenLoginModal={() => setIsMemberLoginModalOpen(true)}
            onLogout={async () => {
              await logoutMemberSession();
              clearStoredMemberSession();
              setMemberProfile(null);
            }}
            onGoHome={handleExitAdmin}
          />
        </Suspense>
        <MemberLoginModal
          isOpen={isMemberLoginModalOpen}
          onClose={() => setIsMemberLoginModalOpen(false)}
          existingMember={memberProfile}
          onAuthenticated={(profile) => {
            setMemberProfile(profile);
            setIsMemberLoginModalOpen(false);
            navigateToTab('kendra_portal');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onGoToMembership={() => {
            setIsMemberLoginModalOpen(false);
            navigateToTab('membership');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onLoggedOut={() => {
            clearStoredMemberSession();
            setMemberProfile(null);
          }}
        />
      </>
    );
  }

  // =========================================================================
  // Standalone Administration View (mahasangh.in/admin or #admin)
  // Fully isolated from public navigation
  // =========================================================================
  if (currentTab === 'admin') {
    return (
      <Suspense fallback={<TabLoadingFallback />}>
        <AdminTab
          applications={applications}
          onApproveApplication={handleApproveApplication}
          onRejectApplication={handleRejectApplication}
          onDeleteApplication={handleDeleteApplication}
          onUpdateMember={handleUpdateMember}
          onAddNews={handleAddNews}
          onUpdateNews={handleUpdateNews}
          onDeleteNews={handleDeleteNews}
          govOrders={govOrders}
          setGovOrders={setGovOrders}
          govOrderSections={govOrderSections}
          setGovOrderSections={setGovOrderSections}
          newsList={newsList}
          latestBanners={latestBanners}
          onAddLatestBanner={handleAddLatestBanner}
          onDeleteLatestBanner={handleDeleteLatestBanner}
          onRefreshLatestBanners={handleRefreshLatestBanners}
          onFetchApplications={handleFetchAdminApplications}
          isLoadingApps={isLoadingAdminApps}
          onExitAdmin={handleExitAdmin}
        />
      </Suspense>
    );
  }

  // =========================================================================
  // Standalone VIP Executive Portal View (mahasangh.in/vip-login or 3-tap logo)
  // =========================================================================
  if (currentTab === 'vip_login') {
    return (
      <Suspense fallback={<TabLoadingFallback />}>
        <VipLoginTab onExitVip={handleExitAdmin} />
      </Suspense>
    );
  }

  // =========================================================================
  // Standalone Direct-Link State IT Wing Registration Form (/it-wing)
  // Unlinked from public navigation; accessible strictly via direct URL
  // =========================================================================
  if (currentTab === 'it_wing') {
    return (
      <Suspense fallback={<TabLoadingFallback />}>
        <ItWingFormTab onGoHome={handleExitAdmin} />
      </Suspense>
    );
  }

  // =========================================================================
  // Public Website View (Header without Admin link, Footer without Admin link)
  // =========================================================================
  return (
    <div className="min-h-screen flex flex-col bg-[#fbf8f2] text-[#102a43]">
      <Header
        currentTab={currentTab}
        setCurrentTab={navigateToTab}
        onPrefetchTab={prefetchTabChunk}
      />

      <main className="flex-1" {...swipeHandlers}>
        {(visitedTabs.home || currentTab === 'home') && (
          <div className={currentTab === 'home' ? 'block mhs-tab-enter' : 'hidden'}>
            <HomeTab
              setCurrentTab={navigateToTab}
              onSelectNews={handleSelectNews}
              newsList={newsList}
              latestBanners={latestBanners}
              registeredMembersCount={registeredMembersCount}
              onOpenMemberLogin={() => setIsMemberLoginModalOpen(true)}
              isMemberLoggedIn={Boolean(memberProfile)}
            />
          </div>
        )}

        <Suspense fallback={<TabLoadingFallback />}>
          {(visitedTabs.about || currentTab === 'about' || currentTab === 'objectives') && (
            <div className={currentTab === 'about' || currentTab === 'objectives' ? 'block mhs-tab-enter' : 'hidden'}>
              <AboutTab setCurrentTab={navigateToTab} />
            </div>
          )}
          {(visitedTabs.leadership || currentTab === 'leadership') && (
            <div className={currentTab === 'leadership' ? 'block mhs-tab-enter' : 'hidden'}>
              <LeadershipTab mode="state" setCurrentTab={navigateToTab} />
            </div>
          )}
          {(visitedTabs.women_leadership || currentTab === 'women_leadership') && (
            <div className={currentTab === 'women_leadership' ? 'block mhs-tab-enter' : 'hidden'}>
              <LeadershipTab mode="women" setCurrentTab={navigateToTab} />
            </div>
          )}
          {(visitedTabs.division_leadership || currentTab === 'division_leadership') && (
            <div className={currentTab === 'division_leadership' ? 'block mhs-tab-enter' : 'hidden'}>
              <LeadershipTab mode="division" setCurrentTab={navigateToTab} />
            </div>
          )}
          {(visitedTabs.district_leadership || currentTab === 'district_leadership') && (
            <div className={currentTab === 'district_leadership' ? 'block mhs-tab-enter' : 'hidden'}>
              <DistrictLeadershipTab setCurrentTab={navigateToTab} />
            </div>
          )}
          {(visitedTabs.advisory || currentTab === 'advisory') && (
            <div className={currentTab === 'advisory' ? 'block mhs-tab-enter' : 'hidden'}>
              <AdvisoryBoardTab />
            </div>
          )}
          {(visitedTabs.appointments || currentTab === 'appointments') && (
            <div className={currentTab === 'appointments' ? 'block mhs-tab-enter' : 'hidden'}>
              <AppointmentsTab />
            </div>
          )}
          {(visitedTabs.news || currentTab === 'news') && (
            <div className={currentTab === 'news' ? 'block mhs-tab-enter' : 'hidden'}>
              <NewsTab
                mode="news"
                newsList={newsList}
                govOrders={govOrders}
                govOrderSections={govOrderSections}
                selectedNews={selectedNews}
                setSelectedNews={setSelectedNews}
                onRefreshNews={handleRefreshNews}
                isRefreshing={isRefreshingNews}
              />
            </div>
          )}
          {(visitedTabs.circulars || currentTab === 'circulars') && (
            <div className={currentTab === 'circulars' ? 'block mhs-tab-enter' : 'hidden'}>
              <NewsTab
                mode="circulars"
                newsList={newsList}
                govOrders={govOrders}
                govOrderSections={govOrderSections}
                selectedNews={selectedNews}
                setSelectedNews={setSelectedNews}
                onRefreshNews={handleRefreshNews}
                isRefreshing={isRefreshingNews}
              />
            </div>
          )}
          {(visitedTabs.membership || currentTab === 'membership') && (
            <div className={currentTab === 'membership' ? 'block mhs-tab-enter' : 'hidden'}>
              <MembershipTab
                applications={applications}
                registeredMembersCount={registeredMembersCount}
                onAddApplication={handleAddApplication}
                onMemberUpdated={(updatedMember) => {
                  setApplications((prev) => {
                    const exists = prev.some((a) => a.id === updatedMember.id);
                    const next = exists
                      ? prev.map((a) => (a.id === updatedMember.id ? { ...a, ...updatedMember } : a))
                      : [updatedMember, ...prev];
                    safeCacheApplications(next);
                    return next;
                  });
                }}
                onTrackRemote={handleTrackRemote}
                onPurgeLocalContact={handlePurgeLocalContact}
              />
            </div>
          )}
          {(visitedTabs.contact || currentTab === 'contact') && (
            <div className={currentTab === 'contact' ? 'block mhs-tab-enter' : 'hidden'}>
              <ContactTab onSaveContact={handleSaveContact} />
            </div>
          )}
          {(visitedTabs.privacy || currentTab === 'privacy') && (
            <div className={currentTab === 'privacy' ? 'block mhs-tab-enter' : 'hidden'}>
              <PrivacyPolicyTab />
            </div>
          )}
          {(visitedTabs.founder_profile || currentTab === 'founder_profile') && (
            <div className={currentTab === 'founder_profile' ? 'block mhs-tab-enter' : 'hidden'}>
              <FounderProfileTab setCurrentTab={navigateToTab} />
            </div>
          )}
        </Suspense>
      </main>

      {swipeHint && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-1/2 -translate-y-1/2 z-40 pointer-events-none transition-all duration-150 ${
            swipeHint.direction === 'next' ? 'right-3' : 'left-3'
          }`}
        >
          <div
            className={`flex items-center gap-2 px-3.5 py-2.5 rounded-2xl shadow-xl border backdrop-blur-xs ${
              swipeHint.ready
                ? 'bg-[#0b1e36] text-white border-amber-400 scale-100 opacity-100'
                : 'bg-[#0b1e36]/85 text-slate-100 border-white/25 scale-95 opacity-85'
            }`}
          >
            {swipeHint.direction === 'prev' && (
              <ArrowLeft className="w-4 h-4 text-[#efb24b] shrink-0" />
            )}
            <div className={swipeHint.direction === 'next' ? 'text-right' : 'text-left'}>
              <div className="text-[10px] font-bold text-amber-300 leading-tight">
                {swipeHint.direction === 'next' ? 'पुढील पान' : 'मागील पान'}
              </div>
              <div className="text-xs font-extrabold text-white leading-snug max-w-[160px] truncate">
                {swipeHint.target.label}
              </div>
            </div>
            {swipeHint.direction === 'next' && (
              <ArrowRight className="w-4 h-4 text-[#efb24b] shrink-0" />
            )}
          </div>
        </div>
      )}

      <PageNavigationBar
        currentTab={currentTab}
        onNavigate={navigateToTab}
        onPrefetchTab={prefetchTabChunk}
      />
      <Footer setCurrentTab={navigateToTab} />
      <OfflineIndicator />
      <PushNotificationPrompt
        disabled={currentTab === 'admin' || currentTab === 'center_update'}
      />
      <WebsiteFeedbackModal
        delayMs={7000}
        disabled={currentTab === 'admin' || currentTab === 'center_update'}
      />
      <MemberLoginModal
        isOpen={isMemberLoginModalOpen}
        onClose={() => setIsMemberLoginModalOpen(false)}
        existingMember={memberProfile}
        onAuthenticated={(profile) => {
          setMemberProfile(profile);
          setIsMemberLoginModalOpen(false);
          navigateToTab('kendra_portal');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onGoToMembership={() => {
          setIsMemberLoginModalOpen(false);
          navigateToTab('membership');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onLoggedOut={() => {
          clearStoredMemberSession();
          setMemberProfile(null);
        }}
      />
    </div>
  );
}

export default App;
