import { AiUnavailable, deps, HttpError, json, readJson, route } from '../_lib/core.js';

const MIMES = ['image/jpeg', 'image/png', 'image/webp'];

const SYSTEM = `You read product identification labels (rating plates, model/serial stickers, VIN plates).
Report ONLY text you can actually see in the image. If a field is not clearly legible, return null for it.
Never guess a model number from the product's appearance. Never provide maintenance advice.`;

interface Identified {
  manufacturer: string | null;
  model: string | null;
  serial: string | null;
  vin: string | null;
  category: 'appliance' | 'vehicle' | 'home_system' | 'electronics' | 'other' | null;
  confidence: 'high' | 'medium' | 'low';
  visible_text: string;
}

/** POST { image: base64, mime } → fields read from the label. Nothing is saved until the user confirms. */
export const POST = route(async (req) => {
  await deps.authUser(req);
  const body = await readJson<{ image?: unknown; mime?: unknown }>(req, 8_000_000);
  if (typeof body.image !== 'string' || body.image.length < 100) throw new HttpError(400, 'image is required', 'invalid');
  const mime = typeof body.mime === 'string' && MIMES.includes(body.mime) ? body.mime : null;
  if (!mime) throw new HttpError(400, 'Use a JPEG, PNG or WebP photo', 'invalid');
  const data = body.image.replace(/^data:[^,]+,/, '');

  try {
    const out = await deps.aiJson<Identified>({
      system: SYSTEM,
      parts: [{ inlineData: { mimeType: mime, data } }, { text: 'Read this label.' }],
      schema: {
        type: 'OBJECT',
        properties: {
          manufacturer: { type: 'STRING', nullable: true },
          model: { type: 'STRING', nullable: true },
          serial: { type: 'STRING', nullable: true },
          vin: { type: 'STRING', nullable: true },
          category: { type: 'STRING', nullable: true, enum: ['appliance', 'vehicle', 'home_system', 'electronics', 'other'] },
          confidence: { type: 'STRING', enum: ['high', 'medium', 'low'] },
          visible_text: { type: 'STRING' },
        },
        required: ['confidence', 'visible_text'],
      },
    });
    const clean = (v: unknown, max = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    const vin = clean(out.vin, 17)?.toUpperCase() ?? null;
    return json({
      manufacturer: clean(out.manufacturer),
      model: clean(out.model),
      serial: clean(out.serial),
      vin: vin && /^[A-HJ-NPR-Z0-9]{17}$/.test(vin) ? vin : null,
      category: out.category ?? null,
      confidence: ['high', 'medium', 'low'].includes(out.confidence) ? out.confidence : 'low',
      visible_text: clean(out.visible_text, 1000) ?? '',
    });
  } catch (e) {
    if (e instanceof AiUnavailable) throw new HttpError(503, 'Photo reading is unavailable right now. Enter the details by hand.', 'ai_unavailable');
    throw e;
  }
});
