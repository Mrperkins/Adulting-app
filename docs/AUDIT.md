# Audit of the earlier codebases (December 4, 2026)

Two earlier versions existed. Neither was safe to ship, so this repository was rebuilt on a new foundation.
The old React port remains in git history (commit `74555c6`).

## 1. Angular app (Google AI Studio, "Adulting Companion", last edited Feb 19, 2026)

About 3,900 lines: 25 components, a data service (613 lines) and an AI service (499 lines, 15 Gemini functions).

| Area | Finding | Decision |
| --- | --- | --- |
| Data model | Tasks, routines, projects, assets, subscriptions, people, meals, documents, Life Packs | **Kept as reference** for the Postgres schema |
| AI prompts | Breakdown, scheduling, briefing, receipts, documents, appliances, curriculum, message polish | **Kept the ideas**; prompts rewritten server-side with grounding rules |
| Recurrence | Daily/weekly/monthly/yearly with interval | **Rebuilt** in SQL (`complete_task`) so it's enforced for every client |
| Security | Gemini API key compiled into the browser bundle | **Replaced**: all AI calls go through server functions |
| Persistence | `localStorage` only; the data service called `localStorage.clear()` on every load | **Replaced** with Supabase Postgres + RLS |
| Build | Import map loading Angular and SDKs from a public CDN with `^` ranges | **Replaced** with a pinned, bundled Vite build |
| Stubs | Google Calendar sync was an on/off flag; Premium flipped a flag; meal plan returned `{}`; carousel file empty | **Dropped**; nothing in the new app pretends to work |
| Offline | Service worker passed every request through | **Rebuilt**: real shell cache + push handling |
| Tests | None | **Added**: SQL, API and domain tests |

## 2. React port (GitHub `Mrperkins/Adulting-app`, one commit, Mar 14, 2026)

About 1,900 lines of screens. All five service files (`ai`, `chat`, `data`, `tour`, `voice`) were empty, and two
components created a Gemini client in the browser with the key injected by Vite `define`. **Replaced entirely.**

## Carried forward

- The product requirements and blueprint (see `ROADMAP.md`)
- The v4 interactive mockup as the visual and interaction reference: `docs/design/adulting-os-v4-mockup.html`
- Life Packs, Life Buckets (areas), Project Carousel and Hangar, Unstuck Protocol, Focus Lock, Daily Commitment Lock
