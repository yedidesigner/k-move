import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

const projectRoot = fileURLToPath(new URL("../../", import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [react(), tailwind()],
  cacheDir: fileURLToPath(new URL("../../node_modules/.vite-week-six-preview", import.meta.url)),
  envPrefix: "KMOVE_PREVIEW_",
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  server: { host: "127.0.0.1", port: 4177, strictPort: true, fs: { allow: [projectRoot] } },
});
