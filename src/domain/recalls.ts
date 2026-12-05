/** Pure mappers from public recall APIs to recall rows. Network calls live in api/_lib/recalls.ts. */

export interface RecallRow {
  source: 'nhtsa' | 'cpsc';
  external_id: string;
  title: string;
  summary: string | null;
  remedy: string | null;
  recall_date: string | null;
  url: string | null;
  match_confidence: 'exact_vehicle' | 'possible';
}

/** NHTSA reports dates as DD/MM/YYYY; accept ISO too. */
export function parseRecallDate(s: unknown): string | null {
  if (typeof s !== 'string' || !s) return null;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s.trim());
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(s.trim());
  return iso ? iso[1]! : null;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** api.nhtsa.gov/recalls/recallsByVehicle → rows. Make/model/year matched by NHTSA itself. */
export function mapNhtsa(json: unknown): RecallRow[] {
  const results = (json as { results?: unknown[] })?.results;
  if (!Array.isArray(results)) return [];
  const rows: RecallRow[] = [];
  for (const r of results as Record<string, unknown>[]) {
    const id = str(r.NHTSACampaignNumber);
    if (!id) continue;
    const component = str(r.Component);
    const consequence = str(r.Consequence);
    rows.push({
      source: 'nhtsa',
      external_id: id,
      title: component ? `Recall ${id}: ${component}` : `Recall ${id}`,
      summary: [str(r.Summary), consequence ? `Risk: ${consequence}` : null].filter(Boolean).join('\n\n') || null,
      remedy: str(r.Remedy),
      recall_date: parseRecallDate(r.ReportReceivedDate),
      url: `https://www.nhtsa.gov/recalls?nhtsaId=${encodeURIComponent(id)}`,
      match_confidence: 'exact_vehicle',
    });
  }
  return rows;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * saferproducts.gov Recall API → rows that mention the asset's manufacturer.
 * Consumer-product recalls are not matched to an exact unit, so every row is "possible"
 * and the app asks the user to check the model list on the CPSC page.
 */
export function mapCpsc(json: unknown, manufacturer: string, model: string | null): RecallRow[] {
  if (!Array.isArray(json) || !manufacturer.trim()) return [];
  const m = norm(manufacturer);
  const mdl = model ? norm(model) : '';
  const rows: RecallRow[] = [];
  for (const r of json as Record<string, unknown>[]) {
    const id = str(r.RecallNumber) ?? (r.RecallID != null ? String(r.RecallID) : null);
    const title = str(r.Title);
    if (!id || !title) continue;
    const makers = Array.isArray(r.Manufacturers) ? (r.Manufacturers as Record<string, unknown>[]).map((x) => str(x.Name) ?? '') : [];
    const products = Array.isArray(r.Products) ? (r.Products as Record<string, unknown>[]) : [];
    const haystack = norm([title, str(r.Description) ?? '', ...makers, ...products.map((p) => `${str(p.Name) ?? ''} ${str(p.Description) ?? ''}`)].join(' '));
    if (!haystack.includes(m)) continue;
    const modelText = norm(products.map((p) => `${str(p.Model) ?? ''} ${str(p.Description) ?? ''}`).join(' ') + (str(r.Description) ?? ''));
    const remedies = Array.isArray(r.Remedies) ? (r.Remedies as Record<string, unknown>[]).map((x) => str(x.Name)).filter(Boolean) : [];
    const hazards = Array.isArray(r.Hazards) ? (r.Hazards as Record<string, unknown>[]).map((x) => str(x.Name)).filter(Boolean) : [];
    rows.push({
      source: 'cpsc',
      external_id: id,
      title,
      summary: [hazards.length ? `Hazard: ${hazards.join(' ')}` : null,
        mdl && modelText.includes(mdl) ? 'Your model number appears in this recall.' : 'Check the affected model list to see if yours is included.']
        .filter(Boolean).join('\n\n'),
      remedy: remedies.join(' ') || null,
      recall_date: parseRecallDate(r.RecallDate),
      url: str(r.URL),
      match_confidence: 'possible',
    });
  }
  return rows;
}

export interface VinDecode {
  make: string;
  model: string;
  model_year: number | null;
}

/** vpic.nhtsa.dot.gov DecodeVinValues → make/model/year, or null if NHTSA could not decode it. */
export function mapVinDecode(json: unknown): VinDecode | null {
  const r = (json as { Results?: Record<string, unknown>[] })?.Results?.[0];
  if (!r) return null;
  const make = str(r.Make);
  const model = str(r.Model);
  const year = Number(str(r.ModelYear));
  const code = str(r.ErrorCode) ?? '0';
  // ErrorCode "0" means clean decode; other codes can still carry make/model (e.g. check digit warnings).
  if (!make || !model) return null;
  if (!code.split(',').map((c) => c.trim()).some((c) => c === '0' || c === '1')) {
    // Codes other than 0/1 indicate the VIN could not be reliably decoded.
    if (!Number.isFinite(year)) return null;
  }
  return { make, model, model_year: Number.isFinite(year) && year > 1900 ? year : null };
}
