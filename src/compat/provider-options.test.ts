import { describe, expect, it } from "vitest";
import { APP_SERVER_PROVIDER_KEY, sanitizeProviderOptions } from "./provider-options.js";

describe("sanitizeProviderOptions", () => {
  it("returns the original value when provider options are missing or invalid", () => {
    expect(sanitizeProviderOptions(undefined)).toBeUndefined();

    const invalidProviderOptions = {
      [APP_SERVER_PROVIDER_KEY]: ["not", "an", "object"],
    };

    expect(sanitizeProviderOptions(invalidProviderOptions)).toBe(invalidProviderOptions);
  });

  it("maps compatibility keys and removes unsupported fields", () => {
    const providerOptions = {
      other: { keep: true },
      [APP_SERVER_PROVIDER_KEY]: {
        approvalPolicy: "on-request",
        configOverrides: { example_provider: "example-provider" },
        include: ["reasoning"],
        promptCacheKey: "cache-key",
        reasoningEffort: "high",
        reasoningSummary: "detailed",
        reasoningSummaryFormat: "unsupported",
        textVerbosity: "high",
        unknown: "drop-me",
      },
    };

    expect(sanitizeProviderOptions(providerOptions)).toEqual({
      other: { keep: true },
      [APP_SERVER_PROVIDER_KEY]: {
        approvalPolicy: "on-request",
        configOverrides: { example_provider: "example-provider" },
        effort: "high",
        summary: "detailed",
      },
    });
  });

  it("keeps explicit effort and summary values", () => {
    const providerOptions = {
      [APP_SERVER_PROVIDER_KEY]: {
        autoApprove: true,
        effort: "medium",
        reasoningEffort: "high",
        reasoningSummary: "detailed",
        summary: "concise",
      },
    };

    expect(sanitizeProviderOptions(providerOptions)).toEqual({
      [APP_SERVER_PROVIDER_KEY]: {
        autoApprove: true,
        effort: "medium",
        summary: "concise",
      },
    });
  });
});
