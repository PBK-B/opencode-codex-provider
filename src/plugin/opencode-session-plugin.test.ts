import { describe, expect, it } from "vitest";
import { opencodeSessionPlugin } from "./opencode-session-plugin.js";

describe("opencodeSessionPlugin", () => {
  it("fills missing completed tool outputs for historical sessions", async () => {
    const hooks = await opencodeSessionPlugin.server({});
    const output = {
      messages: [
        {
          info: { role: "assistant" },
          parts: [
            {
              callID: "call-1",
              state: {
                input: {
                  command: "/bin/zsh -lc pwd",
                },
                status: "completed",
                time: { end: 2, start: 1 },
              },
              tool: "exec",
              type: "tool",
            },
          ],
        },
      ],
    };

    await hooks["experimental.chat.messages.transform"]?.({}, output);

    expect(output.messages[0]?.parts).toEqual([
      {
        callID: "call-1",
        state: {
          input: {
            command: "/bin/zsh -lc pwd",
          },
          metadata: {},
          output: "[Tool output omitted from saved session history for command: /bin/zsh -lc pwd]",
          status: "completed",
          time: { end: 2, start: 1 },
          title: "/bin/zsh -lc pwd",
        },
        tool: "bash",
        type: "tool",
      },
    ]);
  });

  it("coerces non-string completed tool outputs into strings", async () => {
    const hooks = await opencodeSessionPlugin.server({});
    const output = {
      messages: [
        {
          info: { role: "assistant" },
          parts: [
            {
              callID: "call-2",
              state: {
                input: {
                  tool: "search",
                },
                metadata: {
                  status: "ok",
                },
                output: {
                  count: 2,
                  matches: ["a", "b"],
                },
                status: "completed",
                time: { end: 2, start: 1 },
                title: "search",
              },
              tool: "search",
              type: "tool",
            },
          ],
        },
      ],
    };

    await hooks["experimental.chat.messages.transform"]?.({}, output);

    expect(output.messages[0]?.parts).toEqual([
      {
        callID: "call-2",
        state: {
          input: {
            tool: "search",
          },
          metadata: {
            status: "ok",
          },
          output: "{\"count\":2,\"matches\":[\"a\",\"b\"]}",
          status: "completed",
          time: { end: 2, start: 1 },
          title: "search",
        },
        tool: "search",
        type: "tool",
      },
    ]);
  });

  it("preserves string outputs and falls back to generic labels when needed", async () => {
    const hooks = await opencodeSessionPlugin.server({});
    const longCommand = `/bin/zsh -lc ${"x".repeat(220)}`;
    const circular: { self?: unknown } = {};
    circular.self = circular;
    const output = {
      messages: [
        {
          info: { role: "assistant" },
          parts: [
            {
              callID: "call-3",
              state: {
                input: {
                  command: longCommand,
                },
                status: "completed",
                time: { end: 2, start: 1 },
              },
              tool: null,
              type: "tool",
            },
            {
              callID: "call-4",
              state: {
                input: "invalid",
                metadata: null,
                output: "already ok",
                status: "completed",
                time: { end: 4, start: 3 },
              },
              tool: undefined,
              type: "tool",
            },
            {
              callID: "call-5",
              state: {
                input: null,
                status: "completed",
                time: { end: 6, start: 5 },
              },
              tool: undefined,
              type: "tool",
            },
            {
              callID: "call-6",
              state: {
                input: {},
                metadata: {},
                output: Symbol("raw"),
                status: "completed",
                time: { end: 8, start: 7 },
              },
              tool: "search",
              type: "tool",
            },
            {
              callID: "call-7",
              state: {
                input: {},
                status: "completed",
                time: { end: 10, start: 9 },
              },
              tool: "search",
              type: "tool",
            },
            {
              callID: "call-8",
              state: {
                input: {
                  command: "",
                },
                status: "completed",
                time: { end: 12, start: 11 },
              },
              tool: "search",
              type: "tool",
            },
            {
              callID: "call-9",
              state: {
                input: {},
                metadata: {},
                output: circular,
                status: "completed",
                time: { end: 14, start: 13 },
              },
              tool: "search",
              type: "tool",
            },
          ],
        },
      ],
    };

    await hooks["experimental.chat.messages.transform"]?.({}, output);

    expect(output.messages[0]?.parts).toEqual([
      {
        callID: "call-3",
        state: {
          input: {
            command: longCommand,
          },
          metadata: {},
          output: `[Tool output omitted from saved session history for command: ${`${longCommand.slice(0, 157)}...`}]`,
          status: "completed",
          time: { end: 2, start: 1 },
          title: longCommand,
        },
        tool: null,
        type: "tool",
      },
      {
        callID: "call-4",
        state: {
          input: {},
          metadata: {},
          output: "already ok",
          status: "completed",
          time: { end: 4, start: 3 },
          title: "tool",
        },
        tool: undefined,
        type: "tool",
      },
      {
        callID: "call-5",
        state: {
          input: {},
          metadata: {},
          output: "[Tool output omitted from saved session history]",
          status: "completed",
          time: { end: 6, start: 5 },
          title: "tool",
        },
        tool: undefined,
        type: "tool",
      },
      {
        callID: "call-6",
        state: {
          input: {},
          metadata: {},
          output: "Symbol(raw)",
          status: "completed",
          time: { end: 8, start: 7 },
          title: "search",
        },
        tool: "search",
        type: "tool",
      },
      {
        callID: "call-7",
        state: {
          input: {},
          metadata: {},
          output: "[Tool output omitted from saved session history for tool: search]",
          status: "completed",
          time: { end: 10, start: 9 },
          title: "search",
        },
        tool: "search",
        type: "tool",
      },
      {
        callID: "call-8",
        state: {
          input: {
            command: "",
          },
          metadata: {},
          output: "[Tool output omitted from saved session history for tool: search]",
          status: "completed",
          time: { end: 12, start: 11 },
          title: "search",
        },
        tool: "search",
        type: "tool",
      },
      {
        callID: "call-9",
        state: {
          input: {},
          metadata: {},
          output: "[object Object]",
          status: "completed",
          time: { end: 14, start: 13 },
          title: "search",
        },
        tool: "search",
        type: "tool",
      },
    ]);
  });

  it("leaves non-tool parts and malformed parts collections unchanged", async () => {
    const hooks = await opencodeSessionPlugin.server({});
    const output = {
      messages: [
        {
          info: { role: "assistant" },
          parts: [{ text: "done", type: "text" }],
        },
        {
          info: { role: "assistant" },
          parts: null,
        },
      ],
    };

    await hooks["experimental.chat.messages.transform"]?.({}, output);

    expect(output.messages[0]?.parts).toEqual([{ text: "done", type: "text" }]);
    expect(output.messages[1]?.parts).toBeNull();
  });
});
