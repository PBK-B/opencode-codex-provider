import { afterEach, describe, expect, it, vi } from "vitest";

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

type MockBaseModule = {
  __mock: {
    baseModel: {
      doGenerate: ReturnType<typeof vi.fn>;
    };
    createCodexAppServer: ReturnType<typeof vi.fn>;
    languageModel: ReturnType<typeof vi.fn>;
  };
};

vi.mock("ai-sdk-provider-codex-cli", () => {
  const baseModel = {
    doGenerate: vi.fn(async (options: unknown) => ({
      content: [{ input: { command: "pwd" }, toolName: "exec", type: "tool-call" }],
      finishReason: {
        raw: "tool-calls",
        unified: "tool-calls" as const,
      },
      options,
      usage,
      warnings: [],
    })),
    doStream: vi.fn(async () => ({
      stream: new ReadableStream({
        start(controller) {
          controller.close();
        },
      }),
    })),
    modelId: "gpt-5.3-codex",
    provider: "codex-app-server",
    specificationVersion: "v3" as const,
    supportedUrls: {},
  };

  const languageModel = vi.fn((_modelId: string, _settings?: unknown) => baseModel);
  const baseProvider = Object.assign(
    function provider(modelId: string, settings?: unknown) {
      if (new.target) {
        throw new Error("unexpected construction");
      }

      return languageModel(modelId, settings);
    },
    { specificationVersion: "v3" as const },
  ) as unknown as {
    specificationVersion: "v3";
    languageModel: typeof languageModel;
    chat: typeof languageModel;
    embeddingModel: (modelId: string) => never;
    imageModel: (modelId: string) => never;
    close: () => Promise<void>;
    dispose: () => Promise<void>;
    listModels: () => Promise<{ models: Array<{ id: string }> }>;
  };

  baseProvider.languageModel = languageModel;
  baseProvider.chat = languageModel;
  baseProvider.embeddingModel = (modelId: string) => {
    throw new Error(`embedding:${modelId}`);
  };
  baseProvider.imageModel = (modelId: string) => {
    throw new Error(`image:${modelId}`);
  };
  baseProvider.close = async () => undefined;
  baseProvider.dispose = async () => undefined;
  baseProvider.listModels = async () => ({ models: [{ id: "gpt-5.3-codex" }] });

  const createCodexAppServer = vi.fn(() => baseProvider);

  return {
    __mock: {
      baseModel,
      createCodexAppServer,
      languageModel,
    },
    createCodexAppServer,
  };
});

import { createCodexAppServer } from "./create-codex-app-server.js";

afterEach(() => {
  vi.clearAllMocks();
});

describe("createCodexAppServer", () => {
  it("uses the upstream factory by default", async () => {
    const provider = createCodexAppServer({
      defaultSettings: {
        approvalPolicy: "on-request",
      },
    });
    const baseModule = (await import("ai-sdk-provider-codex-cli")) as unknown as MockBaseModule;

    expect(baseModule.__mock.createCodexAppServer).toHaveBeenCalledWith({
      defaultSettings: {
        approvalPolicy: "on-request",
        autoApprove: false,
        serverRequests: {
          onCommandExecutionApproval: expect.any(Function),
          onFileChangeApproval: expect.any(Function),
        },
      },
    });

    const model = provider("gpt-5.3-codex");
    await model.doGenerate({
      prompt,
      providerOptions: {
        "codex-app-server": {
          reasoningEffort: "medium",
        },
      },
    } as never);

    expect(baseModule.__mock.languageModel).toHaveBeenCalledWith("gpt-5.3-codex", undefined);
    expect(baseModule.__mock.baseModel.doGenerate).toHaveBeenCalledWith({
      prompt,
      providerOptions: {
        "codex-app-server": {
          effort: "medium",
        },
      },
    });
  });
});
