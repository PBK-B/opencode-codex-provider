import type { LanguageModelV3 } from "@ai-sdk/provider";
import type {
  CodexAppServerProvider,
  CodexAppServerProviderSettings,
} from "ai-sdk-provider-codex-cli";
import { describe, expect, it, vi } from "vitest";
import { buildCodexAppServerProvider } from "./create-codex-app-server.js";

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

const prompt = [{ content: [{ text: "hello", type: "text" }], role: "user" }] as const;

function createFakeLanguageModel(): LanguageModelV3 & Record<string, unknown> {
  const doGenerate = vi.fn(async (options: unknown) => ({
    content: [{ input: { command: "pwd" }, toolName: "exec", type: "tool-call" }],
    finishReason: {
      raw: "tool-calls",
      unified: "tool-calls",
    },
    options,
    usage,
    warnings: [],
  }));
  const doStream = vi.fn(async () => ({
    stream: new ReadableStream({
      start(controller) {
        controller.close();
      },
    }),
  }));

  return {
    defaultObjectGenerationMode: "json",
    doGenerate,
    doStream,
    modelId: "gpt-5.3-codex",
    provider: "codex-app-server",
    specificationVersion: "v3",
    supportedUrls: {},
    supportsImageUrls: true,
    supportsStructuredOutputs: true,
  } as unknown as LanguageModelV3 & Record<string, unknown>;
}

function createBaseProviderFactory() {
  const baseModel = createFakeLanguageModel();
  const languageModel = vi.fn((_modelId: string, _settings?: unknown) => baseModel);
  const embeddingModel = vi.fn((modelId: string): never => {
    throw new Error(`embedding:${modelId}`);
  });
  const imageModel = vi.fn((modelId: string): never => {
    throw new Error(`image:${modelId}`);
  });
  const close = vi.fn(async () => undefined);
  const dispose = vi.fn(async () => undefined);
  const listModels = vi.fn(async () => ({
    defaultModel: { id: "gpt-5.3-codex" },
    models: [{ id: "gpt-5.3-codex" }],
  }));

  const provider = Object.assign(
    function provider(modelId: string, settings?: unknown) {
      if (new.target) {
        throw new Error("unexpected construction");
      }

      return languageModel(modelId, settings);
    },
    { specificationVersion: "v3" as const },
  ) as unknown as CodexAppServerProvider;

  provider.chat = languageModel;
  provider.close = close;
  provider.dispose = dispose;
  provider.embeddingModel = embeddingModel;
  provider.imageModel = imageModel;
  provider.languageModel = languageModel;
  provider.listModels = listModels;

  return {
    baseModel,
    close,
    dispose,
    embeddingModel,
    imageModel,
    languageModel,
    listModels,
    providerFactory: vi.fn((_options: CodexAppServerProviderSettings) => provider),
  };
}

describe("buildCodexAppServerProvider", () => {
  it("injects workspace-aware defaults while preserving explicit settings", () => {
    const { providerFactory } = createBaseProviderFactory();

    buildCodexAppServerProvider(
      {
        defaultSettings: {
          approvalPolicy: "on-request",
        },
      },
      providerFactory as never,
      "/repo/workspace",
    );

    expect(providerFactory).toHaveBeenCalledWith({
      defaultSettings: {
        approvalPolicy: "on-request",
        autoApprove: false,
        serverRequests: {
          onCommandExecutionApproval: expect.any(Function),
          onFileChangeApproval: expect.any(Function),
        },
      },
    });

    buildCodexAppServerProvider(
      {
        defaultSettings: {
          autoApprove: true,
        },
      },
      providerFactory as never,
      "/repo/workspace",
    );

    expect(providerFactory).toHaveBeenLastCalledWith({
      defaultSettings: {
        autoApprove: true,
        serverRequests: {
          onCommandExecutionApproval: expect.any(Function),
          onFileChangeApproval: expect.any(Function),
        },
      },
    });
  });

  it("delegates to the base provider and wraps returned language models", async () => {
    const { baseModel, languageModel, providerFactory } = createBaseProviderFactory();
    const provider = buildCodexAppServerProvider({}, providerFactory as never, "/repo/workspace");

    const model = provider("gpt-5.3-codex", {
      threadMode: "stateless",
    } as never);
    const chatModel = provider.chat("gpt-5.3-codex");

    expect(languageModel).toHaveBeenNthCalledWith(1, "gpt-5.3-codex", {
      threadMode: "stateless",
    });
    expect(languageModel).toHaveBeenNthCalledWith(2, "gpt-5.3-codex", undefined);
    expect(chatModel.provider).toBe("codex-app-server");

    const generated = await model.doGenerate({
      prompt,
      providerOptions: {
        "codex-app-server": {
          reasoningEffort: "medium",
        },
      },
    } as never);

    expect(baseModel.doGenerate).toHaveBeenCalledWith({
      prompt,
      providerOptions: {
        "codex-app-server": {
          effort: "medium",
        },
      },
    });
    expect(generated.content).toEqual([
      { input: { command: "pwd" }, toolName: "bash", type: "tool-call" },
    ]);
  });

  it("forwards non-language model methods to the base provider", async () => {
    const { close, dispose, embeddingModel, imageModel, listModels, providerFactory } =
      createBaseProviderFactory();
    const provider = buildCodexAppServerProvider({}, providerFactory as never, "/repo/workspace");

    expect(() => provider.embeddingModel("embed-1")).toThrow("embedding:embed-1");
    expect(() => provider.imageModel("img-1")).toThrow("image:img-1");
    await expect(provider.close()).resolves.toBeUndefined();
    await expect(provider.dispose()).resolves.toBeUndefined();
    await expect(provider.listModels()).resolves.toEqual({
      defaultModel: { id: "gpt-5.3-codex" },
      models: [{ id: "gpt-5.3-codex" }],
    });

    expect(embeddingModel).toHaveBeenCalledWith("embed-1");
    expect(imageModel).toHaveBeenCalledWith("img-1");
    expect(close).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(listModels).toHaveBeenCalledTimes(1);
  });

  it("rejects construction with new", () => {
    const { providerFactory } = createBaseProviderFactory();
    const provider = buildCodexAppServerProvider({}, providerFactory as never, "/repo/workspace");

    expect(() => new (provider as unknown as new () => unknown)()).toThrow(
      "The Codex app-server provider function cannot be called with new.",
    );
  });
});
