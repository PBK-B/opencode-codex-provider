import { normalizeToolName } from "../compat/tool-name-rewrite.js";

type JsonRecord = Record<string, unknown>;

type SessionMessage = {
  info?: unknown;
  parts?: unknown;
} & Record<string, unknown>;

type SessionMessagesOutput = {
  messages: SessionMessage[];
};

type SessionPluginHooks = {
  "experimental.chat.messages.transform"?: (_input: {}, output: SessionMessagesOutput) => Promise<void>;
};

type SessionPluginModule = {
  id: string;
  server: (_input: unknown, _options?: Record<string, unknown>) => Promise<SessionPluginHooks>;
};

const MISSING_TOOL_OUTPUT = "[Tool output omitted from saved session history]";

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function firstString(...values: unknown[]): string | undefined {
  return values.find((value): value is string => typeof value === "string" && value.length > 0);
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

function truncateText(value: string, maxLength = 160): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength - 3)}...`;
}

function buildMissingToolOutput(toolName: unknown, input: unknown): string {
  let command: string | undefined;
  if (isJsonRecord(input)) {
    command = firstString(input.command);
  }

  if (command !== undefined) {
    return `[Tool output omitted from saved session history for command: ${truncateText(command)}]`;
  }

  if (typeof toolName === "string" && toolName.length > 0) {
    return `[Tool output omitted from saved session history for tool: ${toolName}]`;
  }

  return MISSING_TOOL_OUTPUT;
}

function normalizeCompletedToolPart(part: unknown): void {
  if (!isJsonRecord(part) || part.type !== "tool" || !isJsonRecord(part.state) || part.state.status !== "completed") {
    return;
  }

  const normalizedToolName = normalizeToolName(part.tool);
  const state = part.state;
  const input = isJsonRecord(state.input) ? state.input : {};
  const output =
    state.output === undefined
      ? buildMissingToolOutput(normalizedToolName, input)
      : typeof state.output === "string"
        ? state.output
        : safeStringify(state.output);

  part.tool = normalizedToolName;
  part.state = {
    ...state,
    input,
    metadata: isJsonRecord(state.metadata) ? state.metadata : {},
    output,
    title: firstString(state.title, input.command, normalizedToolName) ?? "tool",
  };
}

function normalizeSessionMessages(messages: SessionMessage[]): void {
  for (const message of messages) {
    const parts = Array.isArray(message.parts) ? message.parts : [];
    for (const part of parts) {
      normalizeCompletedToolPart(part);
    }
  }
}

export const opencodeSessionPlugin: SessionPluginModule = {
  id: "@zmide/opencode-codex-provider",
  async server() {
    return {
      async "experimental.chat.messages.transform"(_input, output) {
        normalizeSessionMessages(output.messages);
      },
    };
  },
};

export default opencodeSessionPlugin;
