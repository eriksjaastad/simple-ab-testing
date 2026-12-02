export interface EventParams {
  cta_click: { cta: string; page: string };
  form_start: { form: string };
  form_step: { form: string; step: number };
  sign_up: { method: string };
  begin_checkout: { value: number; currency: string };
  purchase: { transaction_id: string; value: number; currency: string };
  experiment_view: { experiment: string; variant: string };
}
export type EventName = keyof EventParams;
export declare const EVENTS: Readonly<Record<EventName, Record<string, (value: unknown) => boolean>>>;
/** Problems with an event; empty means it may be sent. */
export declare function problems(event: string, params: unknown): string[];
