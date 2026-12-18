import { defineConfig } from "vite-plus";

// Content scripts can't be ES modules, so each is its own self-contained IIFE
// (built by `vp pack`). The popup is an ordinary Vite app (built by `vp build`,
// which empties dist/ first, so always run it before `vp pack`).
const contentScript = (name: string) => ({
  entry: { [`content/${name}`]: `src/content/${name}.ts` },
  format: "iife" as const,
  platform: "browser" as const,
  outDir: "dist",
  clean: false,
  dts: false,
  minify: false,
  target: "firefox128",
});

export default defineConfig({
  base: "./", // relative asset paths, as moz-extension:// pages need
  build: {
    target: "firefox128",
    minify: false,
    rollupOptions: { input: "popup.html" },
  },
  pack: [contentScript("bridge"), contentScript("page")],
  test: {
    include: ["test/**/*.test.ts"],
  },
  fmt: {},
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
});
