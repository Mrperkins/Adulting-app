/** A tiny in-memory stand-in for the parts of supabase-js the API uses. Tests only. */
type Row = Record<string, unknown>;

export function fakeDb(tables: Record<string, Row[]>, files: Record<string, ArrayBuffer> = {}) {
  const log: { op: string; table: string; payload?: unknown }[] = [];

  function builder(table: string) {
    tables[table] ??= [];
    let filters: ((r: Row) => boolean)[] = [];
    let op: 'select' | 'update' | 'delete' | 'insert' | 'upsert' = 'select';
    let payload: unknown;
    let single: 'one' | 'maybe' | null = null;
    let limitN: number | null = null;

    const run = () => {
      const rows = tables[table]!;
      if (op === 'insert' || op === 'upsert') {
        const list = (Array.isArray(payload) ? payload : [payload]) as Row[];
        const added = list.map((r) => ({ id: r.id ?? `id-${Math.random().toString(36).slice(2)}`, ...r }));
        rows.push(...added);
        log.push({ op, table, payload: list });
        return { data: single ? added[0] ?? null : added, error: null };
      }
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (op === 'update') {
        hit.forEach((r) => Object.assign(r, payload as Row));
        log.push({ op, table, payload });
        return { data: hit, error: null };
      }
      if (op === 'delete') {
        tables[table] = rows.filter((r) => !hit.includes(r));
        log.push({ op, table, payload: hit.length });
        return { data: hit, error: null };
      }
      const out = limitN == null ? hit : hit.slice(0, limitN);
      if (single) return { data: out[0] ?? null, error: single === 'one' && !out[0] ? { message: 'none' } : null };
      return { data: out, error: null };
    };

    const b: Record<string, unknown> = {
      select: () => b,
      insert: (p: unknown) => { op = 'insert'; payload = p; return b; },
      upsert: (p: unknown) => { op = 'upsert'; payload = p; return b; },
      update: (p: unknown) => { op = 'update'; payload = p; return b; },
      delete: () => { op = 'delete'; return b; },
      eq: (c: string, v: unknown) => { filters.push((r) => r[c] === v); return b; },
      in: (c: string, v: unknown[]) => { filters.push((r) => v.includes(r[c])); return b; },
      is: (c: string, v: unknown) => { filters.push((r) => (r[c] ?? null) === v); return b; },
      lte: (c: string, v: string) => { filters.push((r) => String(r[c]) <= v); return b; },
      not: (c: string, _o: string, v: unknown) => { filters.push((r) => (r[c] ?? null) !== v); return b; },
      or: () => b,
      order: () => b,
      limit: (n: number) => { limitN = n; return b; },
      maybeSingle: () => { single = 'maybe'; return b; },
      single: () => { single = 'one'; return b; },
      then: (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve(run()).then(res, rej),
    };
    return b;
  }

  const client = {
    from: (t: string) => builder(t),
    rpc: async (fn: string) => { log.push({ op: 'rpc', table: fn }); return { data: 0, error: null }; },
    storage: {
      from: () => ({
        download: async (path: string) => files[path]
          ? { data: new Blob([files[path]!]), error: null }
          : { data: null, error: { message: 'not found' } },
      }),
    },
  };
  return { client: client as never, tables, log };
}

/** Build a small, valid text PDF with one string per page. */
export function makePdf(pageTexts: string[]): ArrayBuffer {
  const objs: string[] = [];
  const n = pageTexts.length;
  // 1 catalog, 2 pages, 3 font, then (page, content) pairs
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  const kids = pageTexts.map((_, i) => `${4 + i * 2} 0 R`).join(' ');
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
  objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pageTexts.forEach((t, i) => {
    const lines = t.split('\n').map((l, j) => `BT /F1 12 Tf 72 ${720 - j * 16} Td (${l.replace(/[()\\]/g, '\\$&')}) Tj ET`).join('\n');
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${lines.length} >>\nstream\n${lines}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out).buffer as ArrayBuffer;
}
