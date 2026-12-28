import { defineConfig } from "vite";
import { createRequire } from "node:module";

const resolve = createRequire(import.meta.url).resolve;

export default defineConfig(({ command }) => ({
  base: command === "serve" ? "/" : process.env.GITHUB_PAGES === "true" ? `/${process.env.GITHUB_REPOSITORY.split("/")[1]}/` : "./",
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
}));
