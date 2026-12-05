import { deps, HttpError, json, readJson, route } from '../_lib/core.js';
import { decodeVin } from '../_lib/recalls.js';
import { isValidVin } from '../../src/domain/logic.js';

/** POST { vin } → { make, model, model_year } from NHTSA's VIN decoder. */
export const POST = route(async (req) => {
  await deps.authUser(req);
  const { vin } = await readJson<{ vin?: unknown }>(req);
  if (typeof vin !== 'string' || !isValidVin(vin)) throw new HttpError(400, 'A VIN is 17 letters and numbers (no I, O or Q).', 'invalid');
  const decoded = await decodeVin(vin.toUpperCase());
  if (!decoded) throw new HttpError(422, 'NHTSA could not decode that VIN. Check it and try again.', 'not_decoded');
  return json({ ...decoded, source: 'NHTSA vPIC' });
});
