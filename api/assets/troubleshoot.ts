import { AiUnavailable, deps, HttpError, json, readJson, route, str, uuid } from '../_lib/core.js';
import { pagesForPrompt, relevantPages } from '../_lib/pdf.js';
import { quoteOnPage, screenHazard } from '../../src/domain/logic.js';

const SYSTEM = `You help someone troubleshoot a household product or vehicle using ONLY the manual excerpts provided.
Rules:
- Use only what the excerpts say. If they don't cover the problem, return covered=false and no steps.
- Each step: a short instruction, the page number from the "=== PAGE n ===" header, and a quote copied EXACTLY from that page that supports it.
- Never suggest opening electrical panels, working on gas lines, removing guards, or bypassing safety devices.
- Steps that the manual says need a technician must say "Call a qualified technician".`;

const STOP = 'Stop using it. Unplug it or turn it off only if that is safe to do. Leave the area if you smell gas or see smoke, and call 911 for any immediate danger. Then contact the manufacturer or a qualified technician.';

/**
 * POST { asset_id, description, safety: "yes" | "no" } → troubleshooting that is either a safety stop,
 * steps grounded in the user's own manual with citations, or an honest "no verified source".
 */
export const POST = route(async (req) => {
  const { db } = await deps.authUser(req);
  const body = await readJson(req);
  const assetId = uuid(body.asset_id, 'asset_id');
  const description = str(body.description, 'description', { min: 3, max: 1000 });
  if (body.safety !== 'yes' && body.safety !== 'no') throw new HttpError(400, 'Answer the safety question first', 'invalid');

  const screen = screenHazard(description);
  if (body.safety === 'yes' || screen.hazard) {
    return json({ mode: 'stop', matched: screen.matched, message: STOP });
  }

  const { data: asset } = await db.from('assets').select('id, name').eq('id', assetId).maybeSingle();
  if (!asset) throw new HttpError(404, 'Asset not found', 'not_found');
  const { data: docs } = await db.from('asset_documents').select('id, title, pages')
    .eq('asset_id', assetId).eq('kind', 'manual').not('pages', 'is', null);
  const manual = (docs ?? []).find((d) => Array.isArray(d.pages) && d.pages.length > 0);
  if (!manual) {
    return json({ mode: 'no_source', message: 'There is no manual on file for this item, so I won\'t guess. Upload the manual, or contact the manufacturer with the model number and any error code.' });
  }
  const pages = manual.pages as string[];
  const { text } = pagesForPrompt(pages, relevantPages(pages, description), 120_000);
  if (!text) return json({ mode: 'no_source', message: 'The manual on file doesn\'t mention this problem. Contact the manufacturer with the model number and any error code.' });

  let out: { covered: boolean; steps: { text: string; page: number; quote: string }[] };
  try {
    out = await deps.aiJson({
      system: SYSTEM,
      parts: [{ text: `Product: ${asset.name}\nProblem: ${description}\n\nManual excerpts:${text}` }],
      schema: {
        type: 'OBJECT',
        properties: {
          covered: { type: 'BOOLEAN' },
          steps: { type: 'ARRAY', items: { type: 'OBJECT', properties: { text: { type: 'STRING' }, page: { type: 'INTEGER' }, quote: { type: 'STRING' } }, required: ['text', 'page', 'quote'] } },
        },
        required: ['covered', 'steps'],
      },
    });
  } catch (e) {
    if (e instanceof AiUnavailable) throw new HttpError(503, 'Troubleshooting help is unavailable right now.', 'ai_unavailable');
    throw e;
  }
  const steps = (Array.isArray(out?.steps) ? out.steps : [])
    .filter((s) => typeof s?.text === 'string' && typeof s.page === 'number' && typeof s.quote === 'string')
    .filter((s) => quoteOnPage(pages, s.page, s.quote) && !screenHazard(s.text).hazard)
    .slice(0, 8)
    .map((s) => ({ text: s.text.slice(0, 300), page: s.page, quote: s.quote.slice(0, 400) }));
  if (!out?.covered || steps.length === 0) {
    return json({ mode: 'no_source', message: 'The manual on file doesn\'t clearly cover this. Contact the manufacturer with the model number and any error code.' });
  }
  return json({ mode: 'grounded', document: manual.title, steps });
});
