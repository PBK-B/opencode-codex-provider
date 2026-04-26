# @zmide/opencode-codex-provider

[中文文档](./README.zh-CN.md)

A production-focused bridge for users who work across both `opencode` and Codex app-server.

It gives you a cleaner integration path between `opencode` and `ai-sdk-provider-codex-cli`, including:

- Provider option field mismatch (for example `reasoningEffort` / `reasoningSummary`)
- Tool name mismatch (`exec` vs `bash`)
- Inconsistent historical `tool-result` shapes during session resume
- Repeated approvals inside the workspace

## When to use

- You primarily operate in `opencode` but depend on Codex app-server models
- You want Codex integration through a published npm package without local wrapper maintenance
- You need fewer runtime surprises in tool calls, session resume, and workspace approvals

## Install

```bash
npm install @zmide/opencode-codex-provider
```

## Minimal config (recommended)

Point both `provider` and `plugin` to the same npm package:

```jsonc
{
  "plugin": ["@zmide/opencode-codex-provider"],
  "provider": {
    "codex-app-server": {
      "name": "Codex App Server",
      "npm": "@zmide/opencode-codex-provider"
    }
  },
  "models": {
    "codex-app-server/gpt-5.3-codex": {
      "name": "gpt-5.3-codex",
      "provider": "codex-app-server"
    }
  },
  "defaultSettings": {
    "codex-app-server": {
      "approvalPolicy": "on-request",
      "sandboxPolicy": "workspace-write",
      "threadMode": "stateless",
      "minCodexVersion": "0.105.0",
      "effort": "medium",
      "codexPath": "/absolute/path/to/codex",
      "configOverrides": {
        "example_provider": "example-provider",
        "example_provider_feature_flag": false
      }
    }
  }
}
```

Notes:

- Keep `plugin[]` and `provider.codex-app-server.npm` the same package.
- Replace `codexPath` and `configOverrides` with values for your environment.

## Quick verification

Verify Codex CLI first:

```bash
codex exec --skip-git-repo-check -m gpt-5.3-codex "Reply with exactly: codex ok"
```

Then run `opencode` and verify:

1. Chat starts normally
2. Tool calls no longer fail with unavailable `exec`
3. Session resume no longer fails with `ModelMessage[] schema` errors

## Asciinema demo (sanitized, sandbox-only)

Use asciinema to show end-to-end usage with the published npm package, including model selection and auth-related placeholders:

- Local cast file in this repo: `docs/asciinema/opencode-codex-demo.cast`
- Optional publish flow:
  1. `asciinema upload docs/asciinema/opencode-codex-demo.cast`
  2. Replace `<CAST_ID>` in this embed:
     `[![asciicast](https://asciinema.org/a/<CAST_ID>.svg)](https://asciinema.org/a/<CAST_ID>)`

Record in an isolated demo workspace (never in your real project):

```bash
mkdir -p /tmp/opencode-codex-demo && cd /tmp/opencode-codex-demo
npm init -y
npm install @zmide/opencode-codex-provider
```

Create a demo-only config with placeholder auth fields:

```jsonc
{
  "plugin": ["@zmide/opencode-codex-provider"],
  "provider": {
    "codex-app-server": {
      "name": "Codex App Server",
      "npm": "@zmide/opencode-codex-provider"
    }
  },
  "models": {
    "codex-app-server/gpt-5.3-codex": {
      "name": "gpt-5.3-codex",
      "provider": "codex-app-server"
    }
  },
  "defaultSettings": {
    "codex-app-server": {
      "codexPath": "/absolute/path/to/codex",
      "configOverrides": {
        "example_provider": "example-provider",
        "example_provider_auth_mode": "api-key",
        "example_provider_api_key_env": "CODEX_API_KEY"
      }
    }
  }
}
```

Before publishing the cast, verify:

- No username, hostname, home path, or local absolute project paths are visible
- No real tokens, cookies, API keys, or account IDs are visible
- Any login/auth step is either pre-done or fully redacted
- The demo uses only placeholder values like `example_provider` and `CODEX_API_KEY`

## What this package does

- Rewrites compatibility fields under `providerOptions["codex-app-server"]`
- Removes unsupported provider options before sending to base provider
- Normalizes tool names from `exec` to `bash` for generated and streaming outputs
- Normalizes provider-executed `tool-result` payloads
- Injects workspace-aware approval handlers
- Exports an `opencode` plugin to repair malformed historical tool parts

## Approval behavior (default)

- Command approvals are `acceptForSession` when `cwd` is inside the current workspace
- File-change approvals are `acceptForSession` when `grantRoot` is inside the current workspace
- Network approvals are `decline`
- Execution policy amendments are `decline`
- If your custom approval handlers return a decision, that decision wins

## More docs

- [Architecture](./docs/architecture.md)
- [Troubleshooting](./docs/troubleshooting.md)

## Development (maintainers)

```bash
npm run validate
```

This runs format, lint, typecheck, test coverage, and build.
