import type { SupabaseClient } from '@supabase/supabase-js';
import { mapCpsc, mapNhtsa, mapVinDecode, type RecallRow, type VinDecode } from '../../src/domain/recalls.js';
import { getJson } from './core.js';

export interface AssetForRecall {
  id: string;
  user_id: string;
  category: string;
  manufacturer: string | null;
  model: string | null;
  model_year: number | null;
}

export async function decodeVin(vin: string): Promise<VinDecode | null> {
  const url = `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`;
  return mapVinDecode(await getJson(url));
}

/** Query the official source for this asset type. Returns null when there isn't enough info to check. */
export async function findRecalls(a: AssetForRecall): Promise<{ ok: true; rows: RecallRow[]; source: string } | { ok: false; reason: string }> {
  if (a.category === 'vehicle') {
    if (!a.manufacturer || !a.model || !a.model_year) {
      return { ok: false, reason: 'Add make, model and year (or a VIN) to check NHTSA recalls.' };
    }
    const url = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(a.manufacturer)}`
      + `&model=${encodeURIComponent(a.model)}&modelYear=${a.model_year}`;
    return { ok: true, rows: mapNhtsa(await getJson(url)), source: 'NHTSA' };
  }
  if (!a.manufacturer) return { ok: false, reason: 'Add the manufacturer to check CPSC recalls.' };
  const url = `https://www.saferproducts.gov/RestWebServices/Recall?format=json&Title=${encodeURIComponent(a.manufacturer)}`;
  return { ok: true, rows: mapCpsc(await getJson(url, 20_000), a.manufacturer, a.model), source: 'CPSC' };
}

/** Check one asset and store any new recalls. Existing rows (and their status) are left alone. */
export async function checkAndStore(svc: SupabaseClient, a: AssetForRecall) {
  const result = await findRecalls(a);
  if (!result.ok) return { checked: false as const, reason: result.reason };
  if (result.rows.length) {
    const { error } = await svc.from('recalls').upsert(
      result.rows.map((r) => ({ ...r, user_id: a.user_id, asset_id: a.id })),
      { onConflict: 'asset_id,source,external_id', ignoreDuplicates: true },
    );
    if (error) throw new Error('recall insert failed: ' + error.message);
  }
  await svc.from('assets').update({ recalls_checked_at: new Date().toISOString() }).eq('id', a.id);
  return { checked: true as const, source: result.source, found: result.rows.length };
}
