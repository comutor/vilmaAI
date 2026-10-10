import assert from "node:assert/strict";
import { test } from "node:test";
import express from "express";
import router from "./realtime";
import { ConnectInterviewRealtimeResponse } from "@workspace/api-zod";
import pino from "pino";

// The test runner replaces Clerk with test-only identity claims. Production never reads this header.
test("live setup authenticates, limits use, keeps keys server-side and closes only owned calls", async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.log = pino({ enabled: false });
    next();
  });
  app.use(router);
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const url = `http://127.0.0.1:${address.port}`;
  const realFetch = globalThis.fetch;
  const originalKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "test-placeholder";
  let calls = 0;
  let hangups = 0;
  let rejectProvider = false;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    if (!String(input).startsWith("https://api.openai.com/")) return realFetch(input, init);
    if (String(input).endsWith("/hangup")) { hangups++; return new Response(null, { status: 200 }); }
    if (rejectProvider) return new Response(JSON.stringify({ error: { code: "credit_balance_exhausted" } }), {
      status: 429, headers: { location: "https://api.openai.com/v1/realtime/calls" },
    });
    calls++;
    assert.ok(new Headers(init?.headers).get("Authorization"));
    const config = JSON.parse((init?.body as FormData).get("session") as string);
    assert.equal(config.audio.input.turn_detection.silence_duration_ms, 1500);
    return new Response("v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n", {
      headers: { location: `https://api.openai.com/v1/realtime/calls/rtc_${calls}` },
    });
  }) as typeof fetch;
  const body = {
    preparation: { resume: "I built student projects and worked in collaborative engineering teams.",
      jobDescription: "Build web applications, collaborate with engineers, and test software for customers.",
      role: "Engineer", style: "behavioral", questionCount: 3 },
    plan: { summary: "Practice", competencies: [], strengths: [], focusAreas: [], questions: ["Tell me about yourself"] },
    messages: [], voice: "nova", sdp: "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n",
  };
  const post = (path: string, data: unknown, user?: string, origin = url) => realFetch(url + path, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: origin,
      ...(user ? { "x-test-user": user } : {}) }, body: JSON.stringify(data),
  });
  const leases: { user: string; id: string }[] = [];
  try {
    assert.equal((await post("/coach/realtime", body)).status, 401);
    assert.equal((await post("/coach/realtime", body, "one", "https://wrong.example")).status, 403);
    assert.equal((await post("/coach/realtime", { ...body, sdp: body.sdp + "m=video 9 RTP/SAVP 96\r\n" }, "invalid")).status, 400);
    assert.equal(calls, 0);
    for (const user of ["one", "two", "three", "four", "five"]) {
      const response = await post("/coach/realtime", body, user);
      assert.equal(response.status, 200);
      const data = ConnectInterviewRealtimeResponse.parse(await response.json());
      assert.deepEqual(Object.keys(data).sort(), ["expiresAt", "leaseId", "sdp"]);
      assert.ok(data.expiresAt > Date.now());
      assert.ok(data.expiresAt <= Date.now() + 900000);
      leases.push({ user, id: data.leaseId });
    }
    assert.equal((await post("/coach/realtime", body, "one")).status, 429);
    assert.equal((await post("/coach/realtime", body, "six")).status, 429);
    assert.equal((await post("/coach/realtime/close", { leaseId: leases[0].id }, "two")).status, 204);
    assert.equal(hangups, 0);
    assert.equal((await post("/coach/realtime/close", { leaseId: leases[0].id }, "one")).status, 204);
    assert.equal(hangups, 1);
    leases.shift();
    // User quota is independent of the global active-call budget.
    for (let i = 0; i < 4; i++) {
      const response = await post("/coach/realtime", body, "one");
      assert.equal(response.status, 200);
      const data = ConnectInterviewRealtimeResponse.parse(await response.json());
      await post("/coach/realtime/close", { leaseId: data.leaseId }, "one");
    }
    assert.equal((await post("/coach/realtime", body, "one")).status, 429);
    rejectProvider = true;
    const rejected = await post("/coach/realtime", body, "quota-user");
    assert.equal(rejected.status, 429);
    assert.match((await rejected.json() as { error: string }).error, /enable billing/);
    rejectProvider = false;
    const retry = await post("/coach/realtime", body, "quota-user");
    assert.equal(retry.status, 200); // Rejected attempts do not retain a fictitious call slot.
    const retryData = ConnectInterviewRealtimeResponse.parse(await retry.json());
    await post("/coach/realtime/close", { leaseId: retryData.leaseId }, "quota-user");
  } finally {
    for (const lease of leases) await post("/coach/realtime/close", { leaseId: lease.id }, lease.user);
    globalThis.fetch = realFetch;
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
