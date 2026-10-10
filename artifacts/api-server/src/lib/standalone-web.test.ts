import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import { mkdtemp, writeFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { mountStandaloneWeb } from "./standalone-web";

test("single-service hosting preserves APIs, SPA reloads, assets and real 404s", async () => {
  const dir = await mkdtemp(join(tmpdir(), "vilma-hosting-"));
  const app = express();
  assert.throws(() => mountStandaloneWeb(app, dir), /Frontend build missing/);
  await mkdir(join(dir, "assets"));
  await writeFile(join(dir, "index.html"), "<html>Vilma hosting test</html>");
  await writeFile(join(dir, "assets", "app.js"), "/* application */");
  app.get("/api/healthz", (_req, res) => res.json({ status: "ok" }));
  app.post("/api/private", (_req, res) => res.sendStatus(401));
  mountStandaloneWeb(app, dir);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}`;
  try {
    for (const path of ["/", "/sign-in", "/interview", "/history"]) {
      const r = await fetch(base + path, { headers: { accept: "text/html" } });
      assert.equal(r.status, 200);
      assert.match(await r.text(), /Vilma hosting test/);
      assert.equal(r.headers.get("cache-control"), "no-cache");
    }
    assert.deepEqual(await (await fetch(base + "/api/healthz")).json(), { status: "ok" });
    assert.equal((await fetch(base + "/api/private", { method: "POST" })).status, 401);
    assert.equal((await fetch(base + "/assets/app.js")).status, 200);
    assert.equal((await fetch(base + "/assets/missing.js")).status, 404);
    const missing = await fetch(base + "/api/missing", { headers: { accept: "text/html" } });
    assert.equal(missing.status, 404);
    assert.match(missing.headers.get("content-type")!, /json/);
    assert.equal((await fetch(base + "/.env")).status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
    await rm(dir, { recursive: true, force: true });
  }
});
