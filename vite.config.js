import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = env.VITE_LOCAL_BACKEND_URL || env.VITE_BACKEND_URL;

  return {
    plugins: [
      react(),
      nodePolyfills({
        global: true,
        process: true,
        buffer: true,
      }),
    ],

    define: {
      global: "window",
    },

    server: {
      host: "0.0.0.0",   // 🔥 Allow mobile + external access
      port: 3001,

      cors: true,        // 🔥 Prevent CORS issues

      proxy: {
        "/api": {
          target: proxyTarget,
          changeOrigin: true,
        },
        "/socket.io": {   // 🔥 If using socket.io in your chat app
          target: proxyTarget,
          ws: true,
        },
      },
    },
  };
});
