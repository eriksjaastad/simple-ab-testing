// Vercel Edge Middleware for a static site: assign the experiment variant on the
// server, before the page renders, so visitors never see the page switch.
// Copy to the site's root as middleware.js, then `npm install @vercel/functions`.
// A fully static site has no server of its own; this middleware is that server step.

import { next, rewrite, waitUntil } from '@vercel/functions';
import { experiment } from '@eriksjaastad/simple-ab-testing/server';

export const config = { matcher: ['/'] }; // the page under test

const EXPERIMENT = 'landing-hero'; // the PostHog feature flag key
const TEST_PAGE = '/index-test.html'; // the test variant; control is the normal page
const POSTHOG_HOST = 'https://us.i.posthog.com'; // EU Cloud: 'https://eu.i.posthog.com'
const COOKIE = 'vid';
const YEAR = 60 * 60 * 24 * 365;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function readVisitor(request) {
  const match = /(?:^|;\s*)vid=([^;]+)/.exec(request.headers.get('cookie') ?? '');
  return match && UUID.test(match[1]) ? match[1] : null;
}

export default async function middleware(request) {
  const known = readVisitor(request);
  const visitor = known ?? crypto.randomUUID();
  const variant = await experiment(EXPERIMENT, visitor, {
    apiKey: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    host: POSTHOG_HOST,
    waitUntil,
  });
  // Not HttpOnly: the page passes this id to posthog.init as bootstrap.distinctID.
  const headers = known ? {} : {
    'set-cookie': `${COOKIE}=${visitor}; Path=/; Max-Age=${YEAR}; SameSite=Lax; Secure`,
  };
  return variant === 'test'
    ? rewrite(new URL(TEST_PAGE, request.url), { headers })
    : next({ headers });
}
