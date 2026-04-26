import { describe, expect, it, vi } from "vitest";
import {
  buildWorkspaceAwareApprovalHandlers,
  decideCommandApproval,
  decideFileChangeApproval,
} from "./workspace-aware-approval.js";

const workspaceRoot = "/repo/workspace";

describe("workspace-aware approvals", () => {
  it("accepts command approvals inside the workspace", () => {
    expect(
      decideCommandApproval(
        {
          method: "item/commandExecution/requestApproval",
          params: { cwd: "/repo/workspace/project" },
        } as never,
        workspaceRoot,
      ),
    ).toEqual({ decision: "acceptForSession" });
  });

  it("falls back to the workspace root when command cwd is missing", () => {
    expect(
      decideCommandApproval(
        {
          method: "item/commandExecution/requestApproval",
          params: {},
        } as never,
        workspaceRoot,
      ),
    ).toEqual({ decision: "acceptForSession" });
  });

  it("accepts command approvals when params are missing entirely", () => {
    expect(
      decideCommandApproval(
        {
          method: "item/commandExecution/requestApproval",
        } as never,
        workspaceRoot,
      ),
    ).toEqual({ decision: "acceptForSession" });
  });

  it("declines command approvals outside the workspace or when network access is requested", () => {
    expect(
      decideCommandApproval(
        {
          method: "item/commandExecution/requestApproval",
          params: { cwd: "/repo/elsewhere" },
        } as never,
        workspaceRoot,
      ),
    ).toEqual({ decision: "decline" });

    expect(
      decideCommandApproval(
        {
          method: "item/commandExecution/requestApproval",
          params: {
            cwd: "/repo/workspace/project",
            networkApprovalContext: { host: "example.com" },
          },
        } as never,
        workspaceRoot,
      ),
    ).toEqual({ decision: "decline" });

    expect(
      decideCommandApproval(
        {
          method: "item/commandExecution/requestApproval",
          params: {
            cwd: "/repo/workspace/project",
            proposedExecpolicyAmendment: { allow: ["python"] },
          },
        } as never,
        workspaceRoot,
      ),
    ).toEqual({ decision: "decline" });
  });

  it("accepts or declines file change approvals based on grantRoot", () => {
    expect(
      decideFileChangeApproval(
        {
          method: "item/fileChange/requestApproval",
          params: { grantRoot: "/repo/workspace/project" },
        } as never,
        workspaceRoot,
      ),
    ).toEqual({ decision: "acceptForSession" });

    expect(
      decideFileChangeApproval(
        {
          method: "item/fileChange/requestApproval",
          params: { grantRoot: "/repo/elsewhere" },
        } as never,
        workspaceRoot,
      ),
    ).toEqual({ decision: "decline" });
  });

  it("falls back to the workspace root when grantRoot is missing", () => {
    expect(
      decideFileChangeApproval(
        {
          method: "item/fileChange/requestApproval",
          params: {},
        } as never,
        workspaceRoot,
      ),
    ).toEqual({ decision: "acceptForSession" });
  });

  it("preserves explicit handler decisions and keeps unrelated handlers intact", async () => {
    const onSkillApproval = vi.fn();
    const handlers = buildWorkspaceAwareApprovalHandlers(
      {
        onCommandExecutionApproval: vi.fn(async () => ({
          decision: "decline" as const,
        })),
        onSkillApproval,
      },
      workspaceRoot,
    );

    await expect(
      handlers.onCommandExecutionApproval?.({
        method: "item/commandExecution/requestApproval",
        params: { cwd: "/repo/workspace/project" },
      } as never),
    ).resolves.toEqual({ decision: "decline" });

    expect(handlers.onSkillApproval).toBe(onSkillApproval);
  });

  it("preserves explicit file change handler decisions", async () => {
    const handlers = buildWorkspaceAwareApprovalHandlers(
      {
        onFileChangeApproval: vi.fn(async () => ({
          decision: "acceptForSession" as const,
        })),
      },
      workspaceRoot,
    );

    await expect(
      handlers.onFileChangeApproval?.({
        method: "item/fileChange/requestApproval",
        params: { grantRoot: "/repo/elsewhere" },
      } as never),
    ).resolves.toEqual({ decision: "acceptForSession" });
  });

  it("falls back to workspace rules when existing handlers return undefined", async () => {
    const handlers = buildWorkspaceAwareApprovalHandlers(
      {
        onCommandExecutionApproval: vi.fn(async () => undefined),
        onFileChangeApproval: vi.fn(async () => undefined),
      },
      workspaceRoot,
    );

    await expect(
      handlers.onCommandExecutionApproval?.({
        method: "item/commandExecution/requestApproval",
        params: { cwd: "/repo/workspace/project" },
      } as never),
    ).resolves.toEqual({ decision: "acceptForSession" });

    await expect(
      handlers.onFileChangeApproval?.({
        method: "item/fileChange/requestApproval",
        params: { grantRoot: "/repo/elsewhere" },
      } as never),
    ).resolves.toEqual({ decision: "decline" });
  });
});
