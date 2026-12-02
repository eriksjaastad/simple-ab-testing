import type { EventName, EventParams } from './events.js';
export type { EventName, EventParams } from './events.js';
export { EVENTS, problems } from './events.js';

export interface Vendors {
  gtag?: (...args: unknown[]) => void;
  posthog?: { capture(event: string, properties?: object): unknown; get_distinct_id?(): string };
  /** Cookie string to read _ga from; defaults to document.cookie. */
  cookie?: string;
}
/** Send one event to GA4 and PostHog. Never throws; an invalid event is dropped with console.error. */
export declare function track<E extends EventName>(event: E, params: EventParams[E], vendors?: Vendors): { ga4: boolean; posthog: boolean };
/** The GA4 client_id and PostHog distinct_id to pass to the server. */
export declare function visitorIds(vendors?: Vendors): { clientId?: string; distinctId?: string };
