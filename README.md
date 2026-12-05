# easy-tracking

Send the same handful of conversion events (a button click, a sign-up, a purchase) to
GA4 and PostHog from every site you run, and run simple A/B tests that pick the version
on the server, before the page shows, so visitors never see it flicker. When anything goes
wrong, the visitor just gets your normal page.

It's small: zero runtime dependencies, plain ES modules, hand-written TypeScript types and
no build step. It runs in browsers, Node 18.17+ and Vercel Edge.

## Before you start: what you'll need

Check this list first so you don't hit a wall halfway through. Only the first group is
needed for everything; the rest depends on which parts you want.

**Always**

- A JavaScript site with a bundler that resolves bare imports (Vite, Next.js, Astro,
  webpack and similar), since you'll write `import ... from '@eriksjaastad/easy-tracking'`.
  ES modules only; there is no CommonJS build.
- Node 18.17 or later where your server code runs (or any runtime with `fetch` and
  `AbortSignal.timeout`, such as Vercel Edge).
- The site live at an HTTPS address. Your own domain is nice but the code doesn't need
  one; a host's address such as `your-site.vercel.app` works. GA4 asks for the site's
  URL when you set it up, so have the address you'll use ready.

**For page events in GA4** (`track()` in the browser)

- A Google Analytics 4 property with a web data stream, and its **Measurement ID**
  (looks like `G-XXXXXXXXXX`), so you can add Google's `gtag.js` snippet to your pages.

**For sign-up and purchase events sent from your server** (`trackServer()`)

- The same GA4 Measurement ID plus a **Measurement Protocol API secret** (created in
  GA4 under Admin, Data streams, your stream). This one is a real secret.
- For PostHog's copy of those events, a PostHog project API key (below).

**For PostHog and A/B tests** (`track()` to PostHog, and `experiment()`)

- A PostHog account and its **project API key** (starts with `phc_`). US Cloud is the
  default; EU Cloud works too, you pass its host.
- `posthog-js` loaded in your pages.

**For the ready-made A/B test middleware** (`templates/middleware.js`)

- The site hosted on **Vercel**, and `@vercel/functions` installed.

GA4 and PostHog are each optional: `track()` and `trackServer()` work with just one of
them and skip the other quietly. Without a PostHog key, `experiment()` always answers
`'control'`.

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

## Install

The package is not on npm. Install it from GitHub, pinned to a version tag:

```
npm install github:eriksjaastad/easy-tracking#v0.3.0
```

Every change a caller could notice ships as a new tag, and a tag is never moved, so a
pinned install does not change under you. npm fetches it with your own Git setup, so it
installs for anyone who can read this repository.

## Quick start

### Browser

Load GA4 (`gtag.js`) and `posthog-js` as usual, then:

```js
import { track, visitorIds } from '@eriksjaastad/easy-tracking';

button.addEventListener('click', () => track('cta_click', { cta: 'hero_start', page: '/' }));

// Pass these through the sign-up form or checkout so server-sent events join this visitor.
const { clientId, distinctId } = visitorIds();
```

By default these use `window.gtag` and `window.posthog`. PostHog's `<script>` snippet sets
`window.posthog`, but `import posthog from 'posthog-js'` does not, so with the npm package
pass your client in:

```js
import posthog from 'posthog-js';

track('cta_click', { cta: 'hero_start', page: '/' }, { posthog });
const { clientId, distinctId } = visitorIds({ posthog });
```

`track()` returns which vendors took the event, for example `{ ga4: true, posthog: false }`
when PostHog is blocked.

### Server

