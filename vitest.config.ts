import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
  test: {
    environment: "node",
    // Mismo huso que el server en producción (ver instrumentation.ts).
    env: { TZ: "America/Argentina/Buenos_Aires" },
  },
});
