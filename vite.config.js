import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    open: false,
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
  },
});
