import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const directory = process.argv[2];
if (!directory) {
  console.error("Usage: node scripts/run-trend-alignment.mjs <directory of candle snapshots>");
  process.exit(1);
}

const server = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  configFile: false,
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  server: { middlewareMode: true, hmr: false, watch: null },
});
try {
  const { runTrendExperiment } = await server.ssrLoadModule("/scripts/research-trend-alignment.ts");
  console.log(JSON.stringify(runTrendExperiment(directory), null, 2));
} finally {
  await server.close();
}
