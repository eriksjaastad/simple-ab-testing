# site-tracking

A small, dependency-free way to send the same handful of conversion events to GA4 and
PostHog from every site you run, and to pick an A/B variant on the server before the
page renders, with `control` as the safe answer whenever anything goes wrong.

It runs in browsers, Node 18.17+ and Vercel Edge. It has zero runtime dependencies, ships
plain ES modules with hand-written TypeScript types, and needs no build step.

## What it does

- **A fixed event table** (`src/events.js`). Seven events, each with a fixed set of
  params. Browser and server share the one table, so neither can send a name or param the
  other would reject. Unlisted params are refused.
- **`track(event, params)`** (browser) sends one event to GA4 (`gtag`) and PostHog
  (`posthog-js`). It never throws: an ad blocker, a missing vendor script or a bad value
  must not break the page.
- **`visitorIds()`** (browser) returns the GA4 client id and PostHog distinct id, for the
  page to pass to the server so server-sent events join the same visitor.
- **`trackServer(event, params, ids, opts)`** (server) sends `sign_up` and `purchase`
  through the GA4 Measurement Protocol and PostHog's capture API.
- **`experiment(key, visitor, opts)`** (server) returns `'control'` or `'test'` from a
  PostHog feature flag. `control` is the default: no key, an error, a timeout, PostHog
  over its free quota, or a flag that is off, missing or has another variant all give
  `'control'`, and only a real PostHog assignment sends an exposure.
- **`templates/middleware.js`**, a Vercel Edge Middleware you copy into a static site so
  it gets a server step that assigns the variant before the page renders.

## Requirements

- Node 18.17 or later (or any runtime with `fetch` and `AbortSignal.timeout`, such as
  Vercel Edge). ES modules only; there is no CommonJS build.
- In the browser, a bundler that resolves bare imports (`import ... from '@eriksjaastad/site-tracking'`).
- GA4: the `gtag.js` snippet in the page; for server events, a Measurement ID and a
  Measurement Protocol API secret.
- PostHog: `posthog-js` in the page and a project API key. US Cloud is the default; EU
  Cloud works by passing `host`.
- For the middleware template: a site hosted on Vercel and `@vercel/functions`.

## Install

The package is not on npm. Install it from GitHub, pinned to a version tag:

```
npm install github:eriksjaastad/site-tracking#v0.2.0
```

Every change a caller could notice ships as a new tag, and a tag is never moved, so a
pinned install does not change under you.

## Quick start

### Browser

Load GA4 (`gtag.js`) and `posthog-js` as usual, then:

```js
import { track, visitorIds } from '@eriksjaastad/site-tracking';

button.addEventListener('click', () => track('cta_click', { cta: 'hero_start', page: '/' }));

// Pass these through the sign-up form or checkout so server-sent events join this visitor.
const { clientId, distinctId } = visitorIds();
```

`track()` returns which vendors took the event, for example `{ ga4: true, posthog: false }`
when PostHog is blocked.

### Server

```js
import { experiment, trackServer } from '@eriksjaastad/site-tracking/server';

const variant = await experiment('landing-hero', visitorId, { apiKey: process.env.POSTHOG_KEY });

const result = await trackServer('purchase',
  { transaction_id: 'pi_123', value: 19, currency: 'USD' },
  { clientId, distinctId },               // from visitorIds() in the browser
  {
    ga4: { measurementId: process.env.GA4_MEASUREMENT_ID, apiSecret: process.env.GA4_API_SECRET },
    posthog: { apiKey: process.env.POSTHOG_KEY },
  });
// result: { ga4: 'sent' | 'skipped' | 'failed', posthog: 'sent' | 'skipped' | 'failed' }
```

The environment variable names above are only an example: the package itself reads no
environment variables. You pass keys in; keep them in your host's environment, not in code.

## Configuration

### `track(event, params, vendors?)` and `visitorIds(vendors?)`

| Option | Default | Meaning |
|---|---|---|
| `vendors.gtag` | `window.gtag` | The GA4 `gtag` function. |
| `vendors.posthog` | `window.posthog` | A PostHog client with `capture()` (and `get_distinct_id()` for `visitorIds`). |
| `vendors.cookie` | `document.cookie` | Cookie string `visitorIds()` reads GA4's `_ga` cookie from. |

`experiment_view` goes to GA4 only, because PostHog records its own exposure.

An invalid event (unknown name, or a missing, wrong or extra param) is **dropped and
reported with `console.error`, in every environment**. It is not thrown: params can come
from runtime data, and a bad value must not break a click handler. Watch the console in
development and in tests.

`visitorIds()` returns `clientId` from the `_ga` cookie (`GA1.1.<id>.<time>` gives
`"<id>.<time>"`) and `distinctId` from `posthog.get_distinct_id()`. Either is `undefined`
when its vendor is blocked or not loaded yet.

### `experiment(key, visitor, opts?)`

