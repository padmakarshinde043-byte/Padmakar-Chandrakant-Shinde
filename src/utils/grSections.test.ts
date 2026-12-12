import test from 'node:test';
import assert from 'node:assert/strict';
import type { GovOrder } from '../data/mahasanghData';
import {
  ALL_GR_SECTION_KEY,
  UNCATEGORIZED_GR_SECTION_KEY,
  addGrSection,
  computeGrSectionCounts,
  deleteGrSection,
  filterGovOrdersBySectionAndSearch,
  isSafeGovOrderUrl,
  mergeEffectiveGrSections,
  normalizeGrSectionName,
  renameGrSection,
  reorderGrSections,
  sanitizeGrSectionsList,
} from './grSections';

const sampleOrders: GovOrder[] = [
  {
    id: 'go-1',
    title: 'केंद्रप्रमुख पदोन्नती शासन निर्णय',
    date: '2026-10-25',
    type: 'शासन निर्णय',
    section: 'पदोन्नती व सेवाशर्ती',
    createdAt: '2026-10-25T10:00:00Z',
  },
  {
    id: 'go-2',
    title: 'प्रवास भत्ता मंजुरी परिपत्रक',
    date: '2026-10-05',
    type: 'परिपत्रक',
    section: 'भत्ते व वेतनश्रेणी',
    createdAt: '2026-10-05T10:00:00Z',
  },
  {
    id: 'go-3',
    title: 'जुना सामान्य शासन निर्णय',
    date: '2026-09-01',
    type: 'शासन निर्णय',
    createdAt: '2026-09-01T10:00:00Z',
  },
];

test('normalizeGrSectionName and sanitizeGrSectionsList clean whitespace and deduplicate', () => {
  assert.equal(normalizeGrSectionName('  पदोन्नती   धोरण  '), 'पदोन्नती धोरण');
  assert.deepEqual(
    sanitizeGrSectionsList([' पदोन्नती ', '', 'वेतनश्रेणी', 'पदोन्नती', '  वेतनश्रेणी  ']),
    ['पदोन्नती', 'वेतनश्रेणी']
  );
});

test('addGrSection validates empty and duplicate names', () => {
  const emptyRes = addGrSection(['पदोन्नती'], '   ');
  assert.equal(emptyRes.addedName, null);
  assert.ok(emptyRes.error);

  const dupRes = addGrSection(['पदोन्नती'], 'पदोन्नती');
  assert.equal(dupRes.addedName, null);
  assert.ok(dupRes.error);

  const okRes = addGrSection(['पदोन्नती'], 'बदली धोरण');
  assert.equal(okRes.addedName, 'बदली धोरण');
  assert.deepEqual(okRes.sections, ['पदोन्नती', 'बदली धोरण']);
});

test('renameGrSection updates section list and cascades to matching orders', () => {
  const res = renameGrSection(
    ['पदोन्नती व सेवाशर्ती', 'भत्ते व वेतनश्रेणी'],
    sampleOrders,
    'पदोन्नती व सेवाशर्ती',
    'पदोन्नती नियम'
  );
  assert.equal(res.error, undefined);
  assert.deepEqual(res.sections, ['पदोन्नती नियम', 'भत्ते व वेतनश्रेणी']);
  assert.equal(res.orders[0].section, 'पदोन्नती नियम');
  assert.equal(res.orders[1].section, 'भत्ते व वेतनश्रेणी');
});

test('deleteGrSection removes section and clears section field on assigned orders', () => {
  const res = deleteGrSection(
    ['पदोन्नती व सेवाशर्ती', 'भत्ते व वेतनश्रेणी'],
    sampleOrders,
    'पदोन्नती व सेवाशर्ती'
  );
  assert.deepEqual(res.sections, ['भत्ते व वेतनश्रेणी']);
  assert.equal(res.orders[0].section, undefined);
  assert.equal(res.orders[1].section, 'भत्ते व वेतनश्रेणी');
});

test('reorderGrSections moves sections up and down safely', () => {
  assert.deepEqual(reorderGrSections(['अ', 'ब', 'क'], 1, 'up'), ['ब', 'अ', 'क']);
  assert.deepEqual(reorderGrSections(['अ', 'ब', 'क'], 1, 'down'), ['अ', 'क', 'ब']);
  assert.deepEqual(reorderGrSections(['अ', 'ब', 'क'], 0, 'up'), ['अ', 'ब', 'क']);
});

test('mergeEffectiveGrSections includes orphan sections present on orders', () => {
  const merged = mergeEffectiveGrSections(['भत्ते व वेतनश्रेणी'], sampleOrders);
  assert.deepEqual(merged, ['भत्ते व वेतनश्रेणी', 'पदोन्नती व सेवाशर्ती']);
});

test('computeGrSectionCounts and filterGovOrdersBySectionAndSearch work accurately', () => {
  const sections = ['पदोन्नती व सेवाशर्ती', 'भत्ते व वेतनश्रेणी', 'बदली धोरण'];
  const counts = computeGrSectionCounts(sections, sampleOrders);
  assert.equal(counts.total, 3);
  assert.equal(counts.uncategorized, 1);
  assert.equal(counts.bySection['पदोन्नती व सेवाशर्ती'], 1);
  assert.equal(counts.bySection['भत्ते व वेतनश्रेणी'], 1);
  assert.equal(counts.bySection['बदली धोरण'], 0);

  assert.equal(filterGovOrdersBySectionAndSearch(sampleOrders, ALL_GR_SECTION_KEY, '').length, 3);
  assert.equal(
    filterGovOrdersBySectionAndSearch(sampleOrders, 'पदोन्नती व सेवाशर्ती', '').map((o) => o.id).join(','),
    'go-1'
  );
  assert.equal(
    filterGovOrdersBySectionAndSearch(sampleOrders, UNCATEGORIZED_GR_SECTION_KEY, '').map((o) => o.id).join(','),
    'go-3'
  );
  assert.equal(
    filterGovOrdersBySectionAndSearch(sampleOrders, 'भत्ते व वेतनश्रेणी', 'प्रवास').length,
    1
  );
  assert.equal(
    filterGovOrdersBySectionAndSearch(sampleOrders, 'भत्ते व वेतनश्रेणी', 'पदोन्नती').length,
    0
  );
});

test('isSafeGovOrderUrl allows https/http/relative paths and blocks javascript/data URLs', () => {
  assert.equal(isSafeGovOrderUrl('https://drive.google.com/file/d/123'), true);
  assert.equal(isSafeGovOrderUrl('/uploads/gr/sample.pdf'), true);
  assert.equal(isSafeGovOrderUrl('javascript:alert(1)'), false);
  assert.equal(isSafeGovOrderUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeGovOrderUrl('//evil.com/x'), false);
});
