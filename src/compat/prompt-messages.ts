import type {
  LanguageModelV3Message,
  LanguageModelV3Prompt,
  LanguageModelV3ToolResultOutput,
  SharedV3ProviderOptions,
} from "@ai-sdk/provider";
import { normalizeToolName } from "./tool-name-rewrite.js";

type JsonRecord = Record<string, unknown>;
type ProviderOptions = SharedV3ProviderOptions;
type UserMessage = Extract<LanguageModelV3Message, { role: "user" }>;
type AssistantMessage = Extract<LanguageModelV3Message, { role: "assistant" }>;
type ToolMessage = Extract<LanguageModelV3Message, { role: "tool" }>;
type UserContentPart = UserMessage["content"][number];
type AssistantContentPart = AssistantMessage["content"][number];
type ToolContentPart = ToolMessage["content"][number];
type TextContentPart = Extract<UserContentPart | AssistantContentPart, { type: "text" }>;
type FileContentPart = Extract<UserContentPart | AssistantContentPart, { type: "file" }>;
type ReasoningContentPart = Extract<AssistantContentPart, { type: "reasoning" }>;
type ToolCallContentPart = Extract<AssistantContentPart, { type: "tool-call" }>;
type ToolResultContentPart = Extract<AssistantContentPart, { type: "tool-result" }>;
type ToolApprovalResponseContentPart = Extract<ToolContentPart, { type: "tool-approval-response" }>;

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toProviderOptions(value: unknown): ProviderOptions | undefined {
  return isJsonRecord(value) ? (value as ProviderOptions) : undefined;
}

function withProviderOptions<TValue extends object>(
  value: TValue,
  providerOptions: ProviderOptions | undefined,
): TValue & { providerOptions?: ProviderOptions } {
  if (providerOptions === undefined) {
    return value;
  }

  return {
    ...value,
    providerOptions,
  };
}

function safeStringify(value: unknown): string {
  try {
    const serialized = JSON.stringify(value);
    if (typeof serialized === "string") {
      return serialized;
    }
  } catch {}

  return String(value);
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.length > 0);
}

function normalizePromptToolName(toolName: unknown): string | undefined {
  if (typeof toolName !== "string") {
    return undefined;
  }

  return normalizeToolName(toolName) as string;
}

function resolvePromptMessage(message: unknown): {
  role: unknown;
  content: unknown;
  providerOptions?: ProviderOptions;
} | undefined {
  if (!isJsonRecord(message)) {
    return undefined;
  }

  const info = isJsonRecord(message.info) ? message.info : undefined;

  return {
    content: Object.hasOwn(message, "content") ? message.content : message.parts,
    providerOptions: toProviderOptions(message.providerOptions ?? info?.providerOptions),
    role: message.role ?? info?.role,
  };
}

function extractTextValue(part: unknown): string | undefined {
  if (!isJsonRecord(part)) {
    return undefined;
  }

  return firstString(part.text, part.value);
}

function extractSystemContent(content: unknown): string | undefined {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    const parts = content.map(extractTextValue).filter((part): part is string => part !== undefined);
    return parts.length > 0 ? parts.join("\n") : undefined;
  }

  if (content === undefined || content === null) {
    return undefined;
  }

  return safeStringify(content);
}

function normalizeTextPart(part: unknown): TextContentPart | undefined {
  if (!isJsonRecord(part) || part.type !== "text" || typeof part.text !== "string") {
    return undefined;
  }

  return withProviderOptions(
    {
      text: part.text,
      type: "text" as const,
    },
    toProviderOptions(part.providerOptions),
  );
}

function normalizeReasoningPart(part: unknown): ReasoningContentPart | undefined {
  if (!isJsonRecord(part) || part.type !== "reasoning" || typeof part.text !== "string") {
    return undefined;
  }

  return withProviderOptions(
    {
      text: part.text,
      type: "reasoning" as const,
    },
    toProviderOptions(part.providerOptions),
  );
}

function describeFileAttachment(part: JsonRecord, mediaType: string, filename: string | undefined): string {
  const label = filename ?? firstString(part.url, part.data, mediaType);
  return `[file attachment: ${label}]`;
}

