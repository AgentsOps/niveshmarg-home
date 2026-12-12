import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import path from "node:path";
import next from "next";

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "0.0.0.0";
const port = parseInt(process.env.PORT || "3000", 10);
const dir = process.cwd();

let conf;
if (!dev) {
  const reqFiles = path.join(dir, ".next", "required-server-files.json");
  if (existsSync(reqFiles)) {
    const parsed = JSON.parse(readFileSync(reqFiles, "utf8"));
    if (parsed?.config) {
      conf = parsed.config;
      process.env.__NEXT_PRIVATE_STANDALONE_CONFIG = JSON.stringify(conf);
    }
  }
}

const app = next({ dev, hostname, port, dir, ...(conf ? { conf } : {}) });
const handle = app.getRequestHandler();

app
  .prepare()
  .then(() => {
    const nextUpgrade = app.getUpgradeHandler();
    const server = createServer((req, res) => {
      void handle(req, res);
    });

    const keepAlive = parseInt(process.env.KEEP_ALIVE_TIMEOUT || "", 10);
    if (Number.isFinite(keepAlive) && keepAlive >= 0) {
      server.keepAliveTimeout = keepAlive;
    }

    server.on("upgrade", (req, socket, head) => {
      const customUpgrade = globalThis.__nmWsUpgradeHandler;
      if (typeof customUpgrade === "function" && customUpgrade(req, socket, head)) {
        return;
      }
      void nextUpgrade(req, socket, head);
    });

    server.listen(port, hostname, () => {
      console.log(`> Ready on http://${hostname}:${port}`);
    });
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
