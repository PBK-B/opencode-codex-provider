import { normalizeToolName } from "./tool-name-rewrite.js";

type JsonRecord = Record<string, unknown>;

type ToolResultLike = {
  result?: unknown;
  toolName?: unknown;
  type?: unknown;
  providerMetadata?: unknown;
} & Record<string, unknown>;

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.length > 0);
}

function safeStringify(value: unknown): string {
  if (value === undefined) {
    return "";
  }

  try {
    const serialized = JSON.stringify(value);
    if (typeof serialized === "string") {
      return serialized;
    }
  } catch {}

  return String(value);
}

function normalizeToolResultOutput(result: unknown): string {
  if (typeof result === "string") {
    return result;
  }

  if (!isJsonRecord(result)) {
    return safeStringify(result);
  }

  return (
    firstString(
      result.output,
      result.aggregatedOutput,
      result.text,
      result.stdout,
      result.stderr,
      result.error,
    ) ?? safeStringify(result)
  );
}

function normalizeToolResultTitle(toolName: unknown, result: unknown): string {
  if (isJsonRecord(result)) {
    const title = firstString(result.title, result.command, result.tool, result.query);
    if (title !== undefined) {
      return title;
    }
  }

  const normalizedToolName = normalizeToolName(toolName);
  if (typeof normalizedToolName === "string" && normalizedToolName.length > 0) {
    return normalizedToolName;
  }

  return "tool";
}

function normalizeToolResultMetadata(result: unknown, providerMetadata: unknown): JsonRecord {
  const metadata: JsonRecord = {};

  if (isJsonRecord(providerMetadata)) {
    Object.assign(metadata, providerMetadata);
  }

  if (isJsonRecord(result)) {
    for (const key of ["command", "exitCode", "status", "tool", "query", "server"]) {
      if (Object.hasOwn(result, key)) {
        metadata[key] = result[key];
      }
    }
  }

  return metadata;
}

function isToolResultLike(part: unknown): part is ToolResultLike {
  return isJsonRecord(part) && part.type === "tool-result";
}

function isOpencodeToolResultEnvelope(value: unknown): value is {
  output: string;
  title: string;
  metadata: JsonRecord;
  attachments?: unknown;
} {
  return (
    isJsonRecord(value) &&
    typeof value.output === "string" &&
    typeof value.title === "string" &&
    isJsonRecord(value.metadata) &&
    (!Object.hasOwn(value, "attachments") || Array.isArray(value.attachments))
  );
}

function normalizeToolResultEnvelope(part: ToolResultLike): ToolResultLike {
  if (!Object.hasOwn(part, "result") || isOpencodeToolResultEnvelope(part.result)) {
    return part;
  }

  return {
    ...part,
    result: {
      metadata: normalizeToolResultMetadata(part.result, part.providerMetadata),
      output: normalizeToolResultOutput(part.result),
      title: normalizeToolResultTitle(part.toolName, part.result),
    },
  };
}

export function normalizeGeneratedToolResultPart<TPart>(part: TPart): TPart {
  if (!isToolResultLike(part)) {
    return part;
  }

  return normalizeToolResultEnvelope(part) as TPart;
}

export function normalizeStreamToolResultPart<TPart>(part: TPart): TPart {
  if (!isToolResultLike(part)) {
    return part;
  }

  return normalizeToolResultEnvelope(part) as TPart;
}
