import type { CodexAppServerProviderOptions } from "ai-sdk-provider-codex-cli";

export const APP_SERVER_PROVIDER_KEY = "codex-app-server";

const ALLOWED_PROVIDER_OPTION_KEYS = [
  "threadId",
  "resume",
  "threadMode",
  "includeRawChunks",
  "personality",
  "effort",
  "summary",
  "approvalPolicy",
  "sandboxPolicy",
  "baseInstructions",
  "developerInstructions",
  "mcpServers",
  "rmcpClient",
  "configOverrides",
  "autoApprove",
  "persistExtendedHistory",
  "serverRequests",
  "onSessionCreated",
] as const satisfies readonly (keyof CodexAppServerProviderOptions)[];

const DISALLOWED_COMPAT_KEYS = [
  "reasoningEffort",
  "reasoningSummary",
  "reasoningSummaryFormat",
  "textVerbosity",
  "include",
  "promptCacheKey",
] as const;

const allowedProviderOptionKeySet = new Set<string>(ALLOWED_PROVIDER_OPTION_KEYS);

type JsonRecord = Record<string, unknown>;

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sanitizeProviderOptions<TProviderOptions>(
  providerOptions: TProviderOptions,
): TProviderOptions {
  if (!isJsonRecord(providerOptions)) {
    return providerOptions;
  }

  const rawOptions = providerOptions[APP_SERVER_PROVIDER_KEY];
  if (!isJsonRecord(rawOptions)) {
    return providerOptions;
  }

  const nextOptions: JsonRecord = { ...rawOptions };

  if (nextOptions.effort === undefined && typeof nextOptions.reasoningEffort === "string") {
    nextOptions.effort = nextOptions.reasoningEffort;
  }

  if (nextOptions.summary === undefined && typeof nextOptions.reasoningSummary === "string") {
    nextOptions.summary = nextOptions.reasoningSummary;
  }

  for (const key of DISALLOWED_COMPAT_KEYS) {
    delete nextOptions[key];
  }

  const sanitizedOptions = Object.fromEntries(
    Object.entries(nextOptions).filter(([key]) => allowedProviderOptionKeySet.has(key)),
  );

  return {
    ...providerOptions,
    [APP_SERVER_PROVIDER_KEY]: sanitizedOptions,
  } as TProviderOptions;
}
