// npm run shared              are the files of shared/ the same as on Open-Pokko's main?
// npm run shared <folder>     copies them from an Open-Pokko next to this one
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { args, ROOT, stop } from "./lib.ts";

const FILES = { "pokapp.ts": "web/lib/pokapp.ts", "pokapp-node.ts": "web/lib/pokapp-node.ts", "cage-headers.mjs": "web/lib/cage-headers.mjs", "mini-app.html": "web/public/mini-app.html" };
const [from] = args().rest;
const different: string[] = [];
for (const [name, file] of Object.entries(FILES)) {
  const mine = path.join(ROOT, "shared", name);
  const response = from ? null : await fetch(`https://raw.githubusercontent.com/open-pokko/open-pokko/main/${file}`);
  if (response && !response.ok) stop(`${file}: ${response.status}`);
  const theirs = response ? await response.text() : readFileSync(path.join(from, file), "utf8");
  if (theirs === readFileSync(mine, "utf8")) continue;
  different.push(name);
  if (from) writeFileSync(mine, theirs);
}
if (!different.length) console.log("shared/ is the same as Open-Pokko.");
else if (from) console.log(`Copied: ${different.join(", ")}`);
else stop(`Not the same as Open-Pokko: ${different.join(", ")}`);
