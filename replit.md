# Vilma — AI Interview Coach

An on-demand interview practice app for students and job seekers, using résumés and job descriptions to tailor questions and transcript-based feedback.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 5000)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `NEON_DATABASE_URL` — external Neon Postgres connection string, configured through Secrets

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

_Populate as you build — short repo map plus pointers to the source-of-truth file for DB schema, API contracts, theme files, etc._

## Architecture decisions

- This first version is a practice coach, not an employer hiring or applicant-ranking system.
- Account authentication is Replit-managed Clerk; account names and country/region/address profiles are stored in external Neon PostgreSQL. Do not store passwords in the application database.
- Interview sessions, transcripts and coaching reports persist in Neon under the authenticated account. A browser cache and durable outbox retain pending changes; version checks and content-free deletion markers prevent stale-device overwrites and resurrection. Browser-only example reports and legacy guest data are never automatically attributed to an account. Unused preparation drafts and nicknames remain local.
- Uploaded résumé files are extracted in the browser; original files are not stored.
- Camera and screen sharing are optional local previews, not recording, vision scoring, or cheating detection.
- Live voice interviews use direct OpenAI Realtime WebRTC (gpt-realtime/Marin). Authenticated server-side SDP exchange keeps OPENAI_API_KEY out of the browser; no ephemeral keys are returned. Server VAD preserves the approved 1.5-second pause and allows automatic interruption. The managed proxy cannot serve Realtime. The existing gpt-audio/Nova streaming flow is retained as an explicit turn-based fallback. Browser speech synthesis is never used.
- Live setup and hangup require Clerk and same-origin requests. A single API process limits setup to 6/user/hour, 30 total/hour, one live connection per user and five active calls total; server-enforced 15-minute leases hang up calls. Quotas/leases are in memory: distributed admission and crash recovery need durable shared state before scaling across instances. No database schema changes are required for this demo.
- Spoken-turn transcription and AI speech generation run concurrently. Stream completion waits for both so saved feedback includes the answer; transcripts preserve conversational order even when the user transcript arrives after the assistant starts speaking. Timing logs contain durations only, never interview content.
- Conversation text and microphone audio go to the AI service. Live voice sends audio only while the microphone is on; only text is cached/synced. Camera video stays local and is excluded from SDP. Turn-based temporary server recordings are decoded with time/duration limits and deleted after processing; no recordings are stored in Neon or App Storage. Disconnects preserve received transcript text, but untranscribed audio cannot be recovered: ask the applicant to type missing answers before feedback.
- Account profiles and synced interview history persist across devices.

## Product

Résumé + job description → tailored plan → spoken or typed conversational interview → full saved transcript, evidence-based skill rubric, and targeted drills. Account-backed completed history and unfinished sessions are accessible across devices after syncing; Progress uses the saved reports.

## User preferences

- The user explicitly chose Neon PostgreSQL. Use the direct secure connection, not Replit's managed database or the Neon integration card.
- Registration requires first name, last name, email, country/region, password, and confirmation. Global country/region coverage is important.
- Google and GitHub flows use managed Clerk and depend on provider enablement in the Auth pane. LinkedIn is unavailable in this managed setup; never present it as working.

## External database schema workflow

Neon is external: Replit's Publish flow does not migrate it. Apply reviewed schema changes explicitly using the project's Drizzle push command against the intended development branch. Do not switch the connection to Replit's runtime-managed `DATABASE_URL`. Before production migrations, confirm the target and the user's authorization.

## External hosting

- The user chose Railway for the whole app for the initial external release, keeping Neon unchanged.
- `pnpm run build:railway` builds Vilma and its API; `pnpm run start:railway` serves both from one origin. Railpack installs runtime FFmpeg.
- Replit previews retain managed Clerk and managed AI defaults. Railway's explicit start/build commands use direct OpenAI and direct Clerk key resolution.
- External production authentication still requires domain-valid Clerk configuration. Do not silently replace the existing tenant: different Clerk user IDs do not inherit existing Neon interview history.
- See `docs/railway-deployment.md` for required variables, service settings and launch checks. Hosting preparation is not a deployment.

## Gotchas

_Populate as you build — sharp edges, "always run X before Y" rules._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
