import express from "express";
import { build } from "esbuild";
import { existsSync } from "node:fs";
if (existsSync(".env")) process.loadEnvFile();
export const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));
export async function start(title, port) {
  await build({
    entryPoints: ["app.jsx"],
    bundle: true,
    minify: true,
    define: { PUBLIC_DEMO: JSON.stringify(!!process.env.PUBLIC_DEMO) },
    outfile: "dist/app.js",
    jsx: "automatic",
  });
  app.use(express.static("dist"));
  app.get("/", (_, res) =>
    res.send(
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="stylesheet" href="/app.css"><div id="root"></div><script src="/app.js"></script></html>`,
    ),
  );
  app.use((err, req, res, next) => {
    console.error(err.message);
    res.status(err.status || 500).json({ error: "Unable to complete request" });
  });
  return app.listen(
    Number(process.env.PORT || port),
    process.env.PUBLIC_DEMO ? "0.0.0.0" : "127.0.0.1",
    function () {
      console.log("http://127.0.0.1:" + this.address().port);
    },
  );
}

// Bound expensive operations in the ephemeral, single-instance demo.
if (process.env.PUBLIC_DEMO) {
  const counts = new Map();
  setInterval(() => counts.clear(), 60000).unref();
  app.use((req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    res.set(
      "Content-Security-Policy",
      "default-src 'self'; connect-src 'self' wss:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
    );
    if (req.method === "GET" && req.path !== "/sample.png") return next();
    const ip =
      req.headers["x-forwarded-for"]?.split(",").at(-1)?.trim() || req.ip;
    const n = (counts.get(ip) || 0) + 1;
    counts.set(ip, n);
    if (n > 20)
      return res.status(429).json({ error: "Please try again in a minute." });
    next();
  });
}
