# AGENTS.md - easy-tracking

This is a public repo. Never add personal data, contact addresses, keys or the names of
private projects: not in code, tests, fixtures, commits or docs.

easy-tracking (`@eriksjaastad/easy-tracking`) is a shared package. Sites install it
pinned to a version tag (`npm install github:eriksjaastad/easy-tracking#v0.3.0`), so
every change a caller can notice ships as a new tag, and a tag is never moved. Its
companion is `@eriksjaastad/easy-newsletter` (github.com/eriksjaastad/easy-newsletter).

The README's "For AI agents" section is a setup guide a beginner's agent follows; keep its
steps and checks true to the code when behaviour changes.

## Rules the code keeps

- Zero runtime dependencies; plain ES modules with hand-written `.d.ts` files, no build.
- The event table in `src/events.js` is the only copy of the rule. Unlisted params are
  refused so free-form personal data cannot ride along.
- The browser `track()` never throws: an ad blocker or a bad value must not break a page.
- `experiment()` treats `control` as the default: any error, timeout, missing key or
  quota limit gives `control`, and only a real PostHog assignment sends an exposure.
- Server-sent events throw on an invalid event, never on a vendor failure.

## Work

- `npm test` (node:test, no network: tests inject `fetch` and vendors) before every PR.
