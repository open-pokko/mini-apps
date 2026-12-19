// npm run try my-app     opens an app in the same cage as Open-Pokko, and opens it again each time you save a file
//   --port <n>           4173 by default
import { readFileSync } from "node:fs";
import path from "node:path";
import { digest } from "../shared/pokapp-node.ts";
import { serveCage } from "./browser.ts";
import { args, listApps, readApp, ROOT, safe, SHOTS, stop, valuesOf } from "./lib.ts";

const { options, rest } = args();
const { ids } = listApps(ROOT);
const [id = ids.length === 1 ? ids[0] : ""] = rest;
if (!ids.includes(id)) stop(`Which app? npm run try ${ids[0] ?? "my-app"}\n\n  ${ids.join("\n  ")}`);

const read = (name: string) => {
  try {
    return readFileSync(path.join(ROOT, "apps", id, name), "utf8");
  } catch {
    return "";
  }
};
// Even when the card is not right yet, the app opens: what is wrong is written above it.
function app() {
  const { folder, faults } = readApp(ROOT, id);
  const html = read("app.html");
  let demo = {};
  try {
    demo = valuesOf(JSON.parse(read("demo.json")));
  } catch {}
  const wrong = faults.filter((fault) => !SHOTS.some((shot) => fault.startsWith(`${shot}.png`)));
  return { name: folder?.card.en.name ?? id, html, demo, faults: wrong, stamp: digest(JSON.stringify([html, demo, wrong])).slice(0, 12) };
}

const port = Number(options.port ?? 4173);
const { url } = await serveCage(
  {
    "/": () => ({ type: "text/html", body: readFileSync(path.join(import.meta.dirname, "try.html")) }),
    // Answers when something changed, or after a while.
    "/app": async (since) => {
      for (let i = 0; i < 60 && app().stamp === since; i++) await new Promise((done) => setTimeout(done, 400));
      return { type: "application/json", body: JSON.stringify(app()) };
    },
  },
  port,
).catch((error) => stop(error.code === "EADDRINUSE" ? `Port ${port} is taken: npm run try ${id} -- --port ${port + 1}` : error.message));
console.log(`${safe(id)} is open at ${url}\nSave a file, and it opens again. Ctrl+C to stop.`);
