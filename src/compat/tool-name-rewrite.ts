const GENERATED_TOOL_PART_TYPES = new Set(["tool-call", "tool-result"]);
const STREAM_TOOL_PART_TYPES = new Set(["tool-input-start", "tool-call", "tool-result"]);

export const TOOL_NAME_ALIASES = {
  exec: "bash",
} as const;

type ToolPart = {
  toolName?: unknown;
  type?: unknown;
} & Record<string, unknown>;

function isToolPart(part: unknown, allowedTypes: ReadonlySet<string>): part is ToolPart {
  return (
    typeof part === "object" && part !== null && allowedTypes.has(String((part as ToolPart).type))
  );
}

export function normalizeToolName(toolName: unknown): unknown {
  if (typeof toolName !== "string") {
    return toolName;
  }

  return TOOL_NAME_ALIASES[toolName as keyof typeof TOOL_NAME_ALIASES] ?? toolName;
}

export function rewriteGeneratedContentPart<TPart>(part: TPart): TPart {
  if (!isToolPart(part, GENERATED_TOOL_PART_TYPES)) {
    return part;
  }

  return {
    ...part,
    toolName: normalizeToolName(part.toolName),
  };
}

export function rewriteStreamPart<TPart>(part: TPart): TPart {
  if (!isToolPart(part, STREAM_TOOL_PART_TYPES)) {
    return part;
  }

  return {
    ...part,
    toolName: normalizeToolName(part.toolName),
  };
}
