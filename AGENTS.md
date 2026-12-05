# AGENTS.md - simple-ab-testing

This is a public repo. Never add personal data, contact addresses, keys or the names of
private projects: not in code, tests, fixtures, commits or docs.

simple-ab-testing (`@eriksjaastad/simple-ab-testing`) is a shared package. Sites install it
pinned to a version tag (`npm install github:eriksjaastad/simple-ab-testing#v0.4.0`), so
every change a caller can notice ships as a new tag, and a tag is never moved. Its
companion is `@eriksjaastad/simple-newsletter` (github.com/eriksjaastad/simple-newsletter).

The README's "For AI agents" section is a setup guide a beginner's agent follows; keep its
steps and checks true to the code when behaviour changes.
The README's accounts table states free-tier facts with a cited pricing page; re-check
them against those pages when editing it, and write "check <link>" rather than guess.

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
