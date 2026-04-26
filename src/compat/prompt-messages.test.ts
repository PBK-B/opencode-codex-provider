import { describe, expect, it } from "vitest";
import { normalizePromptMessages } from "./prompt-messages.js";

describe("normalizePromptMessages", () => {
  it("converts legacy prompt messages into valid AI SDK prompt content", () => {
    expect(
      normalizePromptMessages([
        {
          info: { role: "system" },
          parts: [{ text: "system instructions", type: "text" }],
        },
        {
          content: [
            { text: "hello", type: "text" },
            {
              filename: "cat.png",
              mime: "image/png",
              type: "file",
              url: "https://example.com/cat.png",
            },
            { type: "step-start" },
          ],
          role: "user",
        },
        {
          content: [
            { type: "step-start" },
            { text: "working", type: "text" },
            { text: "reasoning", type: "reasoning" },
            {
              callID: "call-1",
              state: {
                input: { command: "pwd" },
                metadata: {},
                output: "/repo",
                status: "completed",
                time: { end: 2, start: 1 },
                title: "pwd",
              },
              tool: "exec",
              type: "tool",
            },
            { type: "step-finish" },
          ],
          role: "assistant",
        },
        {
          content: [
            {
              output: "raw output",
              toolCallId: "call-2",
              toolName: "exec",
              type: "tool-result",
            },
            { approvalId: "approval-1", approved: true, type: "tool-approval-response" },
          ],
          role: "tool",
        },
        {
          content: "drop me",
          role: "developer",
        },
      ] as never),
    ).toEqual([
      {
        content: "system instructions",
        role: "system",
      },
      {
        content: [
          { text: "hello", type: "text" },
          {
            data: "https://example.com/cat.png",
            filename: "cat.png",
            mediaType: "image/png",
            type: "file",
          },
        ],
        role: "user",
      },
      {
        content: [
          { text: "working", type: "text" },
          { text: "reasoning", type: "reasoning" },
          {
            input: { command: "pwd" },
            toolCallId: "call-1",
            toolName: "bash",
            type: "tool-call",
          },
          {
            output: { type: "text", value: "/repo" },
            toolCallId: "call-1",
            toolName: "bash",
            type: "tool-result",
          },
        ],
        role: "assistant",
      },
      {
        content: [
          {
            output: { type: "text", value: "raw output" },
            toolCallId: "call-2",
            toolName: "bash",
            type: "tool-result",
          },
          { approvalId: "approval-1", approved: true, type: "tool-approval-response" },
        ],
        role: "tool",
      },
    ]);
  });

  it("falls back for incomplete files and preserves structured tool outputs", () => {
    expect(
      normalizePromptMessages([
        {
          content: [
            {
              filename: "notes.txt",
              mime: "text/plain",
              type: "file",
            },
            {
              output: {
                type: "json",
                value: { ok: true },
              },
              toolCallId: "call-json",
              toolName: "bash",
              type: "tool-result",
            },
            {
              input: { path: "." },
              toolCallId: "call-explicit",
              toolName: "exec",
              type: "tool-call",
            },
          ],
          role: "assistant",
        },
      ] as never),
    ).toEqual([
      {
        content: [
          { text: "[file attachment: notes.txt]", type: "text" },
          {
            output: {
              type: "json",
              value: { ok: true },
            },
            toolCallId: "call-json",
            toolName: "bash",
            type: "tool-result",
          },
          {
            input: { path: "." },
            toolCallId: "call-explicit",
            toolName: "bash",
            type: "tool-call",
          },
        ],
        role: "assistant",
      },
    ]);
  });

  it("converts loose string content and ignores tool messages without supported parts", () => {
    expect(
      normalizePromptMessages([
        {
          content: { text: "system object" },
          role: "system",
        },
        {
          content: "hello from user",
          role: "user",
        },
        {
          content: "hello from assistant",
          role: "assistant",
        },
        {
          content: "tool strings are ignored",
          role: "tool",
        },
      ] as never),
    ).toEqual([
      {
        content: "{\"text\":\"system object\"}",
        role: "system",
      },
      {
        content: [{ text: "hello from user", type: "text" }],
        role: "user",
      },
      {
        content: [{ text: "hello from assistant", type: "text" }],
        role: "assistant",
      },
    ]);
  });

  it("preserves provider options, filters malformed parts, and normalizes edge outputs", () => {
    const rawBytes = new Uint8Array([1, 2, 3]);
    const cyclic: { self?: unknown } = {};
    cyclic.self = cyclic;

    expect(
      normalizePromptMessages([
        null,
        {
          content: "plain system",
          providerOptions: {
            system: { enabled: true },
          },
          role: "system",
        },
        {
          content: 1n,
          role: "system",
        },
        {
          content: [null, { text: "array system", type: "text" }],
          role: "system",
        },
        {
          content: [null],
          role: "system",
        },
        {
          content: null,
          role: "system",
        },
        {
          content: {},
          role: "user",
        },
        {
          content: [
            {
              data: rawBytes,
              mediaType: "image/png",
              providerOptions: {
                user: { ok: true },
              },
              type: "file",
            },
            {
              data: new URL("https://example.com/avatar.png"),
              mediaType: "image/png",
              type: "file",
            },
            { type: "file" },
          ],
          role: "user",
        },
        {
          content: {},
          role: "assistant",
        },
        {
          content: [
            {
              input: { x: 1 },
              providerExecuted: true,
              providerOptions: {
                part: { enabled: true },
              },
              toolCallId: "call-provider",
              toolName: "bash",
              type: "tool-call",
            },
            {
              input: { y: 2 },
              tool: "bash",
              toolCallId: "call-provider-fallback",
              type: "tool-call",
            },
            {
              toolCallId: "call-broken",
              toolName: 7,
              type: "tool-call",
            },
            {
              output: {
                providerOptions: {
                  output: { mode: "keep" },
                },
                type: "text",
                value: "ok",
              },
              providerOptions: {
                part: { one: true },
              },
              toolCallId: "call-text",
              toolName: "bash",
              type: "tool-result",
            },
            {
              output: { type: "text", value: "ok too" },
              tool: "bash",
              toolCallId: "call-text-fallback",
              type: "tool-result",
            },
            {
              output: { type: "error-text", value: "bad" },
              toolCallId: "call-error-text",
              toolName: "bash",
              type: "tool-result",
            },
            {
              output: { type: "error-json" },
              toolCallId: "call-error-json",
              toolName: "bash",
              type: "tool-result",
            },
            {
              output: { reason: "no", type: "execution-denied" },
              toolCallId: "call-denied",
              toolName: "bash",
              type: "tool-result",
            },
            {
              output: { type: "execution-denied" },
              toolCallId: "call-denied-empty",
              toolName: "bash",
              type: "tool-result",
            },
            {
              output: {
                type: "content",
                value: [{ text: "chunk", type: "text" }],
              },
              toolCallId: "call-content",
              toolName: "bash",
              type: "tool-result",
            },
            {
              output: cyclic,
              toolCallId: "call-fallback",
              toolName: "bash",
              type: "tool-result",
            },
            {
              output: "ignored",
              toolCallId: "call-broken-result",
              toolName: 9,
              type: "tool-result",
            },
            {
              mediaType: "text/plain",
              type: "file",
            },
          ],
          role: "assistant",
        },
        {
          content: [
            {
              callID: "legacy-tool",
              state: {
                output: "legacy out",
                status: "completed",
              },
              tool: "bash",
              type: "tool",
            },
            {
              state: {
                input: {},
              },
              tool: 1,
              type: "tool",
            },
            {
              approvalId: "approval-reason",
              approved: false,
              providerOptions: {
                approval: { ok: true },
              },
              reason: "because",
              type: "tool-approval-response",
            },
            {
              output: {
                providerOptions: {
                  tool: { direct: true },
                },
                type: "json",
                value: { ok: true },
              },
              providerOptions: {
                tool: { ok: true },
              },
              toolCallId: "direct-json",
              toolName: "bash",
              type: "tool-result",
            },
            {
              output: {
                type: "json",
              },
              toolCallId: "direct-json-null",
              toolName: "bash",
              type: "tool-result",
            },
            {
              approvalId: "broken-approval",
              type: "tool-approval-response",
            },
          ],
          role: "tool",
        },
      ] as never),
    ).toEqual([
      {
        content: "plain system",
        providerOptions: {
          system: { enabled: true },
        },
        role: "system",
      },
      {
        content: "1",
        role: "system",
      },
      {
        content: "array system",
        role: "system",
      },
      {
        content: [
          {
            data: rawBytes,
            mediaType: "image/png",
            providerOptions: {
              user: { ok: true },
            },
            type: "file",
          },
          {
            data: new URL("https://example.com/avatar.png"),
            mediaType: "image/png",
            type: "file",
          },
        ],
        role: "user",
      },
      {
        content: [
          {
            input: { x: 1 },
            providerExecuted: true,
            providerOptions: {
              part: { enabled: true },
            },
            toolCallId: "call-provider",
            toolName: "bash",
            type: "tool-call",
          },
          {
            input: { y: 2 },
            toolCallId: "call-provider-fallback",
            toolName: "bash",
            type: "tool-call",
          },
          {
            output: {
              providerOptions: {
                output: { mode: "keep" },
              },
              type: "text",
              value: "ok",
            },
            providerOptions: {
              part: { one: true },
            },
            toolCallId: "call-text",
            toolName: "bash",
            type: "tool-result",
          },
          {
            output: { type: "text", value: "ok too" },
            toolCallId: "call-text-fallback",
            toolName: "bash",
            type: "tool-result",
          },
          {
            output: { type: "error-text", value: "bad" },
            toolCallId: "call-error-text",
            toolName: "bash",
            type: "tool-result",
          },
          {
            output: { type: "error-json", value: null },
            toolCallId: "call-error-json",
            toolName: "bash",
            type: "tool-result",
          },
          {
            output: { reason: "no", type: "execution-denied" },
            toolCallId: "call-denied",
            toolName: "bash",
            type: "tool-result",
          },
          {
            output: { type: "execution-denied" },
            toolCallId: "call-denied-empty",
            toolName: "bash",
            type: "tool-result",
          },
          {
            output: {
              type: "content",
              value: [{ text: "chunk", type: "text" }],
            },
            toolCallId: "call-content",
            toolName: "bash",
            type: "tool-result",
          },
          {
            output: { type: "text", value: "[object Object]" },
            toolCallId: "call-fallback",
            toolName: "bash",
            type: "tool-result",
          },
          {
            text: "[file attachment: text/plain]",
            type: "text",
          },
        ],
        role: "assistant",
      },
      {
        content: [
          {
            output: { type: "text", value: "legacy out" },
            toolCallId: "legacy-tool",
            toolName: "bash",
            type: "tool-result",
          },
          {
            approvalId: "approval-reason",
            approved: false,
            providerOptions: {
              approval: { ok: true },
            },
            reason: "because",
            type: "tool-approval-response",
          },
          {
            output: {
              providerOptions: {
                tool: { direct: true },
              },
              type: "json",
              value: { ok: true },
            },
            providerOptions: {
              tool: { ok: true },
            },
            toolCallId: "direct-json",
            toolName: "bash",
            type: "tool-result",
          },
          {
            output: {
              type: "json",
              value: null,
            },
            toolCallId: "direct-json-null",
            toolName: "bash",
            type: "tool-result",
          },
        ],
        role: "tool",
      },
    ]);
  });

  it("returns an empty prompt for non-array input", () => {
    expect(normalizePromptMessages(undefined as never)).toEqual([]);
  });
});
