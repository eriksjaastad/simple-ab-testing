// Browser side: send the fixed events to GA4 and PostHog. An ad blocker or a
// broken vendor script must never break the page, so nothing here throws.

import { problems } from './events.js';

export { EVENTS, problems } from './events.js';

/** experiment_view goes to GA4 only: PostHog records its own exposure. */
const GA4_ONLY = new Set(['experiment_view']);

function send(name, fn) {
  if (typeof fn !== 'function') return false;
  try {
    fn();
    return true;
  } catch (err) {
    console.warn(`simple-ab-testing: ${name} failed`, err);
    return false;
  }
}

/**
 * Send one event. Returns which vendors took it, e.g. { ga4: true, posthog: false }.
 * An invalid event is dropped and reported with console.error, in every environment:
 * its params can come from runtime data, and a bad value must not break a click handler.
 * @param {string} event
 * @param {object} params
 * @param {{ gtag?: Function, posthog?: { capture: Function } }} [vendors] defaults to window.gtag / window.posthog
 */
export function track(event, params, vendors = {}) {
  const found = problems(event, params);
  if (found.length) {
    console.error(`simple-ab-testing: dropped ${found.join('; ')}`);
    return { ga4: false, posthog: false };
  }
  const gtag = vendors.gtag ?? globalThis.gtag;
  const posthog = vendors.posthog ?? globalThis.posthog;
  const capture = posthog?.capture;
  return {
    ga4: send('gtag', typeof gtag === 'function' && (() => gtag('event', event, { ...params }))),
    posthog: !GA4_ONLY.has(event)
      && send('posthog', typeof capture === 'function' && (() => capture.call(posthog, event, { ...params }))),
  };
}

/**
 * The ids a form or checkout carries to the server, so server-sent events join this visitor.
 * clientId comes from GA4's _ga cookie (GA1.1.<id>.<time> -> "<id>.<time>"); either is
 * undefined when its vendor is blocked or not loaded yet.
 */
export function visitorIds(vendors = {}) {
  const posthog = vendors.posthog ?? globalThis.posthog;
  const cookie = vendors.cookie ?? globalThis.document?.cookie ?? '';
  const ga = /(?:^|;\s*)_ga=GA\d+\.\d+\.(\d+\.\d+)(?:;|$)/.exec(cookie);
  let distinctId;
  try {
    distinctId = posthog?.get_distinct_id?.() || undefined;
  } catch (err) {
    console.warn('simple-ab-testing: posthog.get_distinct_id failed', err);
  }
  return { clientId: ga?.[1], distinctId };
}