function normalizeFilePart(part: unknown): TextContentPart | FileContentPart | undefined {
  if (!isJsonRecord(part) || part.type !== "file") {
    return undefined;
  }

  const mediaType = firstString(part.mediaType, part.mime);
  if (mediaType === undefined) {
    return undefined;
  }

  const providerOptions = toProviderOptions(part.providerOptions);
  const filename = firstString(part.filename);
  const data = part.data instanceof Uint8Array || part.data instanceof URL ? part.data : undefined;
  const stringData = firstString(part.data, part.url);

  if (data !== undefined || stringData !== undefined) {
    return withProviderOptions(
      {
        ...(filename ? { filename } : {}),
        data: data ?? stringData!,
        mediaType,
        type: "file" as const,
      },
      providerOptions,
    );
  }

  return withProviderOptions(
    {
      text: describeFileAttachment(part, mediaType, filename),
      type: "text" as const,
    },
    providerOptions,
  );
}

function normalizeToolResultOutput(output: unknown): LanguageModelV3ToolResultOutput {
  if (isJsonRecord(output) && typeof output.type === "string") {
    const providerOptions = toProviderOptions(output.providerOptions);

    if ((output.type === "text" || output.type === "error-text") && typeof output.value === "string") {
      return withProviderOptions(
        {
          type: output.type,
          value: output.value,
        },
        providerOptions,
      );
    }

    if (output.type === "json" || output.type === "error-json") {
      return withProviderOptions(
        {
          type: output.type,
          value: (output.value ?? null) as never,
        },
        providerOptions,
      );
    }

    if (output.type === "execution-denied") {
      return withProviderOptions(
        {
          ...(typeof output.reason === "string" ? { reason: output.reason } : {}),
          type: "execution-denied" as const,
        },
        providerOptions,
      );
    }

    if (output.type === "content" && Array.isArray(output.value)) {
      return withProviderOptions(
        {
          type: "content" as const,
          value: output.value as Extract<LanguageModelV3ToolResultOutput, { type: "content" }>["value"],
        },
        providerOptions,
      );
    }
  }

  if (typeof output === "string") {
    return {
      type: "text",
      value: output,
    };
  }

  return {
    type: "text",
    value: safeStringify(output),
  };
}

function normalizeToolCallPart(part: unknown): ToolCallContentPart | undefined {
  if (!isJsonRecord(part) || part.type !== "tool-call") {
    return undefined;
  }

  const toolCallId = firstString(part.toolCallId, part.callID, part.id);
  const toolName = normalizePromptToolName(part.toolName ?? part.tool);

  if (toolCallId === undefined || toolName === undefined || !Object.hasOwn(part, "input")) {
    return undefined;
  }

  return withProviderOptions(
    {
      ...(typeof part.providerExecuted === "boolean"
        ? { providerExecuted: part.providerExecuted }
        : {}),
      input: part.input,
      toolCallId,
      toolName,
      type: "tool-call" as const,
    },
    toProviderOptions(part.providerOptions),
  );
}

function normalizeToolResultPart(part: unknown): ToolResultContentPart | undefined {
  if (!isJsonRecord(part) || part.type !== "tool-result") {
    return undefined;
  }

  const toolCallId = firstString(part.toolCallId, part.callID, part.id);
  const toolName = normalizePromptToolName(part.toolName ?? part.tool);

  if (toolCallId === undefined || toolName === undefined || !Object.hasOwn(part, "output")) {
    return undefined;
  }

  return withProviderOptions(
    {
      output: normalizeToolResultOutput(part.output),
      toolCallId,
      toolName,
      type: "tool-result" as const,
    },
    toProviderOptions(part.providerOptions),
  );
}

function normalizeToolApprovalResponsePart(part: unknown): ToolApprovalResponseContentPart | undefined {
  if (
    !isJsonRecord(part) ||
    part.type !== "tool-approval-response" ||
    typeof part.approvalId !== "string" ||
    typeof part.approved !== "boolean"
  ) {
    return undefined;
  }

  return withProviderOptions(
    {
      ...(typeof part.reason === "string" ? { reason: part.reason } : {}),
      approvalId: part.approvalId,
      approved: part.approved,
      type: "tool-approval-response" as const,
    },
    toProviderOptions(part.providerOptions),
  );
}

function normalizeLegacyToolPart(part: unknown): Array<ToolCallContentPart | ToolResultContentPart> {
  if (!isJsonRecord(part) || part.type !== "tool" || !isJsonRecord(part.state)) {
    return [];
  }

  const toolCallId = firstString(part.callID, part.id);
  const toolName = normalizePromptToolName(part.tool);
  if (toolCallId === undefined || toolName === undefined) {
    return [];
  }

  const providerOptions = toProviderOptions(part.providerOptions);
  const nextParts: Array<ToolCallContentPart | ToolResultContentPart> = [];

  if (Object.hasOwn(part.state, "input")) {
    nextParts.push(
      withProviderOptions(
        {
          input: part.state.input,
          toolCallId,
          toolName,
          type: "tool-call" as const,
        },
        providerOptions,
      ),
    );
  }

  if (part.state.status === "completed" && Object.hasOwn(part.state, "output")) {
    nextParts.push(
      withProviderOptions(
        {
          output: normalizeToolResultOutput(part.state.output),
          toolCallId,
          toolName,
          type: "tool-result" as const,
        },
        providerOptions,
      ),
    );
  }

  return nextParts;
}

