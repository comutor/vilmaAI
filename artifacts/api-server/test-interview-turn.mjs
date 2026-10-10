import { build } from "esbuild";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const cache = fileURLToPath(new URL("./node_modules/.cache/", import.meta.url));
await mkdir(cache, { recursive: true });
const dir = await mkdtemp(join(cache, "vilma-turn-tests-"));
try {
  const files = ["./src/lib/interview-turn.test.ts", "./src/lib/realtime-session.test.ts",
    "../interview-coach/src/lib/realtime-transcript.test.ts",
    "../interview-coach/src/lib/realtime-room.test.ts", "./src/routes/realtime.test.ts",
    "./src/lib/hosting-config.test.ts", "./src/lib/standalone-web.test.ts"];
  const outfiles = await Promise.all(files.map(async (file, index) => {
    const outfile = join(dir, `${index}.test.mjs`);
    await build({
      entryPoints: [fileURLToPath(new URL(file, import.meta.url))],
      outfile,
      bundle: true,
      platform: "node",
      format: "esm",
      define: { "import.meta.env.BASE_URL": '"/"' },
      banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
      external: ["express", "pino", "pino-pretty"],
      plugins: [{
        name: "test-auth",
        setup(plugin) {
          plugin.onResolve({ filter: /^@clerk\/express$/ }, () => ({ path: "clerk-test", namespace: "test" }));
          plugin.onLoad({ filter: /.*/, namespace: "test" }, () => ({
            contents: 'export const getAuth = req => ({ userId: req.headers["x-test-user"] || null });',
          }));
          plugin.onResolve({ filter: /middlewares\/clerkProxyMiddleware$/ }, () => ({ path: "origin-test", namespace: "origin-test" }));
          plugin.onLoad({ filter: /.*/, namespace: "origin-test" }, () => ({
            contents: 'export const getClerkProxyHost = req => req.get("host");',
          }));
        },
      }],
    });
    return outfile;
  }));
  const result = spawnSync(process.execPath, ["--test", ...outfiles], { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  await rm(dir, { recursive: true, force: true });
}
