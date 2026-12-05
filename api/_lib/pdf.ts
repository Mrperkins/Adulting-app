import { extractText, getDocumentProxy } from 'unpdf';

/** Text of each page (index 0 = page 1). */
export async function pdfPages(bytes: ArrayBuffer): Promise<string[]> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: false });
  return (Array.isArray(text) ? text : [text]).map((t) => String(t ?? ''));
}

/** Label pages for the model and stop at a character budget. Returns the prompt text and last page included. */
export function pagesForPrompt(pages: string[], pageNumbers: number[], budget = 350_000): { text: string; included: number[] } {
  let text = '';
  const included: number[] = [];
  for (const n of pageNumbers) {
    const body = (pages[n - 1] ?? '').replace(/\s+/g, ' ').trim();
    if (!body) continue;
    const chunk = `\n=== PAGE ${n} ===\n${body}\n`;
    if (text.length + chunk.length > budget) break;
    text += chunk;
    included.push(n);
  }
  return { text, included };
}

/** Pages most relevant to a question, by simple keyword overlap (keeps prompts small and focused). */
export function relevantPages(pages: string[], question: string, max = 40): number[] {
  const words = new Set(question.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
  ['troubleshoot', 'troubleshooting', 'error', 'code', 'problem', 'solution', 'cause', 'remedy', 'does', 'not'].forEach((w) => words.add(w));
  return pages
    .map((p, i) => {
      const t = p.toLowerCase();
      let score = 0;
      for (const w of words) if (t.includes(w)) score++;
      return { n: i + 1, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.n)
    .sort((a, b) => a - b);
}
