import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EVENTS, problems } from '../src/events.js';

const GOOD = {
  cta_click: { cta: 'hero_start', page: '/' },
  form_start: { form: 'signup' },
  form_step: { form: 'signup', step: 2 },
  sign_up: { method: 'email' },
  begin_checkout: { value: 19, currency: 'USD' },
  purchase: { transaction_id: 'pi_123', value: 19.5, currency: 'USD' },
  experiment_view: { experiment: 'landing-hero', variant: 'test' },
};

test('every event in the table has a valid example and accepts it', () => {
  assert.deepEqual(Object.keys(GOOD).sort(), Object.keys(EVENTS).sort());
  for (const [event, params] of Object.entries(GOOD)) assert.deepEqual(problems(event, params), [], event);
});

test('unknown events and inherited names are refused', () => {
  assert.match(problems('page_view', {})[0], /unknown event/);
  assert.match(problems('toString', {})[0], /unknown event/);
});

test('a missing, wrong-typed or extra param is refused', () => {
  assert.equal(problems('form_step', { form: 'signup' }).length, 1);
  assert.equal(problems('form_step', { form: 'signup', step: 0 }).length, 1);
  assert.equal(problems('form_step', { form: 'signup', step: 1.5 }).length, 1);
  assert.equal(problems('begin_checkout', { value: Number.NaN, currency: 'USD' }).length, 1);
  assert.equal(problems('begin_checkout', { value: -1, currency: 'USD' }).length, 1);
  assert.equal(problems('purchase', { transaction_id: 't', value: 1, currency: 'usd' }).length, 1);
  assert.equal(problems('sign_up', { method: '' }).length, 1);
  assert.match(problems('sign_up', { method: 'email', email: 'a@example.com' })[0], /unknown param email/);
  assert.match(problems('sign_up', null)[0], /must be an object/);
});
