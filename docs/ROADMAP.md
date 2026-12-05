# Roadmap: every requirement and where it stands

**Built** = works end to end and is covered by tests. **Partial** = real but incomplete. **Next / Later** = not built,
and not shown in the app as if it were.

| Requirement | Status | Notes |
| --- | --- | --- |
| Secure authentication | Built | Supabase email link or 6-digit code |
| Persistent storage and sync | Built | Postgres with RLS; syncs across devices through the account |
| Backups | Partial | JSON export in Settings. Automatic daily backups need Supabase Pro |
| Daily Commitment Lock | Built | One per day, check-in reminders, streaks, shrink to 10 minutes, move to tomorrow |
| Unstuck Protocol | Built | Six barriers; AI micro-steps with labeled fallback; logs barriers |
| Focus Lock | Built | Real timer, body-double check-ins, completes the commitment |
| Behavioral barrier modeling | Partial | Misses and stuck moments logged and ranked; coach escalates within chosen tone. Predictive alerts: Next |
| Adaptive executive-function assistance | Partial | Energy-aware lists, essential mode, show-less. Learning from history: Next |
| Project Carousel and the Hangar | Built | 3-slot limit enforced by the database; resume notes |
| Routines | Built | Starter routines, streaks |
| Life Packs | Partial | Selected in onboarding and stored. Pack-specific reminders: Next |
| Life Buckets | Partial | Tasks tagged by area; 30-day balance view |
| Life Protocols | Built | Moving, new job, work trip, Sunday reset, new vehicle; steps dated from a target date; cancel drops unfinished steps. Custom protocols: Next |
| Physical asset intelligence | Built | Registry, label photo reading (confirmed by user), VIN decode via NHTSA |
| Manufacturer manuals | Built | PDF upload, text extraction, cited maintenance proposals. Automatic manual lookup: Later (no reliable public source) |
| Maintenance schedules | Built | From cited manual items or user-defined intervals only; date and mileage tracking; reminders |
| Service history | Built | Updates next-due dates and odometer |
| Recall monitoring | Built | NHTSA (vehicles, exact) and CPSC (products, "possible"); weekly re-check; notifications |
| Universal troubleshooting with safety boundaries | Built | Safety stop first; answers only from the user's manual with verified quotes |
| Reliable background notifications | Built | Web Push via pg_cron. iPhone requires adding the app to the Home Screen |
| Calendar | Partial | Events with reminders. Google Calendar two-way sync: Next |
| Voice | Partial | Dictation into capture (browser speech). Voice commands and spoken briefing: Next |
| Multimodal conversational onboarding | Next | Current onboarding: look + Life Packs |
| Automatic obligation discovery | Later | From email, calendar and documents, with consent |
| Persistent personal world model | Partial | People/places/relationships beyond assets: Later |
| Family intelligence and developmental timelines | Later | Must use CDC/AAP sources, cited |
| Sub Slayer | Built | Recurring costs, monthly/yearly totals, renewal warnings, keep-or-cancel flow. Never cancels or charges for you |
| Receipt Eater | Next | |
| Communication Concierge (reply drafts) | Next | |
| Secure Life Vault | Built | Private files, expiry warnings, edit/delete |
| Curiosity Corner | Later | |
| Financial administration, nutrition, wellness | Later | |
| Optional gamification | Built | XP, levels and rewards can be turned off |
| Growth Engine rules | Built | XP by event (task size, starting, Unstuck, maintenance, long-standing, protocols, projects), once per event, 400/day task cap, +50 welcome back, permanent lifetime XP |
| Dopamine Menu and milestones | Built | Your own rewards (free first), milestone claims at 100 to 25,000 XP, paid rewards only within a budget you set |
| Growth Engine visuals | Later | Animated Life Tree and grove per life area, then optional 3D worlds (CC0 Kenney/Quaternius assets) |
| Consent-controlled accountability (stakes, buddy, SMS) | Later | Requires Stripe/Twilio and explicit consent flows |
| Email and other integrations | Later | Gmail, Apple Calendar, HealthKit |

## Suggested next releases

1. **Receipt Eater** and the **Communication Concierge**.
2. **Google Calendar sync** (needs a Google Cloud OAuth client).
3. **Conversational onboarding** and pack-specific starter reminders.
4. **Growth Engine visuals** (on hold by request).
