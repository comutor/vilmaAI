import { Router } from "express";
import { getAuth } from "@clerk/express";
import { db, interviewsTable, usersTable, type Interview } from "@workspace/db";
import { and, eq, desc, sql } from "drizzle-orm";
import { SaveInterviewBody, DeleteSavedInterviewBody } from "@workspace/api-zod";
import { getClerkProxyHost } from "../middlewares/clerkProxyMiddleware";

const router = Router();
const validId = /^[a-zA-Z0-9_-]{1,80}$/;
const owned = (userId: string, id: string) => and(eq(interviewsTable.userId, userId), eq(interviewsTable.id, id));
const view = (row: Interview) => ({
  id: row.id, version: row.version, status: row.status,
  session: row.session, report: row.report, updatedAt: row.updatedAt.toISOString(),
});

router.use("/interviews", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!getAuth(req).userId) {
    res.status(401).json({ error: "Sign in to access your interviews." });
    return;
  }
  if (req.method !== "GET") {
    try {
      if (!req.get("origin") || new URL(req.get("origin")!).host !== getClerkProxyHost(req)) {
        res.status(403).json({ error: "This request must come from Vilma." });
        return;
      }
    } catch {
      res.status(403).json({ error: "Invalid request origin." });
      return;
    }
  }
  next();
});

router.get("/interviews", async (req, res) => {
  try {
    const rows = await db.select().from(interviewsTable)
      .where(eq(interviewsTable.userId, getAuth(req).userId!)).orderBy(desc(interviewsTable.updatedAt));
    res.json(rows.map(view));
  } catch {
    req.log.error("Interview list failed");
    res.status(503).json({ error: "Your saved interviews could not be loaded. Please retry." });
  }
});

router.get("/interviews/:id", async (req, res) => {
  if (!validId.test(req.params.id)) { res.status(400).json({ error: "Invalid interview ID." }); return; }
  try {
    const [row] = await db.select().from(interviewsTable).where(owned(getAuth(req).userId!, req.params.id)).limit(1);
    if (!row || row.status === "deleted") { res.status(404).json({ error: "Interview not found." }); return; }
    res.json(view(row));
  } catch {
    req.log.error("Interview lookup failed");
    res.status(503).json({ error: "This interview could not be loaded. Please retry." });
  }
});

router.put("/interviews/:id", async (req, res) => {
  const id = req.params.id;
  const parsed = SaveInterviewBody.safeParse(req.body);
  if (!validId.test(id) || !parsed.success || Buffer.byteLength(JSON.stringify(parsed.data ?? {})) > 2000000) {
    res.status(400).json({ error: "Invalid or oversized interview snapshot." });
    return;
  }
  const { expectedVersion, session, report } = parsed.data;
  if (!!session === !!report || (session ?? report)!.id !== id) {
    res.status(400).json({ error: "Save exactly one matching session or report." });
    return;
  }
  try {
    const userId = getAuth(req).userId!;
    const [profile] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    if (!profile) { res.status(403).json({ error: "Complete your profile before saving interviews." }); return; }
    const status = report ? "completed" as const : "active" as const;
    const fields = { status, role: (session ?? report)!.preparation.role, session, report, updatedAt: new Date() };
    let row: Interview | undefined;
    if (expectedVersion === 0) {
      [row] = await db.insert(interviewsTable).values({ userId, id, ...fields, version: 1 })
        .onConflictDoNothing().returning();
    } else {
      [row] = await db.update(interviewsTable).set({ ...fields, version: sql`${interviewsTable.version} + 1` })
        .where(and(owned(userId, id), eq(interviewsTable.version, expectedVersion),
          // Completed records cannot be regressed by a stale active-session write.
          report ? sql`true` : eq(interviewsTable.status, "active"),
          sql`${interviewsTable.status} <> 'deleted'`)).returning();
    }
    if (!row) {
      const [current] = await db.select().from(interviewsTable).where(owned(userId, id)).limit(1);
      res.status(409).json({ error: "This interview changed on another device.", current: current ? view(current) : null });
      return;
    }
    res.json(view(row));
  } catch {
    req.log.error("Interview save failed");
    res.status(503).json({ error: "Your interview could not be saved. It remains on this device; please retry." });
  }
});

router.delete("/interviews/:id", async (req, res) => {
  const id = req.params.id;
  const parsed = DeleteSavedInterviewBody.safeParse(req.body);
  if (!validId.test(id) || !parsed.success) { res.status(400).json({ error: "Invalid interview deletion." }); return; }
  try {
    const userId = getAuth(req).userId!;
    const { expectedVersion } = parsed.data;
    const fields = { status: "deleted" as const, role: "", session: null, report: null, updatedAt: new Date() };
    let row: Interview | undefined;
    if (expectedVersion === 0) {
      // A tombstone prevents an older offline cache from restoring deleted data.
      [row] = await db.insert(interviewsTable).values({ userId, id, ...fields, version: 1 })
        .onConflictDoNothing().returning();
    } else {
      [row] = await db.update(interviewsTable).set({ ...fields, version: sql`${interviewsTable.version} + 1` })
        .where(and(owned(userId, id), eq(interviewsTable.version, expectedVersion))).returning();
    }
    if (!row) {
      const [current] = await db.select().from(interviewsTable).where(owned(userId, id)).limit(1);
      res.status(409).json({ error: "This interview changed on another device.", current: current ? view(current) : null });
      return;
    }
    res.json(view(row));
  } catch {
    req.log.error("Interview deletion failed");
    res.status(503).json({ error: "Deletion has not reached your account yet. Please retry." });
  }
});

export default router;
