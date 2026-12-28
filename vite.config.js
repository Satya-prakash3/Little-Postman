import { defineConfig } from "vite";
import { createRequire } from "node:module";

const resolve = createRequire(import.meta.url).resolve;

export default defineConfig({
  base: "./",
  resolve: {
    alias: [{ find: /^phaser$/, replacement: resolve("phaser/dist/phaser.min.js") }]
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/phaser/dist/phaser.min.js")) return "phaser";
        }
      }
    }
  }
});
