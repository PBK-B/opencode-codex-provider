import { describe, expect, it } from "vitest";
import { normalizeGeneratedToolResultPart, normalizeStreamToolResultPart } from "./provider-tool-result.js";

describe("provider tool result normalization", () => {
  it("leaves non-tool-result parts unchanged", () => {
    const part = { text: "done", type: "text" };

    expect(normalizeGeneratedToolResultPart(part)).toBe(part);
    expect(normalizeStreamToolResultPart(part)).toBe(part);
  });

  it("wraps scalar results into the opencode output envelope", () => {
    expect(
      normalizeStreamToolResultPart({
        result: 42,
        toolName: null,
        type: "tool-result",
      }),
    ).toEqual({
      result: {
        metadata: {},
        output: "42",
        title: "tool",
      },
      toolName: null,
      type: "tool-result",
    });
  });

  it("uses normalized tool names as fallback titles for string results", () => {
    expect(
      normalizeGeneratedToolResultPart({
        result: "ok",
        toolName: "exec",
        type: "tool-result",
      }),
    ).toEqual({
      result: {
        metadata: {},
        output: "ok",
        title: "bash",
      },
      toolName: "exec",
      type: "tool-result",
    });
  });

  it("merges provider metadata and structured result metadata", () => {
    expect(
      normalizeGeneratedToolResultPart({
        providerMetadata: {
          "codex-cli": {
            itemId: "item-1",
          },
        },
        result: {
          query: "search term",
          server: "docs",
          status: "completed",
        },
        toolName: "exec",
        type: "tool-result",
      }),
    ).toEqual({
      providerMetadata: {
        "codex-cli": {
          itemId: "item-1",
        },
      },
      result: {
        metadata: {
          "codex-cli": {
            itemId: "item-1",
          },
          query: "search term",
          server: "docs",
          status: "completed",
        },
        output: "{\"query\":\"search term\",\"server\":\"docs\",\"status\":\"completed\"}",
        title: "search term",
      },
      toolName: "exec",
      type: "tool-result",
    });
  });

  it("preserves envelopes that are already in the opencode shape", () => {
    const part = {
      result: {
        attachments: [],
        metadata: {
          status: "completed",
        },
        output: "ok",
        title: "bash",
      },
      toolName: "exec",
      type: "tool-result",
    };

    expect(normalizeStreamToolResultPart(part)).toEqual({
      result: {
        attachments: [],
        metadata: {
          status: "completed",
        },
        output: "ok",
        title: "bash",
      },
      toolName: "exec",
      type: "tool-result",
    });
  });

  it("falls back to String(value) when JSON serialization does not yield a string", () => {
    expect(
      normalizeStreamToolResultPart({
        result: Symbol("raw"),
        toolName: undefined,
        type: "tool-result",
      }),
    ).toEqual({
      result: {
        metadata: {},
        output: "Symbol(raw)",
        title: "tool",
      },
      toolName: undefined,
      type: "tool-result",
    });
  });

  it("keeps undefined results as empty output strings", () => {
    expect(
      normalizeGeneratedToolResultPart({
        result: undefined,
        toolName: "exec",
        type: "tool-result",
      }),
    ).toEqual({
      result: {
        metadata: {},
        output: "",
        title: "bash",
      },
      toolName: "exec",
      type: "tool-result",
    });
  });

  it("falls back to String(value) when structured results cannot be serialized", () => {
    const circular: { self?: unknown } = {};
    circular.self = circular;

    expect(
      normalizeGeneratedToolResultPart({
        result: circular,
        toolName: "exec",
        type: "tool-result",
      }),
    ).toEqual({
      result: {
        metadata: {},
        output: "[object Object]",
        title: "bash",
      },
      toolName: "exec",
      type: "tool-result",
    });
  });
});
