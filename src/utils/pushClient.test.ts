import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldAutoSyncPushPermission } from './pushClient';

test('shouldAutoSyncPushPermission only returns true when permission is granted', () => {
  assert.equal(shouldAutoSyncPushPermission('granted'), true);
  assert.equal(shouldAutoSyncPushPermission('default'), false);
  assert.equal(shouldAutoSyncPushPermission('denied'), false);
  assert.equal(shouldAutoSyncPushPermission('unsupported'), false);
});
