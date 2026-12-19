// npm run review <app…>    for maintainers: « I read this code ». The badge holds for this exact code, and goes away when it changes.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { digest } from "../shared/pokapp-node.ts";
import { args, listApps, readApp, readJson, ROOT, safe, stop } from "./lib.ts";

const { rest } = args();
if (!rest.length) stop("Which app did you read? npm run review my-app");
const file = path.join(ROOT, "reviewed.json");
const { ids } = listApps(ROOT);
const reviewed: Record<string, string> = readJson(file);
for (const id of rest) {
  const { folder, faults } = readApp(ROOT, id);
  if (!folder) stop(`${safe(id, 60)}: ${faults[0]}`);
  reviewed[id] = digest(folder.html);
}
// Apps that are gone leave the list too.
writeFileSync(file, `${JSON.stringify(Object.fromEntries(ids.filter((id) => reviewed[id]).map((id) => [id, reviewed[id]])), null, 2)}\n`);
console.log(`Reviewed: ${rest.join(", ")}`);
