# site-tracking

Fixed conversion events for GA4 and PostHog, and A/B variants picked on the server
before the page renders. Zero runtime dependencies; runs in browsers, Node 18.17+ and
Vercel Edge.

- **`track(event, params)`** (browser) sends one event from a fixed table to GA4
  (`gtag`) and PostHog (`posthog-js`). An ad blocker or a broken vendor script never
  breaks the page.
- **`experiment(key, visitor)`** (server) returns `'control'` or `'test'` from a
  PostHog feature flag. Control is the default: no key, an error, a timeout or PostHog
  over its free quota all give `'control'`.
- **`trackServer(event, params, ids)`** (server) sends `sign_up` and `purchase` through
  the GA4 Measurement Protocol and PostHog capture, joined to the browser's visitor.
- **`templates/middleware.js`**, a Vercel Edge Middleware that assigns the variant for a
  static site.

## Install

Pin a tag:

```
npm install github:eriksjaastad/site-tracking#v0.1.0
```

## The events

GA4's own names are used where GA4 has one, so its reports recognise them. Every listed
param is required and no others are accepted.

| Event | When | Params |
|---|---|---|
| `cta_click` | a main call-to-action button is clicked | `cta` (a short fixed name), `page` |
| `form_start` | the first field of a sign-up or checkout form gets input | `form` |
| `form_step` | each later step of a multi-step form is reached | `form`, `step` (1, 2, ...) |
| `sign_up` | an account or list sign-up succeeds (sent by the server) | `method` |
| `begin_checkout` | checkout opens | `value`, `currency` |
| `purchase` | the payment provider confirms payment (sent by the server) | `transaction_id`, `value`, `currency` |
| `experiment_view` | a visitor is shown a variant (GA4 only; PostHog records its own exposure) | `experiment`, `variant` |

Text params are 1-100 characters, `step` an integer from 1, `value` a number of 0 or
more, `currency` an ISO 4217 code such as `USD`.

## Browser

Load GA4 (`gtag.js`) and `posthog-js` as usual, then:

```js
import { track, visitorIds } from 'site-tracking';

button.addEventListener('click', () => track('cta_click', { cta: 'hero_start', page: '/' }));
track('experiment_view', { experiment: 'landing-hero', variant: 'test' });

// Pass these through the sign-up form or checkout so server-sent events join this visitor.
const { clientId, distinctId } = visitorIds();
```

`track()` uses `window.gtag` and `window.posthog`, or the ones you pass as a third
argument (`{ gtag, posthog }`). It returns which vendors took the event, for example
`{ ga4: true, posthog: false }` when PostHog is blocked.

An invalid event (unknown name, missing, wrong or extra param) is **dropped and
reported with `console.error`, in every environment**. It is not thrown: params can come
from runtime data, and a bad value must not break a click handler. Watch the console in
development and in tests.

When the middleware below assigns variants, start PostHog with the same visitor id, so
the browser, the experiment and server-sent events are one person:

```js
const vid = document.cookie.match(/(?:^|;\s*)vid=([^;]+)/)?.[1];
posthog.init(POSTHOG_KEY, { api_host: 'https://us.i.posthog.com', bootstrap: { distinctID: vid } });
```

## Server

```js
import { experiment, trackServer } from 'site-tracking/server';

const variant = await experiment('landing-hero', visitorId, { apiKey: process.env.POSTHOG_KEY });

await trackServer('purchase', { transaction_id: 'pi_123', value: 19, currency: 'USD' },
  { clientId, distinctId },               // from visitorIds() in the browser
  {
    ga4: { measurementId: process.env.GA4_MEASUREMENT_ID, apiSecret: process.env.GA4_API_SECRET },
    posthog: { apiKey: process.env.POSTHOG_KEY },
  });
// -> { ga4: 'sent' | 'skipped' | 'failed', posthog: 'sent' | 'skipped' | 'failed' }
```

- `experiment()` asks PostHog's `/flags` endpoint (as a server runtime), which hashes the visitor id, so a
  visitor keeps their variant. Each request has a 1.5 s timeout (`timeoutMs`). When
  PostHog assigned the variant, it also sends the `$feature_flag_called` exposure the
  experiment counts; pass `waitUntil` so that send does not delay the page.
- `trackServer()` throws on an invalid event, since the caller wrote it. A vendor that is
  not configured or has no id for this visitor is `'skipped'`, and one that fails is
  `'failed'` with a `console.warn`: analytics never fails a sign-up or a payment webhook.
- Both default to PostHog US Cloud; pass `host` (in `opts`, or in `opts.posthog` for
  `trackServer`) for EU Cloud. Keys come from environment variables, never from code.

## Middleware for a static site

A static site has no server step before the page renders, so server-side assignment
needs Vercel Edge Middleware. Copy `templates/middleware.js` to the site's root as
`middleware.js` and `npm install @vercel/functions`. It:

1. sets a stable visitor-id cookie (`vid`, a random UUID, one year),
2. calls `experiment()` before the page renders,
3. rewrites `/` to the test page (`/index-test.html`) for `test`; `control` gets the
   normal page.

Each variant page sends its own `experiment_view`.

## Privacy

Params are short fixed names, numbers and ids, never personal data: no emails, names,
addresses or free text. Unlisted params are refused for this reason. The visitor id is a
random UUID. Say on the site's privacy page that PostHog records which pages and buttons
visitors use and which test version they saw.

## Development

```
npm test
```

Tests use `node:test` and never touch the network: `fetch` and the vendors are injected.

## License

MIT
