import test from 'node:test';
import assert from 'node:assert/strict';
import { MAIN_NAV_PAGES, getAdjacentPages } from './pageNavigation';

test('MAIN_NAV_PAGES contains all 12 main public pages in exact order', () => {
  assert.equal(MAIN_NAV_PAGES.length, 12);
  assert.equal(MAIN_NAV_PAGES[0].id, 'home');
  assert.equal(MAIN_NAV_PAGES[0].label, 'मुख्यपृष्ठ');
  assert.equal(MAIN_NAV_PAGES[11].id, 'contact');
  assert.equal(MAIN_NAV_PAGES[11].label, 'संपर्क');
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
  assert.equal(fromObjectives.next.id, 'leadership');
});

test('getAdjacentPages handles auxiliary public pages (founder_profile and privacy)', () => {
  const fromFounder = getAdjacentPages('founder_profile');
  assert.equal(fromFounder.prev.id, 'home');
  assert.equal(fromFounder.next.id, 'about');

  const fromPrivacy = getAdjacentPages('privacy');
  assert.equal(fromPrivacy.prev.id, 'contact');
  assert.equal(fromPrivacy.next.id, 'home');
});
