import { Router } from "express";
import { getAuth } from "@clerk/express";
import { rateLimit } from "express-rate-limit";
import { createHash, randomUUID } from "node:crypto";
import { ConnectInterviewRealtimeBody, CloseInterviewRealtimeBody } from "@workspace/api-zod";
import { getClerkProxyHost } from "../middlewares/clerkProxyMiddleware";
import { isAudioOffer, realtimeConfig, REALTIME_DURATION_MS } from "../lib/realtime-session";
import { logger } from "../lib/logger";

const router = Router();
type Lease = {
  id: string; callId?: string; timer?: ReturnType<typeof setTimeout>; closing?: Promise<boolean>;
  ready: Promise<void>; markReady: () => void;
};
// Single-process demo admission limits. Never release a slot until hangup succeeds.
const leases = new Map<string, Lease>();
const provider = "https://api.openai.com/v1/realtime/calls";
let shuttingDown = false;

async function hangup(userId: string, lease: Lease): Promise<boolean> {
  if (lease.closing) return lease.closing;
  if (!lease.callId) return false;
  lease.closing = (async () => {
    try {
      const response = await fetch(`${provider}/${encodeURIComponent(lease.callId!)}/hangup`, {
        method: "POST", headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok && response.status !== 404) throw new Error("Hangup unconfirmed");
      clearTimeout(lease.timer);
      if (leases.get(userId) === lease) leases.delete(userId);
      return true;
    } catch {
      logger.warn("Realtime hangup unconfirmed; retaining slot and retrying");
      lease.timer = setTimeout(() => { void hangup(userId, lease); }, 10000);
      lease.timer.unref();
      return false;
    } finally {
      lease.closing = undefined;
    }
  })();
  return lease.closing;
}

// Close before the existing server exits on SIGTERM. Expiry is also enforced server-side.
export async function closeRealtimeCalls() {
  shuttingDown = true;
  await Promise.all([...leases.values()].map(lease => lease.ready));
  await Promise.all([...leases].map(([userId, lease]) => hangup(userId, lease)));
}

router.use("/coach/realtime", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!getAuth(req).userId) { res.status(401).json({ error: "Sign in to use live interview practice." }); return; }
  try {
    if (!req.get("origin") || new URL(req.get("origin")!).host !== getClerkProxyHost(req)) {
      res.status(403).json({ error: "This request must come from Vilma." }); return;
    }
  } catch {
    res.status(403).json({ error: "Invalid request origin." }); return;
  }
  next();
});

// Closing is deliberately exempt from creation quotas so limits cannot prevent cleanup.
router.post("/coach/realtime/close", async (req, res) => {
  const parsed = CloseInterviewRealtimeBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid connection ID." }); return; }
  const userId = getAuth(req).userId!;
  const lease = leases.get(userId);
  if (!lease || lease.id !== parsed.data.leaseId) { res.sendStatus(204); return; }
  if (await hangup(userId, lease)) res.sendStatus(204);
  else res.status(503).json({ error: "Voice shutdown is being retried. Your transcript is kept." });
});

router.post("/coach/realtime",
  rateLimit({
    windowMs: 60 * 60 * 1000, limit: 6,
    keyGenerator: req => getAuth(req).userId!,
    standardHeaders: "draft-8", legacyHeaders: false,
    message: { error: "Live voice connection limit reached. Try later or continue with typed chat." },
  }),
  rateLimit({
    windowMs: 60 * 60 * 1000, limit: 30, keyGenerator: () => "realtime-shared-budget",
    standardHeaders: "draft-8", legacyHeaders: false,
    message: { error: "Live voice is at its usage limit. Try later or continue with typed chat." },
  }),
  async (req, res) => {
    const parsed = ConnectInterviewRealtimeBody.safeParse(req.body);
    if (!parsed.success || JSON.stringify(parsed.data).length > 160000 || !isAudioOffer(parsed.data.sdp)) {
      res.status(400).json({ error: "Invalid audio-only connection or interview context." }); return;
    }
    if (!process.env.OPENAI_API_KEY || shuttingDown) {
      res.status(503).json({ error: "Live voice is not configured. You can continue with typed chat." }); return;
    }
    const userId = getAuth(req).userId!;
    if (leases.has(userId) || leases.size >= 5) {
      res.status(429).json({ error: "A live connection is already open or voice is busy. Close it and retry shortly." }); return;
    }
    let markReady!: () => void;
    const ready = new Promise<void>(resolve => { markReady = resolve; });
    const lease: Lease = { id: randomUUID(), ready, markReady };
    leases.set(userId, lease); // Reserve before awaiting the provider to prevent double starts.
    let failureStatus = 502;
    let failureMessage = "Live voice could not connect. Retry, or use typed chat. Your conversation text is kept.";
    try {
      const form = new FormData();
      form.set("sdp", parsed.data.sdp);
      form.set("session", JSON.stringify(realtimeConfig(parsed.data)));
      const response = await fetch(provider, {
        method: "POST", body: form, signal: AbortSignal.timeout(25000),
        headers: {
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
          "OpenAI-Safety-Identifier": createHash("sha256").update(userId).digest("hex"),
        },
      });
      if (!response.ok) {
        const error = await response.json().catch(() => null) as { error?: { code?: string } } | null;
        const code = error?.error?.code;
        const safeCode = code && ["insufficient_quota", "credit_balance_exhausted", "rate_limit_exceeded", "invalid_api_key", "model_not_found"].includes(code)
          ? code : undefined;
        req.log.warn({ providerStatus: response.status, providerCode: safeCode }, "Realtime connection rejected");
        if (response.status === 429) {
          failureStatus = 429;
          failureMessage = safeCode === "insufficient_quota" || safeCode === "credit_balance_exhausted"
            ? "OpenAI Realtime has no available quota. The app owner needs to enable billing or increase the OpenAI project budget. You can use turn-based chat; your text is kept."
            : "OpenAI Realtime is at its usage limit. Retry later or use turn-based chat; your text is kept.";
        }
        throw new Error("Provider rejected connection");
      }
      const location = response.headers.get("location");
      const path = location ? new URL(location, provider).pathname : "";
      const callId = /^\/v1\/realtime\/calls\/([a-zA-Z0-9_-]+)$/.exec(path)?.[1];
      if (callId) lease.callId = callId;
      if (!lease.callId) throw new Error("Missing provider call ID");
      const sdp = await response.text();
      if (!sdp.startsWith("v=0")) throw new Error("Invalid provider SDP");
      const expiresAt = Date.now() + REALTIME_DURATION_MS;
      lease.timer = setTimeout(() => { void hangup(userId, lease); }, REALTIME_DURATION_MS);
      lease.timer.unref();
      // A client can close the HTTP request while the provider is negotiating.
      if (res.destroyed || shuttingDown) { await hangup(userId, lease); return; }
      res.json({ sdp, leaseId: lease.id, expiresAt });
    } catch {
      if (lease.callId) await hangup(userId, lease);
      else leases.delete(userId);
      if (!res.destroyed) res.status(failureStatus).json({ error: failureMessage });
    } finally {
      lease.markReady();
    }
  });

export default router;
