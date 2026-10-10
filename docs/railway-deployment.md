# Vilma on Railway

This repository can run the frontend and Express API in **one Railway service**.
Neon remains the database. No new database or data migration is required.

## Before public release

- Configure production Clerk authentication that is valid for the Railway/custom domain.
  The current Replit environment uses Replit-managed Clerk; its credentials and
  automatic production setup are **not automatically transferred to Railway**.
  Confirm an externally usable production Clerk setup before publishing. Do not
  replace the existing Replit-managed keys to make Railway work.
- The frontend and server Clerk publishable keys must be identical, and the secret
  key must belong to that same instance.
- Using a different Clerk instance creates different user IDs/accounts. Existing
  Neon interviews will not automatically belong to those new users. This change
  does not migrate accounts or remap data by email.
- Enable the required email/password and Google/GitHub providers for the chosen
  production auth instance, with its domain and OAuth settings configured.
- Use your own funded OpenAI account with access to the app's configured models.
  Realtime already uses direct OpenAI; the Railway start command makes the other
  coaching/audio/transcription requests use direct OpenAI too. Replit AI proxy
  credentials are not required on Railway.

## Railway setup

1. Create a Railway project and choose **Deploy from GitHub repo** → `comutor/vilmaAI`.
   Review Railway's billing before creating/deploying resources.
2. Keep the service root at the **repository root**, not `artifacts/interview-coach`.
3. Select the **Railpack** builder. The root `railpack.json` forces Node, builds
   only Vilma and its API, and installs FFmpeg in the runtime.
4. Add the following values in **Railway Variables** before building. Keep secrets
   out of Git and chat:

   | Variable | Purpose |
   | --- | --- |
   | `NEON_DATABASE_URL` | Existing Neon connection string; use its required SSL settings |
   | `OPENAI_API_KEY` | Your direct OpenAI API key, including Realtime access |
   | `CLERK_SECRET_KEY` | Secret key for the externally usable Clerk instance |
   | `CLERK_PUBLISHABLE_KEY` | Matching server-side publishable key |
   | `VITE_CLERK_PUBLISHABLE_KEY` | Same public key; included in the frontend at build time |

   `PORT` is supplied by Railway. Do not copy Replit `AI_INTEGRATIONS_*`
   credentials, and do not put server secrets in variables starting with `VITE_`.
5. Build command: `pnpm run build:railway`.
   Start command: `pnpm run start:railway`.
   These are also supplied by `railpack.json`.
6. Set the healthcheck path to **`/api/healthz`**.
7. Initially use **one replica**, with sleeping/serverless mode disabled. Current
   live-connection tracking and rate-limit counters are process-local. They reset
   on restarts, so this is not a distributed usage-quota system. Restarting or
   redeploying may interrupt a live interview; avoid deploying during interviews.
8. Generate a Railway public domain or configure your own domain. Finish the
   production auth/domain configuration, then deploy.

Railway's older `railway.json`/`railway.toml` configuration is deprecated for new
services. This setup uses Railpack's build file and explicit Railway dashboard
settings instead; it does not create resources or apply infrastructure changes.

## Verify after deployment

- `/api/healthz` returns `{"status":"ok"}`.
- `/`, `/sign-in` and refreshing `/interview` return the app rather than a 404.
- Sign up, verify email, sign in, sign out, and test enabled social providers.
- Complete typed and real voice interviews, including the turn-based fallback.
- Reload History and confirm sessions/transcripts/feedback persist in Neon.
- Check camera/microphone permissions over HTTPS. Raw audio/video remains unsaved.
- Run a real Realtime response: creating a session alone does not prove that the
  OpenAI account has sufficient credits.

## Local checks

`pnpm run build:railway` performs type checks and produces both builds.
`pnpm --filter @workspace/api-server run test:interview-turn` includes standalone
hosting and provider-selection regression tests.

For a local standalone start, supply the variables above and `PORT`, then run
`pnpm run start:railway`. This does not affect Replit's managed preview workflows.
