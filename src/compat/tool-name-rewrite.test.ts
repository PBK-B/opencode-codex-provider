import { describe, expect, it } from "vitest";
import {
  normalizeToolName,
  rewriteGeneratedContentPart,
  rewriteStreamPart,
} from "./tool-name-rewrite.js";

describe("tool name rewrite", () => {
  it("normalizes exec to bash", () => {
    expect(normalizeToolName("exec")).toBe("bash");
    expect(normalizeToolName("read")).toBe("read");
    expect(normalizeToolName(undefined)).toBeUndefined();
  });

  it("rewrites generated tool content only when needed", () => {
    expect(
      rewriteGeneratedContentPart({
        input: { command: "pwd" },
        toolName: "exec",
        type: "tool-call",
      }),
    ).toEqual({
      input: { command: "pwd" },
      toolName: "bash",
      type: "tool-call",
    });

    expect(
      rewriteGeneratedContentPart({
        output: "ok",
        toolName: "exec",
        type: "tool-result",
      }),
    ).toEqual({
      output: "ok",
      toolName: "bash",
      type: "tool-result",
    });

    const textPart = { text: "hello", type: "text" };
    expect(rewriteGeneratedContentPart(textPart)).toBe(textPart);
  });

  it("rewrites streamed tool parts only when needed", () => {
    expect(
      rewriteStreamPart({
        toolCallId: "call-1",
        toolName: "exec",
        type: "tool-input-start",
      }),
    ).toEqual({
      toolCallId: "call-1",
      toolName: "bash",
      type: "tool-input-start",
    });

    expect(
      rewriteStreamPart({
        toolCallId: "call-1",
        toolName: "exec",
        type: "tool-call",
      }),
    ).toEqual({
      toolCallId: "call-1",
      toolName: "bash",
      type: "tool-call",
    });

    expect(
      rewriteStreamPart({
        output: "done",
        toolName: "exec",
        type: "tool-result",
      }),
    ).toEqual({
      output: "done",
      toolName: "bash",
      type: "tool-result",
    });

    const deltaPart = { textDelta: "hello", type: "text-delta" };
    expect(rewriteStreamPart(deltaPart)).toBe(deltaPart);
  });
});
