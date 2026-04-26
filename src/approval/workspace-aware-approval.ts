import type { CodexAppServerRequestHandlers } from "ai-sdk-provider-codex-cli";
import { isPathInsideRoot } from "../utils/path.js";

type CommandApprovalHandler = NonNullable<
  CodexAppServerRequestHandlers["onCommandExecutionApproval"]
>;
type CommandApprovalRequest = Parameters<CommandApprovalHandler>[0];
type CommandApprovalResponse = Awaited<ReturnType<CommandApprovalHandler>>;

type FileChangeApprovalHandler = NonNullable<CodexAppServerRequestHandlers["onFileChangeApproval"]>;
type FileChangeApprovalRequest = Parameters<FileChangeApprovalHandler>[0];
type FileChangeApprovalResponse = Awaited<ReturnType<FileChangeApprovalHandler>>;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

export function decideCommandApproval(
  request: CommandApprovalRequest,
  workspaceRoot: string,
): CommandApprovalResponse {
  const { networkApprovalContext, proposedExecpolicyAmendment } = request.params ?? {};

  if (networkApprovalContext != null || proposedExecpolicyAmendment != null) {
    return { decision: "decline" };
  }

  const commandCwd = isNonEmptyString(request.params?.cwd) ? request.params.cwd : workspaceRoot;

  return isPathInsideRoot(commandCwd, workspaceRoot)
    ? { decision: "acceptForSession" }
    : { decision: "decline" };
}

export function decideFileChangeApproval(
  request: FileChangeApprovalRequest,
  workspaceRoot: string,
): FileChangeApprovalResponse {
  const grantRoot = isNonEmptyString(request.params?.grantRoot)
    ? request.params.grantRoot
    : workspaceRoot;

  return isPathInsideRoot(grantRoot, workspaceRoot)
    ? { decision: "acceptForSession" }
    : { decision: "decline" };
}

export function buildWorkspaceAwareApprovalHandlers(
  existingHandlers: CodexAppServerRequestHandlers | undefined,
  workspaceRoot: string,
): CodexAppServerRequestHandlers {
  return {
    ...existingHandlers,
    async onCommandExecutionApproval(request) {
      const existingDecision = await existingHandlers?.onCommandExecutionApproval?.(request);
      if (existingDecision !== undefined) {
        return existingDecision;
      }

      return decideCommandApproval(request, workspaceRoot);
    },
    async onFileChangeApproval(request) {
      const existingDecision = await existingHandlers?.onFileChangeApproval?.(request);
      if (existingDecision !== undefined) {
        return existingDecision;
      }

      return decideFileChangeApproval(request, workspaceRoot);
    },
  };
}
