import { describe, expect, it } from "vitest";
import exportedPlugin, { createCodexAppServer as exportedCreateCodexAppServer } from "./index.js";
import { opencodeSessionPlugin } from "./plugin/opencode-session-plugin.js";
import { createCodexAppServer } from "./provider/create-codex-app-server.js";

describe("index exports", () => {
  it("re-exports createCodexAppServer", () => {
    expect(exportedCreateCodexAppServer).toBe(createCodexAppServer);
  });

  it("exports the opencode session plugin as default", () => {
    expect(exportedPlugin).toBe(opencodeSessionPlugin);
  });
});
