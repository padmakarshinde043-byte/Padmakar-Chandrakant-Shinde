import test from 'node:test';
import assert from 'node:assert/strict';
import { MAIN_NAV_PAGES, getAdjacentPages } from './pageNavigation';

test('MAIN_NAV_PAGES contains all 13 main public pages in exact order with संस्थापक after आमच्याबद्दल', () => {
  assert.equal(MAIN_NAV_PAGES.length, 13);
  assert.equal(MAIN_NAV_PAGES[0].id, 'home');
  assert.equal(MAIN_NAV_PAGES[0].label, 'मुख्यपृष्ठ');
  assert.equal(MAIN_NAV_PAGES[1].id, 'about');
  assert.equal(MAIN_NAV_PAGES[1].label, 'आमच्याबद्दल');
  assert.equal(MAIN_NAV_PAGES[2].id, 'founder_profile');
  assert.equal(MAIN_NAV_PAGES[2].label, 'संस्थापक');
  assert.equal(MAIN_NAV_PAGES[3].id, 'leadership');
  assert.equal(MAIN_NAV_PAGES[12].id, 'contact');
  assert.equal(MAIN_NAV_PAGES[12].label, 'संपर्क');
});

test('getAdjacentPages wraps cleanly at first and last pages', () => {
  const fromHome = getAdjacentPages('home');
  assert.equal(fromHome.prev.id, 'contact');
  assert.equal(fromHome.prev.label, 'संपर्क');
  assert.equal(fromHome.next.id, 'about');
  assert.equal(fromHome.next.label, 'आमच्याबद्दल');

  const fromContact = getAdjacentPages('contact');
  assert.equal(fromContact.prev.id, 'membership');
  assert.equal(fromContact.prev.label, 'सदस्यत्व नोंदणी');
  assert.equal(fromContact.next.id, 'home');
  assert.equal(fromContact.next.label, 'मुख्यपृष्ठ');
});

test('getAdjacentPages returns exact sequential neighbors for middle pages and objectives alias', () => {
  const fromNews = getAdjacentPages('news');
  assert.equal(fromNews.prev.id, 'advisory');
  assert.equal(fromNews.next.id, 'circulars');
  assert.equal(fromNews.next.label, 'शासन निर्णय व परिपत्रके');

  const fromObjectives = getAdjacentPages('objectives');
  assert.equal(fromObjectives.prev.id, 'home');
  assert.equal(fromObjectives.next.id, 'founder_profile');
  assert.equal(fromObjectives.next.label, 'संस्थापक');
});

test('getAdjacentPages places founder_profile between about and leadership, and handles privacy', () => {
  const fromFounder = getAdjacentPages('founder_profile');
  assert.equal(fromFounder.prev.id, 'about');
  assert.equal(fromFounder.prev.label, 'आमच्याबद्दल');
  assert.equal(fromFounder.next.id, 'leadership');
  assert.equal(fromFounder.next.label, 'राज्य नेतृत्व');

  const fromPrivacy = getAdjacentPages('privacy');
  assert.equal(fromPrivacy.prev.id, 'contact');
  assert.equal(fromPrivacy.next.id, 'home');
});
