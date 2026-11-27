import assert from 'node:assert/strict';
import test from 'node:test';
import { SLIMEVR_TRACKER_BONE, mapVmcBoneName, slimevrEulerDegYxzToQuat } from './osc';

const approx = (actual: number, expected: number, epsilon = 1e-6) => {
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);
};

test('SlimeVR tracker IDs map to stable VRM bones', () => {
  assert.equal(SLIMEVR_TRACKER_BONE[1], 'Hips');
  assert.equal(SLIMEVR_TRACKER_BONE[7], 'LeftUpperArm');
  assert.equal(SLIMEVR_TRACKER_BONE[8], 'RightUpperArm');
});

test('SlimeVR neutral Euler becomes identity quaternion', () => {
  const q = slimevrEulerDegYxzToQuat(0, 0, 0);
  approx(q[0], 0);
  approx(q[1], 0);
  approx(q[2], 0);
  approx(q[3], 1);
});

test('SlimeVR yaw sign is inverted back to server quaternion', () => {
  const q = slimevrEulerDegYxzToQuat(0, -90, 0);
  approx(q[0], 0);
  approx(q[1], Math.SQRT1_2);
  approx(q[2], 0);
  approx(q[3], Math.SQRT1_2);
});

test('VMC MMD bone aliases map to VRM humanoid names', () => {
  assert.equal(mapVmcBoneName('J_Bip_C_Hips'), 'Hips');
  assert.equal(mapVmcBoneName('J_Bip_L_UpperArm'), 'LeftUpperArm');
  assert.equal(mapVmcBoneName('Head'), 'Head');
});
