import { test } from 'node:test';
import assert from 'node:assert/strict';
import { track, visitorIds } from '../src/browser.js';

function vendors() {
  const calls = [];
  return {
    calls,
    gtag: (...args) => calls.push(['ga4', ...args]),
    posthog: { capture(event, props) { calls.push(['posthog', event, props, this === undefined]); } },
  };
}

function quiet(t) {
  const logged = [];
  t.mock.method(console, 'error', (...a) => logged.push(a.join(' ')));
  t.mock.method(console, 'warn', (...a) => logged.push(a.join(' ')));
  return logged;
}

test('a valid event goes to GA4 and PostHog with posthog as this', () => {
  const v = vendors();
  assert.deepEqual(track('cta_click', { cta: 'hero', page: '/' }, v), { ga4: true, posthog: true });
  assert.deepEqual(v.calls, [
    ['ga4', 'event', 'cta_click', { cta: 'hero', page: '/' }],
    ['posthog', 'cta_click', { cta: 'hero', page: '/' }, false],
  ]);
});

test('experiment_view goes to GA4 only', () => {
  const v = vendors();
  assert.deepEqual(track('experiment_view', { experiment: 'x', variant: 'test' }, v), { ga4: true, posthog: false });
  assert.equal(v.calls.length, 1);
});

test('an invalid event is dropped with console.error, never thrown', (t) => {
  const logged = quiet(t);
  const v = vendors();
  assert.deepEqual(track('signup', { method: 'email' }, v), { ga4: false, posthog: false });
  assert.deepEqual(track('sign_up', { method: 'email', email: 'a@example.com' }, v), { ga4: false, posthog: false });
  assert.equal(v.calls.length, 0);
  assert.equal(logged.length, 2);
});

test('blocked or broken vendors never throw', (t) => {
  const logged = quiet(t);
  assert.deepEqual(track('form_start', { form: 'signup' }, {}), { ga4: false, posthog: false });
  const broken = { gtag: () => { throw new Error('blocked'); }, posthog: { capture: () => { throw new Error('x'); } } };
  assert.deepEqual(track('form_start', { form: 'signup' }, broken), { ga4: false, posthog: false });
  assert.deepEqual(track('form_start', { form: 'signup' }, { posthog: {} }), { ga4: false, posthog: false });
  assert.equal(logged.length, 2);
});

test('falls back to window.gtag and window.posthog', (t) => {
  const v = vendors();
  globalThis.gtag = v.gtag;
  globalThis.posthog = v.posthog;
  t.after(() => { delete globalThis.gtag; delete globalThis.posthog; });
  assert.deepEqual(track('form_start', { form: 'signup' }), { ga4: true, posthog: true });
});

test('visitorIds reads the _ga cookie and the PostHog distinct id', () => {
  const posthog = { capture() {}, get_distinct_id: () => 'ph-1' };
  assert.deepEqual(visitorIds({ cookie: 'a=1; _ga=GA1.1.123456.1700000000; b=2', posthog }),
    { clientId: '123456.1700000000', distinctId: 'ph-1' });
  assert.deepEqual(visitorIds({ cookie: '_gat=1; x_ga=GA1.1.9.9', posthog: {} }), { clientId: undefined, distinctId: undefined });
});
