import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Property runs build one in-memory database per run; histories fold
    // many steps. Give them room, like alchemy gives proofs 60s.
    testTimeout: 60_000,
    hookTimeout: 120_000
  }
})
