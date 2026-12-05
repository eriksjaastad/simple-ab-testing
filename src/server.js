// Server side: pick an experiment variant before the page renders, and send the
// events only the server knows happened (sign_up, purchase). Uses fetch only, so it
// runs in Node 18+, Vercel Edge and other web-standard runtimes.

import { problems } from './events.js';

export { EVENTS, problems } from './events.js';

export const POSTHOG_HOST = 'https://us.i.posthog.com';
const GA4_COLLECT = 'https://www.google-analytics.com/mp/collect';
const TIMEOUT_MS = 1500;
const SERVER_EVENTS = new Set(['sign_up', 'purchase']);

async function post(url, body, { fetch = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res;
}

/**
 * Return 'control' or 'test' for this visitor. PostHog hashes the visitor id, so the
 * answer is stable per visitor. Anything short of a clear answer is 'control': no key,
 * a timeout, an error, PostHog over its free quota, or a flag that is off or missing.
 * When PostHog did assign the variant, the exposure ($feature_flag_called) is sent so the
 * experiment counts this visitor; pass waitUntil (Vercel Edge: context.waitUntil) so that
 * send does not delay the page, otherwise it is awaited.
 * @param {string} key the PostHog feature flag key of the experiment
 * @param {string} visitor stable visitor id; the browser must use it as PostHog distinct_id
 * @param {{ apiKey?: string, host?: string, fetch?: typeof fetch, timeoutMs?: number,
 *   waitUntil?: (p: Promise<unknown>) => void }} [opts]
 * @returns {Promise<'control' | 'test'>}
 */
export async function experiment(key, visitor, opts = {}) {
  const { apiKey, host = POSTHOG_HOST } = opts;
  if (!apiKey || !key || !visitor) return 'control';
  let variant;
  try {
    const res = await post(`${host}/flags/?v=2`,
      { token: apiKey, distinct_id: visitor, evaluation_runtime: 'server' }, opts);
    const data = await res.json();
    if (data.quotaLimited?.includes('feature_flags')) return 'control';
    variant = data.flags?.[key]?.variant;
  } catch (err) {
    console.warn(`simple-ab-testing: experiment ${key} fell back to control`, err);
    return 'control';
  }
  if (variant !== 'control' && variant !== 'test') return 'control';
  const exposure = capture('$feature_flag_called', visitor,
    { $feature_flag: key, $feature_flag_response: variant }, opts);
  if (opts.waitUntil) opts.waitUntil(exposure);
  else await exposure;
  return variant;
}

// The same /batch/ request posthog-node sends, with one event in it.
async function capture(event, distinctId, properties, opts) {
  const { apiKey, host = POSTHOG_HOST } = opts;
  try {
    await post(`${host}/batch/`,
      { api_key: apiKey, batch: [{ event, distinct_id: distinctId, properties }] }, opts);
    return 'sent';
  } catch (err) {
    console.warn(`simple-ab-testing: PostHog ${event} failed`, err);
    return 'failed';
  }
}

/**
 * Send sign_up or purchase from the server, joined to the browser's visitor by the ids
 * it passed through the form or checkout (see visitorIds() in the browser export).
 * An invalid event throws: the caller wrote it. A vendor that is not configured, has no
 * id for this visitor, or fails is reported per vendor and never throws, so analytics
 * cannot fail a sign-up or a payment webhook.
 * @param {'sign_up' | 'purchase'} event
 * @param {object} params
 * @param {{ clientId?: string, distinctId?: string }} ids
 * @param {{ ga4?: { measurementId: string, apiSecret: string },
 *   posthog?: { apiKey: string, host?: string }, fetch?: typeof fetch, timeoutMs?: number }} [opts]
 * @returns {Promise<{ ga4: Status, posthog: Status }>} Status is 'sent' | 'skipped' | 'failed'
 */
export async function trackServer(event, params, ids = {}, opts = {}) {
  if (!SERVER_EVENTS.has(event)) throw new TypeError(`simple-ab-testing: ${event} is not a server event`);
  const found = problems(event, params);
  if (found.length) throw new TypeError(`simple-ab-testing: ${found.join('; ')}`);
  const { ga4, posthog } = opts;
  const ga4Send = async () => {
    if (!ga4?.measurementId || !ga4?.apiSecret || !ids.clientId) return 'skipped';
    const query = new URLSearchParams({ measurement_id: ga4.measurementId, api_secret: ga4.apiSecret });
    try {
      await post(`${GA4_COLLECT}?${query}`,
        { client_id: ids.clientId, events: [{ name: event, params: { ...params } }] }, opts);
      return 'sent';
    } catch (err) {
      console.warn(`simple-ab-testing: GA4 ${event} failed`, err);
      return 'failed';
    }
  };
  const posthogSend = async () => {
    if (!posthog?.apiKey || !ids.distinctId) return 'skipped';
    return capture(event, ids.distinctId, { ...params }, { ...opts, ...posthog });
  };
  const [ga4Status, posthogStatus] = await Promise.all([ga4Send(), posthogSend()]);
  return { ga4: ga4Status, posthog: posthogStatus };
}
