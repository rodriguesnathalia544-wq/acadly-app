import { defineConfig } from "vitest/config";
import path from "node:path";

// Testes automatizados (npm test). Ficam em tests/ e rodam no Node.
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 180_000,
    fileParallelism: false,
  },
});
