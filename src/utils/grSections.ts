import type { GovOrder } from '../data/mahasanghData';

export const ALL_GR_SECTION_KEY = '__ALL__';
export const UNCATEGORIZED_GR_SECTION_KEY = '__UNCATEGORIZED__';
export const MAX_GR_SECTION_NAME_LENGTH = 120;
export const MAX_GR_SECTIONS_COUNT = 60;

export function normalizeGrSectionName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_GR_SECTION_NAME_LENGTH);
}

export function sanitizeGrSectionsList(rawList: unknown): string[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of rawList) {
    const clean = normalizeGrSectionName(entry);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= MAX_GR_SECTIONS_COUNT) break;
  }
  return result;
}

export function mergeEffectiveGrSections(configuredSections: string[], orders: GovOrder[]): string[] {
  const base = sanitizeGrSectionsList(configuredSections);
  const seen = new Set(base.map((s) => s.toLowerCase()));
  const merged = [...base];

  for (const order of orders || []) {
    const sec = normalizeGrSectionName(order?.section);
    if (!sec) continue;
    const key = sec.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(sec);
    }
  }
  return merged;
}

export function addGrSection(
  sections: string[],
  rawName: string
): { sections: string[]; addedName: string | null; error?: string } {
  const clean = normalizeGrSectionName(rawName);
  if (!clean) {
    return { sections, addedName: null, error: 'कृपया सेक्शनचे नाव टाका.' };
  }
  const exists = sections.some((s) => s.toLowerCase() === clean.toLowerCase());
  if (exists) {
    return { sections, addedName: null, error: 'हा सेक्शन आधीपासून उपलब्ध आहे.' };
  }
  if (sections.length >= MAX_GR_SECTIONS_COUNT) {
    return { sections, addedName: null, error: `कमाल ${MAX_GR_SECTIONS_COUNT} सेक्शन तयार करता येतात.` };
  }
  return { sections: [...sections, clean], addedName: clean };
}

export function renameGrSection(
  sections: string[],
  orders: GovOrder[],
  oldName: string,
  rawNewName: string
): { sections: string[]; orders: GovOrder[]; newName: string | null; error?: string } {
  const cleanOld = normalizeGrSectionName(oldName);
  const cleanNew = normalizeGrSectionName(rawNewName);
  if (!cleanNew) {
    return { sections, orders, newName: null, error: 'कृपया सेक्शनचे नवीन नाव टाका.' };
  }
  if (cleanOld.toLowerCase() === cleanNew.toLowerCase() && cleanOld === cleanNew) {
    return { sections, orders, newName: cleanNew };
  }
  const conflict = sections.some(
    (s) => s.toLowerCase() === cleanNew.toLowerCase() && s.toLowerCase() !== cleanOld.toLowerCase()
  );
  if (conflict) {
    return { sections, orders, newName: null, error: 'या नावाचा सेक्शन आधीपासून अस्तित्वात आहे.' };
  }

  const nextSections = sections.map((s) => (s.toLowerCase() === cleanOld.toLowerCase() ? cleanNew : s));
  const nextOrders = orders.map((order) => {
    const sec = normalizeGrSectionName(order.section);
    if (sec.toLowerCase() === cleanOld.toLowerCase()) {
      return { ...order, section: cleanNew };
    }
    return order;
  });
  return { sections: nextSections, orders: nextOrders, newName: cleanNew };
}

export function deleteGrSection(
  sections: string[],
  orders: GovOrder[],
  targetName: string
): { sections: string[]; orders: GovOrder[] } {
  const cleanTarget = normalizeGrSectionName(targetName).toLowerCase();
  const nextSections = sections.filter((s) => s.toLowerCase() !== cleanTarget);
  const nextOrders = orders.map((order) => {
    const sec = normalizeGrSectionName(order.section);
    if (sec.toLowerCase() === cleanTarget) {
      const { section: _removed, ...rest } = order;
      return rest as GovOrder;
    }
    return order;
  });
  return { sections: nextSections, orders: nextOrders };
}

export function reorderGrSections(sections: string[], index: number, direction: 'up' | 'down'): string[] {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= sections.length || targetIndex < 0 || targetIndex >= sections.length) {
    return sections;
  }
  const next = [...sections];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}

export interface GrSectionCountSummary {
  total: number;
  uncategorized: number;
  bySection: Record<string, number>;
}

export function computeGrSectionCounts(sections: string[], orders: GovOrder[]): GrSectionCountSummary {
  const bySection: Record<string, number> = {};
  const sectionLookup = new Map<string, string>();
  for (const s of sections) {
    bySection[s] = 0;
    sectionLookup.set(s.toLowerCase(), s);
  }

  let uncategorized = 0;
  for (const order of orders || []) {
    if (!order) continue;
    const sec = normalizeGrSectionName(order.section);
    if (!sec) {
      uncategorized += 1;
      continue;
    }
    const canonical = sectionLookup.get(sec.toLowerCase());
    if (canonical) {
      bySection[canonical] = (bySection[canonical] || 0) + 1;
    } else {
      bySection[sec] = (bySection[sec] || 0) + 1;
    }
  }

  return {
    total: (orders || []).filter(Boolean).length,
    uncategorized,
    bySection,
  };
}

export function filterGovOrdersBySectionAndSearch(
  orders: GovOrder[],
  selectedSection: string,
  searchTerm: string
): GovOrder[] {
  const term = (searchTerm || '').trim().toLowerCase();
  const normalizedSelected = normalizeGrSectionName(selectedSection);

  return (orders || []).filter((item) => {
    if (!item) return false;

    if (selectedSection === UNCATEGORIZED_GR_SECTION_KEY) {
      if (normalizeGrSectionName(item.section)) return false;
    } else if (selectedSection && selectedSection !== ALL_GR_SECTION_KEY) {
      const itemSec = normalizeGrSectionName(item.section);
      if (itemSec.toLowerCase() !== normalizedSelected.toLowerCase()) return false;
    }

    if (!term) return true;
    const title = (item.title || '').toLowerCase();
    const summary = (item.summary || '').toLowerCase();
    const sec = (item.section || '').toLowerCase();
    const type = (item.type || '').toLowerCase();
    return title.includes(term) || summary.includes(term) || sec.includes(term) || type.includes(term);
  });
}

export function isSafeGovOrderUrl(rawUrl?: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
