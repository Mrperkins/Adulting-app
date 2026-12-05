import { AiUnavailable, deps, json, readJson, route, str, HttpError } from '../_lib/core.js';
import { cleanSteps, starterSteps } from '../../src/domain/logic.js';
import type { Barrier } from '../../src/domain/types.js';

const BARRIERS: Barrier[] = ['start', 'big', 'feel', 'how', 'missing', 'energy'];

const SYSTEM = `You are the Unstuck Protocol inside ADULTING_OS, an executive-function assistant for adults with ADHD.
Break the user's task into 3 to 6 physical micro-steps. Each step:
- is one concrete action that takes about 1-3 minutes,
- starts with a verb, is under 90 characters, and needs no further planning,
- the first step must be almost insultingly easy (e.g. "Open your laptop").
Never moralize, never add motivational fluff, never invent facts about the user's situation.
If the barrier is "feel", make step 1 a brief acknowledgement of the feeling.
If the barrier is "how", make step 1 finding the one instruction needed.`;

/** POST { task, barrier } → { steps, source: "ai" | "starter", log_id }. Logs the stuck moment; finishing it earns XP via finish_unstuck(log_id). */
export const POST = route(async (req) => {
  const { userId, db } = await deps.authUser(req);
  const body = await readJson(req);
  const task = str(body.task, 'task', { max: 200 });
  const barrier = body.barrier as Barrier;
  if (!BARRIERS.includes(barrier)) throw new HttpError(400, 'barrier is invalid', 'invalid');

  const { data: log } = await db.from('barrier_logs').insert({ user_id: userId, kind: 'stuck', barrier, task_title: task }).select('id').single();
  const logId = (log as { id?: string } | null)?.id ?? null;

  let steps: string[] | null = null;
  try {
    const out = await deps.aiJson<{ steps: unknown }>({
      system: SYSTEM,
      parts: [{ text: `Task: ${task}\nBarrier: ${barrier}` }],
      schema: { type: 'OBJECT', properties: { steps: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['steps'] },
      timeoutMs: 20_000,
    });
    steps = cleanSteps(out?.steps);
  } catch (e) {
    if (!(e instanceof AiUnavailable)) throw e;
  }
  return steps
    ? json({ steps, source: 'ai', log_id: logId })
    : json({ steps: starterSteps(task, barrier), source: 'starter', log_id: logId });
});
