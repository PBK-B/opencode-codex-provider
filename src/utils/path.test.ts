import { describe, expect, it } from "vitest";
import { isPathInsideRoot } from "./path.js";

describe("isPathInsideRoot", () => {
  it("handles empty, equal, nested, and external paths", () => {
    expect(isPathInsideRoot("", "/repo/workspace")).toBe(false);
    expect(isPathInsideRoot("/repo/workspace", "/repo/workspace")).toBe(true);
    expect(isPathInsideRoot("/repo/workspace/project", "/repo/workspace")).toBe(true);
    expect(isPathInsideRoot("/repo/elsewhere", "/repo/workspace")).toBe(false);
  });
});
