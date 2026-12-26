import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Tauri 開発用設定（固定ポート 1420、HMR は 1421）
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    target: "es2021",
    outDir: "dist",
  },
});
