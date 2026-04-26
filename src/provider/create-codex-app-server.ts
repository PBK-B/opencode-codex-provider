import {
  createCodexAppServer as createBaseCodexAppServer,
  type CodexAppServerProvider,
  type CodexAppServerProviderSettings,
} from "ai-sdk-provider-codex-cli";
import { buildWorkspaceAwareApprovalHandlers } from "../approval/workspace-aware-approval.js";
import { wrapLanguageModel } from "./wrap-language-model.js";

type BaseProviderFactory = typeof createBaseCodexAppServer;
type ModelId = Parameters<CodexAppServerProvider["languageModel"]>[0];
type ModelSettings = Parameters<CodexAppServerProvider["languageModel"]>[1];

export function buildCodexAppServerProvider(
  options: CodexAppServerProviderSettings = {},
  createBaseProvider: BaseProviderFactory = createBaseCodexAppServer,
  workspaceRoot = process.cwd(),
): CodexAppServerProvider {
  const nextOptions: CodexAppServerProviderSettings = {
    ...options,
    defaultSettings: {
      ...options.defaultSettings,
      autoApprove: options.defaultSettings?.autoApprove ?? false,
      serverRequests: buildWorkspaceAwareApprovalHandlers(
        options.defaultSettings?.serverRequests,
        workspaceRoot,
      ),
    },
  };

  const baseProvider = createBaseProvider(nextOptions);

  const createWrappedLanguageModel = (modelId: ModelId, settings?: ModelSettings) =>
    wrapLanguageModel(baseProvider.languageModel(modelId, settings));

  const provider = Object.assign(
    function provider(modelId: ModelId, settings?: ModelSettings) {
      if (new.target) {
        throw new Error("The Codex app-server provider function cannot be called with new.");
      }

      return createWrappedLanguageModel(modelId, settings);
    },
    { specificationVersion: baseProvider.specificationVersion },
  ) as unknown as CodexAppServerProvider;

  provider.languageModel = createWrappedLanguageModel;
  provider.chat = createWrappedLanguageModel;
  provider.embeddingModel = baseProvider.embeddingModel.bind(baseProvider);
  provider.imageModel = baseProvider.imageModel.bind(baseProvider);
  provider.close = baseProvider.close.bind(baseProvider);
  provider.dispose = baseProvider.dispose.bind(baseProvider);
  provider.listModels = baseProvider.listModels.bind(baseProvider);

  return provider;
}

export function createCodexAppServer(
  options: CodexAppServerProviderSettings = {},
): CodexAppServerProvider {
  return buildCodexAppServerProvider(options);
}
