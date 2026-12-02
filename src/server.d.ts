import type { EventParams } from './events.js';
export type { EventName, EventParams } from './events.js';
export { EVENTS, problems } from './events.js';

export declare const POSTHOG_HOST: string;
export interface ExperimentOptions {
  apiKey?: string;
  host?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  waitUntil?: (promise: Promise<unknown>) => void;
}
/** 'control' or 'test' for this visitor; 'control' on any error, timeout, missing key or quota limit. */
export declare function experiment(key: string, visitor: string, opts?: ExperimentOptions): Promise<'control' | 'test'>;

export type Status = 'sent' | 'skipped' | 'failed';
export interface ServerOptions {
  ga4?: { measurementId: string; apiSecret: string };
  posthog?: { apiKey: string; host?: string };
  fetch?: typeof fetch;
  timeoutMs?: number;
}
/** Send sign_up or purchase from the server. Throws on an invalid event; vendor failures are returned. */
export declare function trackServer<E extends 'sign_up' | 'purchase'>(
  event: E, params: EventParams[E], ids: { clientId?: string; distinctId?: string }, opts?: ServerOptions,
): Promise<{ ga4: Status; posthog: Status }>;
