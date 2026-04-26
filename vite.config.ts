import { resolve } from "node:path";
import { defineConfig } from "vite";

const entryFile = resolve(__dirname, "src/index.ts");

export default defineConfig({
  build: {
    lib: {
      entry: entryFile,
      fileName: (format) => (format === "es" ? "index.js" : "index.cjs"),
      formats: ["es", "cjs"],
      name: "CodexAppServerCompat",
    },
    minify: false,
    sourcemap: true,
    target: "node20",
    rollupOptions: {
      external: [/^node:/, "@ai-sdk/provider", "ai-sdk-provider-codex-cli"],
      output: {
        exports: "named",
      },
    },
  },
  test: {
    coverage: {
      exclude: ["src/**/*.test.ts"],
      include: ["src/**/*.ts"],
      provider: "v8",
      reporter: ["text", "html"],
      thresholds: {
        branches: 100,
        functions: 100,
        lines: 100,
        statements: 100,
      },
    },
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
