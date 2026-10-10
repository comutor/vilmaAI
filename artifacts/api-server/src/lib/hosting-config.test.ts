import assert from "node:assert/strict";
import { test } from "node:test";
import { openAIConfig } from "@workspace/integrations-openai-ai-server/config";

test("existing Replit provider stays selected when managed credentials are present", () => {
  assert.deepEqual(openAIConfig({
    AI_INTEGRATIONS_OPENAI_API_KEY: "managed-example",
    AI_INTEGRATIONS_OPENAI_BASE_URL: "https://example.invalid",
    OPENAI_API_KEY: "direct-example",
  }), { apiKey: "managed-example", baseURL: "https://example.invalid" });
});

test("direct hosting never forwards a managed URL or key to OpenAI", () => {
  assert.deepEqual(openAIConfig({
    OPENAI_PROVIDER: "direct", OPENAI_API_KEY: "direct-example",
    AI_INTEGRATIONS_OPENAI_API_KEY: "managed-example",
    AI_INTEGRATIONS_OPENAI_BASE_URL: "https://example.invalid",
  }), { apiKey: "direct-example" });
  assert.deepEqual(openAIConfig({ OPENAI_API_KEY: "direct-example" }), { apiKey: "direct-example" });
});

test("missing or misspelled provider settings fail explicitly", () => {
  assert.throws(() => openAIConfig({}), /OPENAI_API_KEY/);
  assert.throws(() => openAIConfig({ OPENAI_PROVIDER: "other" }), /managed or direct/);
  assert.throws(() => openAIConfig({ AI_INTEGRATIONS_OPENAI_BASE_URL: "https://example.invalid" }), /requires/);
  assert.throws(() => openAIConfig({ OPENAI_PROVIDER: "direct",
    AI_INTEGRATIONS_OPENAI_API_KEY: "managed-example" }), /OPENAI_API_KEY/);
});
