import { normalizeTabId } from './routes';

export interface NavPageItem {
  id: string;
  label: string;
}

export const MAIN_NAV_PAGES: readonly NavPageItem[] = [
  { id: 'home', label: 'मुख्यपृष्ठ' },
  { id: 'about', label: 'आमच्याबद्दल' },
  { id: 'leadership', label: 'राज्य नेतृत्व' },
  { id: 'women_leadership', label: 'महिला आघाडी' },
  { id: 'division_leadership', label: 'विभाग नेतृत्व' },
  { id: 'district_leadership', label: 'जिल्हा नेतृत्व' },
  { id: 'appointments', label: 'जिल्हा पदाधिकारी' },
  { id: 'advisory', label: 'राज्य सल्लागार मंडळ' },
  { id: 'news', label: 'बातम्या' },
  { id: 'circulars', label: 'शासन निर्णय व परिपत्रके' },
  { id: 'membership', label: 'सदस्यत्व नोंदणी' },
  { id: 'contact', label: 'संपर्क' },
] as const;

export interface AdjacentPagesResult {
  prev: NavPageItem;
  next: NavPageItem;
  currentIndex: number;
  totalPages: number;
}

const HOME_PAGE = MAIN_NAV_PAGES[0];
const ABOUT_PAGE = MAIN_NAV_PAGES[1];
const CONTACT_PAGE = MAIN_NAV_PAGES[MAIN_NAV_PAGES.length - 1];

/**
 * Resolves the previous and next public navigation pages for any active tab.
 * Uses circular sequence across the 12 main portal pages and sensible neighbors
 * for auxiliary public views (founder_profile, privacy) so users at the bottom
 * of every page can always move directly backward or forward.
 */
export function getAdjacentPages(currentTab: string): AdjacentPagesResult {
  const normalized = normalizeTabId(currentTab);
  const totalPages = MAIN_NAV_PAGES.length;

  if (normalized === 'founder_profile') {
    return {
      prev: HOME_PAGE,
      next: ABOUT_PAGE,
      currentIndex: 0,
      totalPages,
    };
  }

  if (normalized === 'privacy') {
    return {
      prev: CONTACT_PAGE,
      next: HOME_PAGE,
      currentIndex: totalPages - 1,
      totalPages,
    };
  }

  const idx = MAIN_NAV_PAGES.findIndex((item) => item.id === normalized);
  if (idx === -1) {
    return {
      prev: CONTACT_PAGE,
      next: ABOUT_PAGE,
      currentIndex: 0,
      totalPages,
    };
  }

  const prevIdx = (idx - 1 + totalPages) % totalPages;
  const nextIdx = (idx + 1) % totalPages;

  return {
    prev: MAIN_NAV_PAGES[prevIdx],
    next: MAIN_NAV_PAGES[nextIdx],
    currentIndex: idx,
    totalPages,
  };
}
