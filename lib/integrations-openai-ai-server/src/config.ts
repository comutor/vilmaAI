/** Keep Replit's managed provider in development; support an explicit direct host. */
export function openAIConfig(env: NodeJS.ProcessEnv = process.env) {
  const provider = env.OPENAI_PROVIDER;
  if (provider && provider !== "managed" && provider !== "direct") {
    throw new Error("OPENAI_PROVIDER must be managed or direct.");
  }
  const managed = provider === "managed" || (!provider &&
    Boolean(env.AI_INTEGRATIONS_OPENAI_BASE_URL || env.AI_INTEGRATIONS_OPENAI_API_KEY));
  if (managed) {
    if (!env.AI_INTEGRATIONS_OPENAI_BASE_URL || !env.AI_INTEGRATIONS_OPENAI_API_KEY) {
      throw new Error("The managed OpenAI provider requires its base URL and API key.");
    }
    return {
      apiKey: env.AI_INTEGRATIONS_OPENAI_API_KEY,
      baseURL: env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    };
  }
  if (!env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is required for direct OpenAI access.");
  }
  return { apiKey: env.OPENAI_API_KEY };
}
