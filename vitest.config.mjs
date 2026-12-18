import { defineConfig } from "vitest/config"


export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.js"],
        },
      },

      {
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.js"],

          globalSetup: ["tests/integration/setup/global-setup.js"],

          fileParallelism: false,

          testTimeout: 15_000,
          hookTimeout: 30_000,
        },
      },
      
    ],
  },
})