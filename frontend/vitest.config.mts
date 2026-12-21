import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [tsconfigPaths(), react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup/vitest.setup.ts"],
    exclude: ["e2e/**", "node_modules/**"],
    // Vitest defaults to one worker per CPU core, each with its own jsdom
    // (~150-300MB). On a many-core machine with little RAM (e.g. WSL capped
    // at a few GB) that's enough to get VS Code's server killed mid-run.
    // Memory, not cores, is the limit locally; CI keeps the default.
    maxWorkers: process.env.CI ? undefined : 2,
  },
});
