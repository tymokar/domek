import tailwind from "bun-plugin-tailwind";
import { cp, rm } from "node:fs/promises";
import path from "node:path";

const outdir = path.join(process.cwd(), "dist");
await rm(outdir, { recursive: true, force: true });

const entrypoints = [...new Bun.Glob("src/**/*.html").scanSync()];

const result = await Bun.build({
  entrypoints,
  outdir,
  plugins: [tailwind],
  minify: true,
  splitting: true,
  target: "browser",
  sourcemap: "linked",
  reactCompiler: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
});

await Promise.all([
  cp("src/pwa", path.join(outdir, "pwa"), { recursive: true }),
  cp("src/service-worker.js", path.join(outdir, "service-worker.js")),
]);

for (const output of result.outputs) {
  console.log(
    ` ${path.relative(process.cwd(), output.path)}  ${(output.size / 1024).toFixed(1)} KB`,
  );
}
