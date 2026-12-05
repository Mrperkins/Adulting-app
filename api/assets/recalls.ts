import { deps, HttpError, json, readJson, route, uuid } from '../_lib/core.js';
import { checkAndStore } from '../_lib/recalls.js';

/** POST { asset_id } → checks NHTSA (vehicles) or CPSC (products) now and stores new recalls. */
export const POST = route(async (req) => {
  const { db } = await deps.authUser(req);
  const id = uuid((await readJson(req)).asset_id, 'asset_id');
  // Read through the user's client so RLS proves ownership.
  const { data: asset } = await db.from('assets')
    .select('id, user_id, category, manufacturer, model, model_year').eq('id', id).maybeSingle();
  if (!asset) throw new HttpError(404, 'Asset not found', 'not_found');
  const result = await checkAndStore(deps.service(), asset);
  return json(result);
});
