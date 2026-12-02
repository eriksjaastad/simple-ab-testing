import { test } from 'node:test';
import assert from 'node:assert/strict';
import { experiment, trackServer, POSTHOG_HOST } from '../src/server.js';

function fakeFetch(reply) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body), signal: init.signal });
    return reply(url, calls.length);
  };
  return { fetch, calls };
}
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const flags = (variant) => json({ flags: { 'landing-hero': { key: 'landing-hero', enabled: true, variant } } });
const quiet = (t) => t.mock.method(console, 'warn', () => {});

test('experiment returns the PostHog variant and sends the exposure', async () => {
  const { fetch, calls } = fakeFetch((url) => (url.includes('/flags') ? flags('test') : json({})));
  assert.equal(await experiment('landing-hero', 'v1', { apiKey: 'phc_x', fetch }), 'test');
  assert.equal(calls[0].url, `${POSTHOG_HOST}/flags/?v=2`);
  assert.deepEqual(calls[0].body, { token: 'phc_x', distinct_id: 'v1', evaluation_runtime: 'server' });
  assert.ok(calls[0].signal instanceof AbortSignal);
  assert.equal(calls[1].url, `${POSTHOG_HOST}/batch/`);
  assert.deepEqual(calls[1].body, { api_key: 'phc_x', batch: [{ event: '$feature_flag_called', distinct_id: 'v1',
    properties: { $feature_flag: 'landing-hero', $feature_flag_response: 'test' } }] });
});

test('experiment hands the exposure to waitUntil instead of awaiting it', async () => {
  const { fetch } = fakeFetch((url) => (url.includes('/flags') ? flags('control') : json({})));
  const handed = [];
  assert.equal(await experiment('landing-hero', 'v1', { apiKey: 'k', fetch, waitUntil: (p) => handed.push(p) }), 'control');
  assert.equal(handed.length, 1);
  assert.equal(await handed[0], 'sent');
});

test('experiment falls back to control on every failure, without an exposure', async (t) => {
  quiet(t);
  const cases = {
    'no key': [undefined, () => flags('test')],
    'HTTP 500': ['k', () => json({}, 500)],
    'network error': ['k', () => { throw new TypeError('fetch failed'); }],
    'bad JSON': ['k', () => new Response('not json')],
    'over quota': ['k', () => json({ flags: { 'landing-hero': { variant: 'test' } }, quotaLimited: ['feature_flags'] })],
    'flag missing': ['k', () => json({ flags: {} })],
    'flag off': ['k', () => json({ flags: { 'landing-hero': { enabled: false } } })],
    'unknown variant': ['k', () => flags('test-2')],
  };
  for (const [name, [apiKey, reply]] of Object.entries(cases)) {
    const { fetch, calls } = fakeFetch(reply);
    assert.equal(await experiment('landing-hero', 'v1', { apiKey, fetch }), 'control', name);
    assert.ok(calls.length <= 1, `${name}: no exposure sent`);
  }
});

test('experiment falls back to control on a timeout', async (t) => {
  quiet(t);
  const fetch = (url, init) => new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)));
  const started = Date.now();
  assert.equal(await experiment('landing-hero', 'v1', { apiKey: 'k', fetch, timeoutMs: 20 }), 'control');
  assert.ok(Date.now() - started < 1000);
});

const GA4 = { measurementId: 'G-TEST', apiSecret: 'secret' };

test('trackServer sends purchase to GA4 and PostHog with the visitor ids', async () => {
  const { fetch, calls } = fakeFetch(() => new Response(null, { status: 204 }));
  const params = { transaction_id: 'pi_1', value: 19, currency: 'USD' };
  const result = await trackServer('purchase', params, { clientId: '1.2', distinctId: 'v1' },
    { ga4: GA4, posthog: { apiKey: 'phc_x' }, fetch });
  assert.deepEqual(result, { ga4: 'sent', posthog: 'sent' });
  const ga = calls.find((c) => c.url.startsWith('https://www.google-analytics.com/mp/collect?'));
  assert.equal(new URL(ga.url).searchParams.get('measurement_id'), 'G-TEST');
  assert.deepEqual(ga.body, { client_id: '1.2', events: [{ name: 'purchase', params }] });
  const ph = calls.find((c) => c.url === `${POSTHOG_HOST}/batch/`);
  assert.deepEqual(ph.body, { api_key: 'phc_x', batch: [{ event: 'purchase', distinct_id: 'v1', properties: params }] });
});

test('trackServer skips a vendor with no config or no id, and reports a failure', async (t) => {
  quiet(t);
  const { fetch, calls } = fakeFetch(() => json({}, 503));
  const ids = { distinctId: 'v1' };
  assert.deepEqual(await trackServer('sign_up', { method: 'email' }, ids, { ga4: GA4, posthog: { apiKey: 'k' }, fetch }),
    { ga4: 'skipped', posthog: 'failed' });
  assert.deepEqual(await trackServer('sign_up', { method: 'email' }, { clientId: '1.2' }, { fetch }),
    { ga4: 'skipped', posthog: 'skipped' });
  assert.equal(calls.length, 1);
});

test('trackServer throws on a browser event or invalid params', async () => {
  await assert.rejects(trackServer('cta_click', { cta: 'a', page: '/' }, {}), /not a server event/);
  await assert.rejects(trackServer('sign_up', { method: 'email', email: 'a@example.com' }, {}), /unknown param/);
});
