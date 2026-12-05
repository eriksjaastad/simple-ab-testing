import { test } from 'node:test';
import assert from 'node:assert/strict';

// Sites import the package by its scoped name; resolve it the same way (package self-reference).
test('both documented entry points load by the scoped package name', async () => {
  const browser = await import('@eriksjaastad/simple-ab-testing');
  const server = await import('@eriksjaastad/simple-ab-testing/server');
  assert.equal(typeof browser.track, 'function');
  assert.equal(typeof browser.visitorIds, 'function');
  assert.equal(typeof server.experiment, 'function');
  assert.equal(typeof server.trackServer, 'function');
});
