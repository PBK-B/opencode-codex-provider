import type { LanguageModelV3 } from "@ai-sdk/provider";
import { describe, expect, it, vi } from "vitest";
import { wrapLanguageModel } from "./wrap-language-model.js";

const prompt = [{ content: [{ text: "hello", type: "text" }], role: "user" }] as const;

const usage = {
  inputTokens: {
    cacheRead: 0,
    cacheWrite: 0,
    noCache: 1,
    total: 1,
  },
  outputTokens: {
    reasoning: 0,
    text: 1,
    total: 1,
  },
};

async function readStream(stream: ReadableStream<unknown>): Promise<unknown[]> {
  const reader = stream.getReader();
  const parts: unknown[] = [];

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      return parts;
    }

    parts.push(value);
  }
}

describe("wrapLanguageModel", () => {
  it("sanitizes provider options and rewrites generated tool names", async () => {
    const doGenerate = vi.fn(async (options: unknown) => ({
      content: [
        { text: "done", type: "text" },
        { input: { command: "pwd" }, toolName: "exec", type: "tool-call" },
        {
          result: {
            aggregatedOutput: "/repo\n",
            command: "/bin/zsh -lc pwd",
            exitCode: 0,
            status: "completed",
          },
          toolName: "exec",
          type: "tool-result",
        },
      ],
      finishReason: {
        raw: "stop",
        unified: "stop",
      },
      originalOptions: options,
      usage,
      warnings: [],
    }));

    const wrappedModel = wrapLanguageModel({
      defaultObjectGenerationMode: "json",
      doGenerate,
      doStream: vi.fn(),
      modelId: "gpt-5.3-codex",
      provider: "codex-app-server",
      specificationVersion: "v3",
      supportedUrls: {},
      supportsImageUrls: true,
      supportsStructuredOutputs: true,
    } as unknown as LanguageModelV3 & Record<string, unknown>);

    const result = await wrappedModel.doGenerate({
      prompt,
      providerOptions: {
        "codex-app-server": {
          include: ["reasoning"],
          reasoningEffort: "medium",
        },
      },
    } as never);

    expect(doGenerate).toHaveBeenCalledWith({
      prompt,
      providerOptions: {
        "codex-app-server": {
          effort: "medium",
        },
      },
    });
    expect(result.content).toEqual([
      { text: "done", type: "text" },
      { input: { command: "pwd" }, toolName: "bash", type: "tool-call" },
      {
        result: {
          metadata: {
            command: "/bin/zsh -lc pwd",
            exitCode: 0,
            status: "completed",
          },
          output: "/repo\n",
          title: "/bin/zsh -lc pwd",
        },
        toolName: "bash",
        type: "tool-result",
      },
    ]);
    expect(wrappedModel.modelId).toBe("gpt-5.3-codex");
    expect(wrappedModel.provider).toBe("codex-app-server");
  });

  it("sanitizes provider options and rewrites streamed tool names", async () => {
    const doStream = vi.fn(async (options: unknown) => ({
      originalOptions: options,
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({
            toolCallId: "call-1",
            toolName: "exec",
            type: "tool-input-start",
          });
          controller.enqueue({
            input: { command: "pwd" },
            toolName: "exec",
            type: "tool-call",
          });
          controller.enqueue({ textDelta: "done", type: "text-delta" });
          controller.enqueue({
            result: {
              aggregatedOutput: "/repo\n",
              command: "/bin/zsh -lc pwd",
              exitCode: 0,
              status: "completed",
            },
            toolName: "exec",
            type: "tool-result",
          });
          controller.close();
        },
      }),
    }));

    const wrappedModel = wrapLanguageModel({
      defaultObjectGenerationMode: "json",
      doGenerate: vi.fn(),
      doStream,
      modelId: "gpt-5.3-codex",
      provider: "codex-app-server",
      specificationVersion: "v3",
      supportedUrls: {},
      supportsImageUrls: true,
      supportsStructuredOutputs: true,
    } as unknown as LanguageModelV3 & Record<string, unknown>);

    const result = await wrappedModel.doStream({
      prompt,
      providerOptions: {
        "codex-app-server": {
          reasoningSummary: "concise",
          textVerbosity: "high",
        },
      },
    } as never);

    expect(doStream).toHaveBeenCalledWith({
      prompt,
      providerOptions: {
        "codex-app-server": {
          summary: "concise",
        },
      },
    });
    await expect(readStream(result.stream)).resolves.toEqual([
      { toolCallId: "call-1", toolName: "bash", type: "tool-input-start" },
      {
        input: { command: "pwd" },
        toolName: "bash",
        type: "tool-call",
      },
      { textDelta: "done", type: "text-delta" },
      {
        result: {
          metadata: {
            command: "/bin/zsh -lc pwd",
            exitCode: 0,
            status: "completed",
          },
          output: "/repo\n",
          title: "/bin/zsh -lc pwd",
        },
        toolName: "bash",
        type: "tool-result",
      },
    ]);
  });

  it("preserves pre-normalized opencode tool result envelopes", async () => {
    const doStream = vi.fn(async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({
            result: {
              metadata: { command: "/bin/zsh -lc pwd" },
              output: "/repo\n",
              title: "/bin/zsh -lc pwd",
            },
            toolCallId: "call-1",
            toolName: "exec",
            type: "tool-result",
          });
          controller.close();
        },
      }),
    }));

    const wrappedModel = wrapLanguageModel({
      defaultObjectGenerationMode: "json",
      doGenerate: vi.fn(),
      doStream,
      modelId: "gpt-5.3-codex",
      provider: "codex-app-server",
      specificationVersion: "v3",
      supportedUrls: {},
      supportsImageUrls: true,
      supportsStructuredOutputs: true,
    } as unknown as LanguageModelV3 & Record<string, unknown>);

    const result = await wrappedModel.doStream({
      prompt,
      providerOptions: {},
    } as never);

    await expect(readStream(result.stream)).resolves.toEqual([
      {
        result: {
          metadata: { command: "/bin/zsh -lc pwd" },
          output: "/repo\n",
          title: "/bin/zsh -lc pwd",
        },
        toolCallId: "call-1",
        toolName: "bash",
        type: "tool-result",
      },
    ]);
  });

  it("normalizes legacy session prompt messages before delegating", async () => {
    const doGenerate = vi.fn(async (options: unknown) => ({
      content: [{ text: "done", type: "text" }],
      finishReason: {
        raw: "stop",
        unified: "stop",
      },
      originalOptions: options,
      usage,
      warnings: [],
    }));

    const wrappedModel = wrapLanguageModel({
      defaultObjectGenerationMode: "json",
      doGenerate,
      doStream: vi.fn(),
      modelId: "gpt-5.3-codex",
      provider: "codex-app-server",
      specificationVersion: "v3",
      supportedUrls: {},
      supportsImageUrls: true,
      supportsStructuredOutputs: true,
    } as unknown as LanguageModelV3 & Record<string, unknown>);

    await wrappedModel.doGenerate({
      prompt: [
        {
          info: { role: "assistant" },
          parts: [
            { type: "step-start" },
            { text: "working", type: "text" },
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
          ],
        },
        {
          content: [{ text: "next turn", type: "text" }],
          role: "user",
        },
      ],
      providerOptions: {
        "codex-app-server": {
          reasoningEffort: "medium",
        },
      },
    } as never);

    expect(doGenerate).toHaveBeenCalledWith({
      prompt: [
        {
          content: [
            { text: "working", type: "text" },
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
          content: [{ text: "next turn", type: "text" }],
          role: "user",
        },
      ],
      providerOptions: {
        "codex-app-server": {
          effort: "medium",
        },
      },
    });
  });
});
