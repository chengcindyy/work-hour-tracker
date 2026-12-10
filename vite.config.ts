import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";

const PROJECT_ROOT = import.meta.dirname;

/** Stamp a build version so clients can detect new deploys; also cache-bust icons */
function vitePluginVersion(): Plugin {
  const version = String(Date.now());
  return {
    name: "version",
    config() {
      return { define: { __APP_VERSION__: JSON.stringify(version) } };
    },
    transformIndexHtml(html) {
      return html.replace(/__ICON_VERSION__/g, version);
    },
    writeBundle() {
      const distPublic = path.join(PROJECT_ROOT, "dist", "public");
      fs.mkdirSync(distPublic, { recursive: true });
      fs.writeFileSync(
        path.join(distPublic, "version.json"),
        JSON.stringify({ version }),
        "utf-8"
      );
      const manifestPath = path.join(distPublic, "manifest.json");
      if (fs.existsSync(manifestPath)) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
        if (manifest.icons?.length) {
          manifest.icons = manifest.icons.map((icon: { src: string }) => ({
            ...icon,
            src: icon.src.includes("?") ? icon.src : `${icon.src}?v=${version}`,
          }));
          fs.writeFileSync(
            manifestPath,
            JSON.stringify(manifest, null, 2),
            "utf-8"
          );
        }
      }
    },
  };
}

const plugins = [react(), tailwindcss(), vitePluginVersion()];

export default defineConfig({
  plugins,
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    host: true,
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
});
