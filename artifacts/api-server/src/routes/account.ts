import { Router } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { SaveAccountProfileBody } from "@workspace/api-zod";
import { allCountries } from "country-region-data";
import { getClerkProxyHost } from "../middlewares/clerkProxyMiddleware";

const router = Router();
router.use("/account", (req, res, next) => {
  if (!getAuth(req).userId) {
    res.status(401).json({ error: "Sign in to access your account." });
    return;
  }
  // Cookie-authenticated writes must originate from this application.
  if (req.method !== "GET") {
    try {
      const origin = req.get("origin");
      if (!origin || new URL(origin).host !== getClerkProxyHost(req)) {
        res.status(403).json({ error: "This request must come from Vilma." });
        return;
      }
    } catch {
      res.status(403).json({ error: "Invalid request origin." });
      return;
    }
  }
  res.set("Cache-Control", "no-store");
  next();
});

router.get("/account/profile", async (req, res) => {
  try {
    const userId = getAuth(req).userId!;
    const [profile] = await db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1);
    res.json({ profile: profile ?? null });
  } catch {
    req.log.error("Profile lookup failed");
    res.status(503).json({ error: "Your profile could not be loaded. Please retry." });
  }
});

router.put("/account/profile", async (req, res) => {
  const parsed = SaveAccountProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Check the required profile fields and their lengths." });
    return;
  }
  const data = Object.fromEntries(Object.entries(parsed.data).map(([key, value]) => [key, value.trim()])) as typeof parsed.data;
  const country = allCountries.find((c) => c[1] === data.country);
  if (!data.firstName || !data.lastName || !country || !country[2].some((r) => (r[1] || r[0]) === data.region)) {
    res.status(400).json({ error: "Enter your first and last name and select a valid country and region." });
    return;
  }
  try {
    const userId = getAuth(req).userId!;
    const identity = await clerkClient.users.getUser(userId);
    const email = identity.emailAddresses.find((e) => e.id === identity.primaryEmailAddressId);
    if (!email || email.verification?.status !== "verified") {
      res.status(403).json({ error: "Verify your primary email before saving your profile." });
      return;
    }
    const [profile] = await db.insert(usersTable).values({ ...data, id: userId, email: email.emailAddress })
      .onConflictDoUpdate({ target: usersTable.id, set: { ...data, email: email.emailAddress, updatedAt: new Date() } }).returning();
    res.json(profile);
  } catch {
    req.log.error("Profile save failed");
    res.status(503).json({ error: "Your profile could not be saved. Please retry." });
  }
});

export default router;
