# Architecture

## Goal

Keep the package small, explicit, and easy to reason about.

The package wraps `createCodexAppServer()` from `ai-sdk-provider-codex-cli` and applies three compatibility layers:

1. provider option normalization
2. workspace-aware approval defaults
3. tool name rewriting

## Module map

### `src/provider/create-codex-app-server.ts`

Top-level provider factory.

- builds default settings
- injects workspace-aware approval handlers
- delegates model construction to the upstream provider
- wraps returned language models

Only `createCodexAppServer` is re-exported from the package root so `opencode` has a single unambiguous `create*` entrypoint.

### `src/provider/wrap-language-model.ts`

Language-model wrapper.

- sanitizes `providerOptions`
- rewrites tool names in `doGenerate`
- rewrites tool names in `doStream`

The wrapper stays narrow and does not change prompt conversion, transport, or model selection.

### `src/compat/provider-options.ts`

Normalizes the app-server provider options payload:

- `reasoningEffort -> effort`
- `reasoningSummary -> summary`
- removes unsupported keys that `opencode` may send
- keeps unrelated provider namespaces untouched

### `src/compat/tool-name-rewrite.ts`

Maps provider-emitted tool names to names that `opencode` exposes.

Current mapping:

- `exec -> bash`

The transform is applied both to completed content and streaming content.

### `src/approval/workspace-aware-approval.ts`

Implements the default approval policy:

- accept command execution inside the workspace
- accept file changes inside the workspace
- decline network approvals
- decline execution-policy amendments
- preserve explicit handler decisions

### `src/utils/path.ts`

Shared filesystem boundary helper.

## Testing strategy

The test suite uses fake providers and fake language models instead of a live Codex process.

That keeps tests fast and deterministic while still covering the behavior that matters:

- normalization rules
- approval decisions
- stream rewriting
- provider wiring

Coverage thresholds are set to `100%` to keep the wrapper honest as it evolves.
