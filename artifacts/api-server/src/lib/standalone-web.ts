import express, { type Express } from "express";
import { existsSync } from "node:fs";
import { join, extname } from "node:path";

/** One-origin hosting, opt-in only: Replit keeps its existing artifact routing. */
export function mountStandaloneWeb(app: Express, webRoot: string) {
  const index = join(webRoot, "index.html");
  if (!existsSync(index)) {
    throw new Error("Frontend build missing. Run pnpm run build:railway before starting.");
  }
  // Missing API endpoints must never return an HTML page with a misleading 200.
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app.use(express.static(webRoot, {
    index: false,
    dotfiles: "deny",
    setHeaders(res, file) {
      res.setHeader("Cache-Control", file.endsWith(".html") ? "no-cache" : "public, max-age=3600");
    },
  }));
  app.use((req, res, next) => {
    if (!["GET", "HEAD"].includes(req.method) || extname(req.path) ||
      req.path.split("/").some(segment => segment.startsWith(".")) ||
      req.path.startsWith("/assets/") || !req.accepts("html")) {
      next();
      return;
    }
    res.set("Cache-Control", "no-cache");
    res.sendFile(index);
  });
}