function isToolContentPart(part: ToolCallContentPart | ToolResultContentPart): part is ToolResultContentPart {
  return part.type === "tool-result";
}

function normalizeUserContent(content: unknown): UserMessage["content"] {
  if (typeof content === "string") {
    return [{ text: content, type: "text" }];
  }

  if (!Array.isArray(content)) {
    return [];
  }

  const nextParts: UserMessage["content"] = [];

  for (const part of content) {
    const textPart = normalizeTextPart(part);
    if (textPart !== undefined) {
      nextParts.push(textPart);
      continue;
    }

    const filePart = normalizeFilePart(part);
    if (filePart !== undefined) {
      nextParts.push(filePart);
    }
  }

  return nextParts;
}

function normalizeAssistantContent(content: unknown): AssistantMessage["content"] {
  if (typeof content === "string") {
    return [{ text: content, type: "text" }];
  }

  if (!Array.isArray(content)) {
    return [];
  }

  const nextParts: AssistantMessage["content"] = [];

  for (const part of content) {
    const textPart = normalizeTextPart(part);
    if (textPart !== undefined) {
      nextParts.push(textPart);
      continue;
    }

    const reasoningPart = normalizeReasoningPart(part);
    if (reasoningPart !== undefined) {
      nextParts.push(reasoningPart);
      continue;
    }

    const filePart = normalizeFilePart(part);
    if (filePart !== undefined) {
      nextParts.push(filePart);
      continue;
    }

    const toolCallPart = normalizeToolCallPart(part);
    if (toolCallPart !== undefined) {
      nextParts.push(toolCallPart);
      continue;
    }

    const toolResultPart = normalizeToolResultPart(part);
    if (toolResultPart !== undefined) {
      nextParts.push(toolResultPart);
      continue;
    }

    nextParts.push(...normalizeLegacyToolPart(part));
  }

  return nextParts;
}

function normalizeToolContent(content: unknown): ToolMessage["content"] {
  if (!Array.isArray(content)) {
    return [];
  }

  const nextParts: ToolMessage["content"] = [];

  for (const part of content) {
    const toolResultPart = normalizeToolResultPart(part);
    if (toolResultPart !== undefined) {
      nextParts.push(toolResultPart);
      continue;
    }

    const approvalResponsePart = normalizeToolApprovalResponsePart(part);
    if (approvalResponsePart !== undefined) {
      nextParts.push(approvalResponsePart);
      continue;
    }

    nextParts.push(...normalizeLegacyToolPart(part).filter(isToolContentPart));
  }

  return nextParts;
}

function normalizePromptMessage(message: unknown): LanguageModelV3Message | undefined {
  const resolved = resolvePromptMessage(message);
  if (resolved === undefined) {
    return undefined;
  }

  if (resolved.role === "system") {
    const content = extractSystemContent(resolved.content);
    return content === undefined
      ? undefined
      : withProviderOptions(
          {
            content,
            role: "system" as const,
          },
          resolved.providerOptions,
        );
  }

  if (resolved.role === "user") {
    const content = normalizeUserContent(resolved.content);
    return content.length === 0
      ? undefined
      : withProviderOptions(
          {
            content,
            role: "user" as const,
          },
          resolved.providerOptions,
        );
  }

  if (resolved.role === "assistant") {
    const content = normalizeAssistantContent(resolved.content);
    return content.length === 0
      ? undefined
      : withProviderOptions(
          {
            content,
            role: "assistant" as const,
          },
          resolved.providerOptions,
        );
  }

  if (resolved.role === "tool") {
    const content = normalizeToolContent(resolved.content);
    return content.length === 0
      ? undefined
      : withProviderOptions(
          {
            content,
            role: "tool" as const,
          },
          resolved.providerOptions,
        );
  }

  return undefined;
}

export function normalizePromptMessages(prompt: LanguageModelV3Prompt): LanguageModelV3Prompt {
  if (!Array.isArray(prompt)) {
    return [];
  }

  const nextPrompt: LanguageModelV3Prompt = [];

  for (const message of prompt) {
    const normalizedMessage = normalizePromptMessage(message);
    if (normalizedMessage !== undefined) {
      nextPrompt.push(normalizedMessage);
    }
  }

  return nextPrompt;
}
