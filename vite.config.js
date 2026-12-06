import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // vendor code changes rarely; split it so app updates don't bust its cache
        manualChunks: {
          three: ["three"],
          r3f: ["@react-three/fiber", "@react-three/drei"],
          ui: ["react", "react-dom", "framer-motion", "react-window", "zustand", "lucide-react"],
        },
      },
    },
  },
});
