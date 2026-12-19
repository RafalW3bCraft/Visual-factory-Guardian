import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    // The legacy investigation UI renders a large tree; allow slower machines
    // to finish the first interaction without masking real failures.
    testTimeout: 15000,
    hookTimeout: 15000,
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/test-setup.ts"],
  },
});
