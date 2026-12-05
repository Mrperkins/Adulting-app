import { deps, json, route } from './_lib/core.js';

/** Tells the app which optional services are configured, so it never presents a missing feature as working. */
export const GET = route(async () =>
  json({
    ok: true,
    ai: deps.aiConfigured(),
    push: Boolean(deps.env('VAPID_PUBLIC_KEY') && deps.env('VAPID_PRIVATE_KEY')),
  }),
);