| Option | Default | Meaning |
|---|---|---|
| `key` | (required) | The PostHog feature flag key of the experiment. |
| `visitor` | (required) | A stable visitor id. The browser must use the same id as its PostHog distinct id. |
| `opts.apiKey` | none | PostHog project API key. Without it the answer is `'control'` and nothing is sent. |
| `opts.host` | `https://us.i.posthog.com` | PostHog host; pass `https://eu.i.posthog.com` for EU Cloud. |
| `opts.timeoutMs` | `1500` | Timeout for each request, in milliseconds. |
| `opts.waitUntil` | none | A function that keeps a promise alive after the response (Vercel: `waitUntil`). The exposure is handed to it instead of awaited, so it does not delay the page. |
| `opts.fetch` | `globalThis.fetch` | The `fetch` to use (tests inject one). |

`experiment()` asks PostHog's `/flags` endpoint as a server runtime. PostHog hashes the
visitor id, so a visitor keeps their variant. When PostHog assigned `control` or `test`,
it then sends the `$feature_flag_called` exposure the experiment counts.

### `trackServer(event, params, ids, opts?)`

| Option | Default | Meaning |
|---|---|---|
| `event` | (required) | `'sign_up'` or `'purchase'`; any other event throws. |
| `ids.clientId` | none | GA4 client id from `visitorIds()`. Without it GA4 is `'skipped'`. |
| `ids.distinctId` | none | PostHog distinct id from `visitorIds()`. Without it PostHog is `'skipped'`. |
| `opts.ga4` | none | `{ measurementId, apiSecret }`. Without both, GA4 is `'skipped'`. |
| `opts.posthog` | none | `{ apiKey, host? }`. Without `apiKey`, PostHog is `'skipped'`; `host` defaults to US Cloud. |
| `opts.timeoutMs` | `1500` | Timeout for each request, in milliseconds. |
| `opts.fetch` | `globalThis.fetch` | The `fetch` to use. |

`trackServer()` throws a `TypeError` on an invalid event, since the caller wrote it. A
vendor that fails is `'failed'` with a `console.warn`, and is never thrown: analytics must
not fail a sign-up or a payment webhook.

### The middleware template

Copy `templates/middleware.js` to the site's root as `middleware.js`, then
`npm install @vercel/functions`. It:

1. sets a stable visitor-id cookie (`vid`, a random UUID, one year, `SameSite=Lax; Secure`,
   not `HttpOnly` so the page can read it),
2. calls `experiment()` before the page renders, with the PostHog key from the
   `NEXT_PUBLIC_POSTHOG_KEY` environment variable,
3. rewrites `/` to `/index-test.html` for `test`; `control` gets the normal page.

Edit the constants at the top of the file for your site: `matcher` (the page under test),
`EXPERIMENT` (the flag key, `landing-hero` in the template) and `TEST_PAGE`. Each variant
page sends its own `experiment_view`.

Start PostHog in the browser with the same visitor id, so the browser, the experiment and
server-sent events are one person:

```js
const vid = document.cookie.match(/(?:^|;\s*)vid=([^;]+)/)?.[1];
posthog.init(POSTHOG_KEY, { api_host: 'https://us.i.posthog.com', bootstrap: { distinctID: vid } });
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
| `experiment_view` | a visitor is shown a variant (GA4 only) | `experiment`, `variant` |

Text params are 1-100 characters, `step` an integer from 1, `value` a finite number of 0
or more, and `currency` three capital letters (an ISO 4217 code such as `USD`).

The table and its checks are exported as `EVENTS` and `problems(event, params)` from both
entry points; `problems()` returns a list of problems, empty when the event may be sent.

## Privacy

- Unlisted params are refused, so free-form personal data (an email, a name, an address,
  free text) cannot ride along with an event. Use params for short fixed names, numbers
  and ids only.
- The checks cannot tell what a text param means: a 100-character `cta` could still hold
  an email if your code puts one there. Do not.
- The middleware's visitor id is a random UUID, not derived from the visitor.
- The package does not handle cookie consent. If your site needs consent before analytics
  or a visitor cookie, gate the vendor scripts and the middleware yourself.
- Say on your site's privacy page that GA4 and PostHog record which pages and buttons
  visitors use and which test version they saw.

## Known limits

- The event table is fixed. A new event or param is a code change and a new tag.
- `experiment()` knows two variants, `control` and `test`; any other variant is treated
  as `control`.
- `trackServer()` sends only `sign_up` and `purchase`.
- `experiment()` sends an exposure on every call, so the middleware sends one on every
  request to the page under test.
- `experiment()` can add up to the timeout (1.5 s by default) to a page request when
  PostHog is slow, and more if you do not pass `waitUntil`.
- The middleware template is for Vercel only and handles one experiment on one path.
- A `'sent'` from GA4 means the Measurement Protocol accepted the HTTP request; GA4 does
  not report whether it kept the event.
- Not published to npm; install from a GitHub tag.

## Development

```
npm test
```

Tests use `node:test` and never touch the network: `fetch` and the vendors are injected.

## Contributing

Issues and pull requests are welcome. Please keep to the rules the code already keeps:

- zero runtime dependencies, plain ES modules, and hand-written `.d.ts` files kept in step
  with the code;
- the event table in `src/events.js` stays the only copy of the rule;
- browser `track()` never throws, and server code throws only on an invalid event, never
  on a vendor failure;
- `npm test` passes, with a test for any change in behaviour.

## License

MIT. See [LICENSE](LICENSE).
