// The fixed event table every selling site sends. One copy of the rule, used by
// the browser and the server so neither can send a name or param the other rejects.

const text = (v) => typeof v === 'string' && v.length > 0 && v.length <= 100;
const step = (v) => Number.isInteger(v) && v >= 1;
const money = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const currency = (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v);

/** Event name -> { param name -> check }. Every listed param is required; no others are allowed. */
export const EVENTS = Object.freeze({
  cta_click: { cta: text, page: text },
  form_start: { form: text },
  form_step: { form: text, step },
  sign_up: { method: text },
  begin_checkout: { value: money, currency },
  purchase: { transaction_id: text, value: money, currency },
  experiment_view: { experiment: text, variant: text },
});

/**
 * Return a list of problems with an event; empty means it may be sent.
 * Unlisted params are refused so free-form data (an email, a name) cannot ride along.
 */
export function problems(event, params) {
  const spec = Object.hasOwn(EVENTS, event) ? EVENTS[event] : null;
  if (!spec) return [`unknown event ${JSON.stringify(event)}`];
  if (params === null || typeof params !== 'object' || Array.isArray(params)) {
    return [`${event}: params must be an object`];
  }
  const found = [];
  for (const [name, ok] of Object.entries(spec)) {
    if (!ok(params[name])) found.push(`${event}: bad or missing ${name} ${JSON.stringify(params[name])}`);
  }
  for (const name of Object.keys(params)) {
    if (!Object.hasOwn(spec, name)) found.push(`${event}: unknown param ${name}`);
  }
  return found;
}
