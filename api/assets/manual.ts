import { AiUnavailable, deps, HttpError, json, readJson, route, uuid } from '../_lib/core.js';
import { pagesForPrompt, pdfPages } from '../_lib/pdf.js';
import { groundedItems } from '../../src/domain/logic.js';

const SYSTEM = `You extract routine maintenance schedules from a product's owner manual.
Return only maintenance the manual itself recommends at a stated interval or as a routine task.
For every item give: task (short imperative), interval_value and interval_unit (days, weeks, months, years, miles or hours; both null if the manual gives no interval), page (the page number shown in the "=== PAGE n ===" header) and quote (a short passage copied EXACTLY, character for character, from that page that states the task).
Do not add anything from general knowledge. If the manual has no maintenance guidance, return an empty list.`;

/**
 * POST { document_id } → reads the uploaded PDF manual, stores its text, and proposes maintenance
 * items. Every proposal must quote the manual verbatim; anything that can't be verified is dropped.
 * Proposals stay "proposed" until the user confirms them.
 */
export const POST = route(async (req) => {
  const { userId, db } = await deps.authUser(req);
  const id = uuid((await readJson(req)).document_id, 'document_id');
  const { data: doc } = await db.from('asset_documents').select('id, asset_id, storage_path, kind').eq('id', id).maybeSingle();
  if (!doc) throw new HttpError(404, 'Document not found', 'not_found');
  if (!doc.asset_id) throw new HttpError(400, 'Attach the manual to an asset first', 'invalid');

  const file = await db.storage.from('documents').download(doc.storage_path);
  if (file.error || !file.data) throw new HttpError(404, 'Could not read the uploaded file', 'not_found');
  if (!doc.storage_path.toLowerCase().endsWith('.pdf')) throw new HttpError(400, 'Manuals must be PDF files', 'invalid');

  let pages: string[];
  try {
    pages = await pdfPages(await file.data.arrayBuffer());
  } catch {
    throw new HttpError(422, 'That PDF could not be opened.', 'bad_pdf');
  }
  const textChars = pages.join('').replace(/\s/g, '').length;
  await db.from('asset_documents').update({ pages, page_count: pages.length, extracted_at: new Date().toISOString() }).eq('id', id);
  if (textChars < 200) {
    return json({ proposed: 0, dropped: 0, pages: pages.length, analyzed_pages: 0,
      message: 'This PDF looks like scanned images, so there is no text to cite. Try the manufacturer\'s digital PDF.' });
  }

  const { text, included } = pagesForPrompt(pages, pages.map((_, i) => i + 1));
  let raw: unknown;
  try {
    const out = await deps.aiJson<{ items: unknown }>({
      system: SYSTEM,
      parts: [{ text }],
      schema: {
        type: 'OBJECT',
        properties: {
          items: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                task: { type: 'STRING' },
                interval_value: { type: 'NUMBER', nullable: true },
                interval_unit: { type: 'STRING', nullable: true, enum: ['days', 'weeks', 'months', 'years', 'miles', 'hours'] },
                page: { type: 'INTEGER' },
                quote: { type: 'STRING' },
              },
              required: ['task', 'page', 'quote'],
            },
          },
        },
        required: ['items'],
      },
      timeoutMs: 55_000,
    });
    raw = out.items;
  } catch (e) {
    if (e instanceof AiUnavailable) throw new HttpError(503, 'Manual reading is unavailable right now. The text was saved; try again later.', 'ai_unavailable');
    throw e;
  }

  const { kept, dropped } = groundedItems(raw, pages);
  // Re-running replaces earlier unreviewed proposals from this document; confirmed items are kept.
  await db.from('maintenance_items').delete().eq('document_id', id).eq('status', 'proposed');
  if (kept.length) {
    const { error } = await db.from('maintenance_items').insert(kept.map((k) => ({
      user_id: userId, asset_id: doc.asset_id, task: k.task, interval_value: k.interval_value, interval_unit: k.interval_unit,
      source: 'manual', document_id: id, source_page: k.page, source_quote: k.quote, status: 'proposed',
    })));
    if (error) throw new HttpError(500, 'Could not save the proposals', 'db');
  }
  return json({ proposed: kept.length, dropped, pages: pages.length, analyzed_pages: included.length });
});