```js
import { experiment, trackServer } from '@eriksjaastad/easy-tracking/server';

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

Both default to PostHog US Cloud. For EU Cloud, pass `host: 'https://eu.i.posthog.com'` in
`experiment()`'s options and in `posthog: { apiKey, host }`.

The environment variable names above are only an example: the package itself reads no
environment variables. You pass keys in; keep them in your host's environment, not in code.

## For AI agents

Hello, agent. If your human said "set this up, what do you need from me?", this section
is for you. Work through the steps in order, skip the ones for parts your human doesn't
want, and don't move on until a step's check passes. Steps marked **Human** need your
human; everything else you can do yourself.

**About secrets.** Keys go in the host's environment variables or a secrets manager, never
in code, commits or chat. Ask your human to paste a secret straight into the host's
settings or their secrets manager themselves, not into the conversation. The GA4
Measurement Protocol API secret is a real secret and must stay on the server. The GA4
Measurement ID and the PostHog project key are not secret (they end up in the page
anyway), but keeping them in the environment too keeps things tidy.

1. **You: check the site.** Confirm it uses ES modules and a bundler that resolves bare
   imports, and that its server code runs on Node 18.17+ or Vercel Edge.
   *Check:* `node --version` prints `v18.17.0` or later.
2. **You: install.** Run the install line above in the site's folder.
   *Check:* from that folder,
   `node --input-type=module -e "const m = await import('@eriksjaastad/easy-tracking/server'); console.log(typeof m.trackServer)"`
   prints `function`.
3. **Human: GA4.** Ask them to sign in at analytics.google.com, create a GA4 property
   with a web data stream for the site's address, and send you the Measurement ID
   (`G-...`). It is not secret.
4. **You: add GA4 to the pages.** Add Google's `gtag.js` snippet with that ID, then call
   `track()` where the events happen (see [The events](#the-events)).
   *Check:* on the live site, the browser console shows `typeof gtag` is `'function'`,
   and a click on a tracked button shows up in GA4's Realtime report.
5. **Human: PostHog** (only for PostHog or A/B tests). Ask them to sign up at posthog.com,
   create a project, and tell you its project API key (`phc_...`) and whether it is in US
   or EU Cloud.
6. **You: add PostHog to the pages.** Load `posthog-js` and call `posthog.init` with the
   key (and `api_host: 'https://eu.i.posthog.com'` for EU Cloud). If you import it from
   npm rather than using PostHog's `<script>` snippet, pass the client to every `track()`
   and `visitorIds()` call as `{ posthog }` (see [Browser](#browser)): the npm import does
   not set `window.posthog`.
   *Check:* a tracked click returns `posthog: true` from `track()`, `visitorIds()` returns a
   `distinctId`, and the click appears in PostHog's Activity view.
7. **Human: GA4 API secret** (only for server-sent `sign_up` or `purchase`). Ask them to
   open GA4 Admin, Data streams, the site's stream, Measurement Protocol API secrets,
   create one, and add it to the host's environment (for example as `GA4_API_SECRET`)
   along with the Measurement ID and PostHog key.
8. **You: send server events.** Pass `visitorIds()` from the browser through the sign-up
   form or checkout, and call `trackServer()` where the server confirms the sign-up or
   payment, reading keys from the environment. For EU Cloud, pass
   `posthog: { apiKey, host: 'https://eu.i.posthog.com' }`.
   *Check:* a test sign-up returns `{ ga4: 'sent', posthog: 'sent' }` (or `'skipped'` for a
   vendor you left out), and the event appears in GA4's Realtime report and PostHog's
   Activity view. `'sent'` alone is not proof for GA4: it accepts requests it later drops.
9. **Human: an experiment** (only for A/B tests). Ask them to create and launch an
   experiment in PostHog with the variants `control` and `test`, and tell you its feature
   flag key. For the middleware template, the site must be on Vercel, and the PostHog
   project key goes in the Vercel project's environment variables as
   `NEXT_PUBLIC_POSTHOG_KEY`.
   *Check:* with the key in `POSTHOG_KEY` in your shell,
   `curl -s 'https://us.i.posthog.com/flags/?v=2' -H 'content-type: application/json' -d "{\"token\":\"$POSTHOG_KEY\",\"distinct_id\":\"setup-check\"}"`
   shows the flag key with `"variant": "control"` or `"test"` (use `eu.i.posthog.com` for
   EU Cloud). This asks PostHog directly and sends no event.
10. **You: add the middleware.** Follow [The middleware template](#the-middleware-template):
    copy it, set `matcher`, `EXPERIMENT`, `TEST_PAGE` and (for EU Cloud) `POSTHOG_HOST`,
    build the test page, and start PostHog in the browser with the `vid` cookie as its
    distinct id, on the same host. Then deploy.
    *Check:* a `vid=` cookie alone is not proof (the middleware sets it even without a key),
    so check a real assignment. Make a lowercase UUID (`uuidgen | tr A-Z a-z`) and run the
    step 9 `curl` with it as `distinct_id`, repeating with new UUIDs until one gets
    `"test"`. Then `curl -s -H 'Cookie: vid=<that uuid>' https://<the site>/` must return
    the test page, and PostHog's Activity view shows a `$feature_flag_called` event for
    that id. If it returns the normal page, the key or host in Vercel is wrong.

When you're done, tell your human what you set up, which checks passed, and anything you
skipped.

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
   `NEXT_PUBLIC_POSTHOG_KEY` environment variable and the host in `POSTHOG_HOST`,
3. rewrites `/` to `/index-test.html` for `test`; `control` gets the normal page.

Edit the constants at the top of the file for your site: `matcher` (the page under test),
`EXPERIMENT` (the flag key, `landing-hero` in the template), `TEST_PAGE`, and
`POSTHOG_HOST` (US Cloud in the template; set `https://eu.i.posthog.com` for EU Cloud). Each variant
page sends its own `experiment_view`.

Start PostHog in the browser with the same visitor id, so the browser, the experiment and
server-sent events are one person (use `https://eu.i.posthog.com` for EU Cloud):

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

## Companion package

[`@eriksjaastad/easy-newsletter`](https://github.com/eriksjaastad/easy-newsletter) handles
newsletter sign-ups and sending for the same kind of site. When someone joins your list,
that's a good moment for `trackServer('sign_up', { method: 'newsletter' }, ...)`.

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

## Tell us what you think

Tried it? We'd love to hear how it went, good or bad.
[Open an issue](https://github.com/eriksjaastad/easy-tracking/issues) and tell us whether
you like it, what tripped you up, or what you wish it did.
