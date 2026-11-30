import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyQuickPinStore,
  enrollTrustedPresidentDevice,
  checkTrustedDeviceStatus,
  verifyTrustedDeviceQuickPin,
  revokeTrustedDevices,
  invalidateAllDevicesOnPasswordChange,
  sanitizeDevicesForClient,
  QUICK_PIN_MAX_ATTEMPTS,
} from './presidentQuickPin';

test('enrolls trusted device with scrypt hashed secret and 4-digit PIN (including Marathi digits)', () => {
  const initial = createEmptyQuickPinStore();
  const enrolled = enrollTrustedPresidentDevice(initial, {
    pin: '४८२९',
    deviceLabel: 'राज्याध्यक्ष Android मोबाईल',
  });

  assert.ok(enrolled.deviceId.length >= 16);
  assert.ok(enrolled.deviceSecret.length >= 32);
  assert.equal(enrolled.nextStore.devices.length, 1);

  const rec = enrolled.nextStore.devices[0];
  assert.ok(rec.secretHash.startsWith('scrypt$'));
  assert.ok(rec.pinHash.startsWith('scrypt$'));
  assert.notEqual(rec.pinHash, '4829');
  assert.notEqual(rec.secretHash, enrolled.deviceSecret);

  const statusOk = checkTrustedDeviceStatus(
    enrolled.nextStore,
    enrolled.deviceId,
    enrolled.deviceSecret
  );
  assert.equal(statusOk.eligible, true);
  assert.equal(statusOk.locked, false);

  const statusBadSecret = checkTrustedDeviceStatus(
    enrolled.nextStore,
    enrolled.deviceId,
    'tampered-secret'
  );
  assert.equal(statusBadSecret.eligible, false);
  assert.equal(statusBadSecret.shouldClearLocal, true);
});

test('verifies valid PIN, locks after 5 consecutive failures for 15 minutes, and resets on success', () => {
  const initial = createEmptyQuickPinStore();
  const enrolled = enrollTrustedPresidentDevice(initial, { pin: '2580' });
  let store = enrolled.nextStore;
  const baseTime = Date.parse('2026-11-29T10:00:00.000Z');

  // 4 wrong attempts -> remainingAttempts counts down 4, 3, 2, 1
  for (let i = 1; i <= QUICK_PIN_MAX_ATTEMPTS - 1; i++) {
    const res = verifyTrustedDeviceQuickPin(store, {
      deviceId: enrolled.deviceId,
      deviceSecret: enrolled.deviceSecret,
      pin: '1111',
      nowMs: baseTime + i * 1000,
    });
    assert.equal(res.outcome, 'wrong_pin');
    if (res.outcome === 'wrong_pin') {
      assert.equal(res.remainingAttempts, QUICK_PIN_MAX_ATTEMPTS - i);
    }
    store = res.nextStore;
  }

  // 5th wrong attempt -> triggers 15-minute lockout
  const fifth = verifyTrustedDeviceQuickPin(store, {
    deviceId: enrolled.deviceId,
    deviceSecret: enrolled.deviceSecret,
    pin: '1111',
    nowMs: baseTime + 10_000,
  });
  assert.equal(fifth.outcome, 'locked');
  store = fifth.nextStore;

  // Even correct PIN is rejected while locked
  const duringLock = verifyTrustedDeviceQuickPin(store, {
    deviceId: enrolled.deviceId,
    deviceSecret: enrolled.deviceSecret,
    pin: '2580',
    nowMs: baseTime + 5 * 60 * 1000,
  });
  assert.equal(duringLock.outcome, 'locked');

  // After 16 minutes, correct PIN succeeds
  const afterLock = verifyTrustedDeviceQuickPin(store, {
    deviceId: enrolled.deviceId,
    deviceSecret: enrolled.deviceSecret,
    pin: '2580',
    nowMs: baseTime + 16 * 60 * 1000,
  });
  assert.equal(afterLock.outcome, 'success');
});

test('revoking device or changing president password immediately invalidates enrolled devices', () => {
  const initial = createEmptyQuickPinStore();
  const dev1 = enrollTrustedPresidentDevice(initial, { pin: '1234', deviceLabel: 'Phone 1' });
  const dev2 = enrollTrustedPresidentDevice(dev1.nextStore, { pin: '5678', deviceLabel: 'Phone 2' });

  assert.equal(sanitizeDevicesForClient(dev2.nextStore).length, 2);

  // Revoke only Phone 1
  const afterSingleRevoke = revokeTrustedDevices(dev2.nextStore, { deviceId: dev1.deviceId });
  assert.equal(afterSingleRevoke.revokedCount, 1);
  assert.equal(sanitizeDevicesForClient(afterSingleRevoke.nextStore).length, 1);

  const checkDev1 = checkTrustedDeviceStatus(
    afterSingleRevoke.nextStore,
    dev1.deviceId,
    dev1.deviceSecret
  );
  assert.equal(checkDev1.eligible, false);
  assert.equal(checkDev1.shouldClearLocal, true);

  // Password change invalidates Phone 2 automatically
  const afterPassChange = invalidateAllDevicesOnPasswordChange(afterSingleRevoke.nextStore);
  assert.equal(sanitizeDevicesForClient(afterPassChange).length, 0);
  const checkDev2 = checkTrustedDeviceStatus(afterPassChange, dev2.deviceId, dev2.deviceSecret);
  assert.equal(checkDev2.eligible, false);
  assert.equal(checkDev2.shouldClearLocal, true);
});
