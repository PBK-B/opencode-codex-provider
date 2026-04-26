import type { LanguageModelV3 } from "@ai-sdk/provider";
import {
  normalizeGeneratedToolResultPart,
  normalizeStreamToolResultPart,
} from "../compat/provider-tool-result.js";
import { normalizePromptMessages } from "../compat/prompt-messages.js";
import { sanitizeProviderOptions } from "../compat/provider-options.js";
import { rewriteGeneratedContentPart, rewriteStreamPart } from "../compat/tool-name-rewrite.js";

type WrappedLanguageModel = LanguageModelV3 & Record<string, unknown>;
type GenerateOptions = Parameters<LanguageModelV3["doGenerate"]>[0];
type StreamOptions = Parameters<LanguageModelV3["doStream"]>[0];

export function wrapLanguageModel<TModel extends WrappedLanguageModel>(model: TModel): TModel {
  const wrappedModel = {
    ...model,
    async doGenerate(options: GenerateOptions) {
      const result = await model.doGenerate({
        ...options,
        prompt: normalizePromptMessages(options.prompt),
        providerOptions: sanitizeProviderOptions(options.providerOptions),
      });

      return {
        ...result,
        content: result.content.map((part) => normalizeGeneratedToolResultPart(rewriteGeneratedContentPart(part))),
      };
    },
    async doStream(options: StreamOptions) {
      const result = await model.doStream({
        ...options,
        prompt: normalizePromptMessages(options.prompt),
        providerOptions: sanitizeProviderOptions(options.providerOptions),
      });

      return {
        ...result,
        stream: result.stream.pipeThrough(
          new TransformStream({
            transform(part, controller) {
              controller.enqueue(normalizeStreamToolResultPart(rewriteStreamPart(part)));
            },
          }),
        ),
      };
    },
  };

  return wrappedModel as unknown as TModel;
}
