import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Mirrors the "@/*" alias in tsconfig.json. vite-tsconfig-paths would read
    // it from the file, but that adds a dependency for one line.
    alias: {
      "@": path.resolve(process.cwd(), "."),
      // `server-only` throws on import outside a Server Component graph, which
      // is exactly what a plain Vitest module graph is. The stub keeps the
      // guard in the source and out of the tests.
      "server-only": path.resolve(process.cwd(), "tests/stubs/server-only.ts"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.{test,spec}.{ts,tsx}"],
  },
});
