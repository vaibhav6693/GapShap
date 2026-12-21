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
  return app.listen(Number(process.env.PORT || port), "127.0.0.1", function () {
    console.log("http://127.0.0.1:" + this.address().port);
  });
}
