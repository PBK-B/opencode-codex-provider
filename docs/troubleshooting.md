# Troubleshooting

## `invalid codex-app-server provider options`

Cause:

- `opencode` passed compatibility keys such as `reasoningEffort`
- the upstream provider expected `effort`

Fix:

- use this wrapper
- confirm `opencode` is loading `dist/index.js` from this package

## `Model tried to call unavailable tool "exec"`

Cause:

- Codex emitted `exec`
- `opencode` only exposed `bash`

Fix:

- use this wrapper so tool names are rewritten during generation and streaming

## `Invalid prompt: The messages do not match the ModelMessage[] schema.`

Cause:

- a saved session contains completed provider-executed tool parts without a usable `state.output`
- `opencode` restores those parts into invalid assistant `tool-result` content before the provider is called

Fix:

- point both `provider.npm` and `plugin[]` at this package's built `dist/index.js`
- rebuild after updating the package so future tool results are also stored in a resumable shape

Example:

```jsonc
{
  "plugin": [
    "file:///absolute/path/to/@zmide/opencode-codex-provider/dist/index.js"
  ],
  "provider": {
    "codex-app-server": {
      "npm": "file:///absolute/path/to/@zmide/opencode-codex-provider/dist/index.js"
    }
  }
}
```

## Repeated approvals for files inside the workspace

Cause:

- app-server approval handlers were missing or too permissive in the wrong direction

Fix:

- run `opencode` from the workspace root you want to trust
- let this package inject workspace-aware `serverRequests`

The workspace boundary is based on `process.cwd()`.

## `401 Unauthorized`

Cause:

- Codex CLI itself is not authenticated for the target provider

Fix:

- verify `codex exec ...` works directly before testing `opencode`

## Websocket request returns `404`

Cause:

- the configured upstream provider does not support the websocket endpoint expected by Codex

Fix:

- disable websocket transport in your Codex provider config overrides when needed

Example:

```jsonc
{
  "configOverrides": {
    "example_provider": "example-provider",
    "example_provider_feature_flag": false
  }
}
```

## Still not working

Check these in order:

1. `codex exec ...` works directly.
2. `opencode` points at the correct built `dist/index.js`.
3. The same built `dist/index.js` is also listed under `plugin[]`.
4. The configured `codexPath` is the executable you actually use.
5. `opencode` is started from the workspace root you want auto-approved.
6. Your provider-specific `configOverrides` match the active Codex backend.
