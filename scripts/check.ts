// npm run check [app…]            everything a pull request must pass
// npm run shoot [app…]            the same, then takes the four screenshots
//   --root <dir>     the folder that holds apps/ (a pull request, in CI)
//   --base <dir>     what it is compared with: versions must go up, and nothing else may change with an app
//   --static         without opening the apps in a browser
//   --out <dir>      where the pictures and summary.md go (report/ by default)
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { openBrowser, serveCage, visit } from "./browser.ts";
import { args, changes, listApps, notices, pngFault, readApp, ROOT, safe, SHOTS, stop, versionFaults, WHY, type Read } from "./lib.ts";

const { options, rest } = args();
const root = path.resolve(options.root ?? ROOT);
const out = path.resolve(options.out ?? path.join(ROOT, "report"));
const base = options.base && path.resolve(options.base);
const { ids, faults: strays } = listApps(root);
const chosen = rest.length ? rest : ids;
const unknown = chosen.find((id) => !ids.includes(id));
if (unknown) stop(`There is no apps/${safe(unknown, 60)}`);

const reads = new Map<string, Read>(chosen.map((id) => [id, readApp(root, id)]));
// The apps opened in a browser: all of them, or the ones the pull request touches.
let touched = chosen;
if (base) {
  for (const read of reads.values()) read.faults.push(...versionFaults(base, read));
  const changed = changes(base, root);
  const elsewhere = changed.filter((file) => !file.startsWith("apps/"));
  // Someone who adds an app has no reason to change how apps are checked or published.
  if (elsewhere.length && elsewhere.length < changed.length) strays.push(`An app and something else changed together: make two pull requests. Outside of apps/: ${elsewhere.slice(0, 8).map((file) => safe(file, 80)).join(", ")}`);
  if (!elsewhere.length) touched = chosen.filter((id) => changed.some((file) => file.startsWith(`apps/${id}/`)));
}

// Two apps with the same name would be impossible to tell apart.
const names = new Map<string, string>();
for (const { id, folder } of reads.values())
  for (const name of folder ? new Set([folder.card.fr.name.toLowerCase(), folder.card.en.name.toLowerCase()]) : []) {
    if (names.has(name)) reads.get(id)!.faults.push(`app.json: ${names.get(name)} already has this name`);
    names.set(name, id);
  }

mkdirSync(out, { recursive: true });
const pictures = new Map<string, string[]>();
if (!options.static) {
  const cage = await serveCage();
  const browser = await openBrowser().catch((error) => stop(`Chrome did not open: install it, or give its path in CHROME.\n${error.message.split("\n")[0]}`));
  // One at a time: each visit already opens six windows.
  for (const read of reads.values()) {
    if (!read.folder || !touched.includes(read.id)) continue;
    const seen = await visit(browser, cage.url, read.folder);
    read.faults.push(...seen.faults);
    pictures.set(read.id, Object.keys(seen.pictures));
    for (const [name, picture] of Object.entries(seen.pictures)) writeFileSync(path.join(out, `${read.id}-${name}.png`), picture);
    if (options.shoot)
      for (const shot of SHOTS) {
        const fault = !seen.pictures[shot] ? "is missing" : pngFault(seen.pictures[shot]);
        if (fault) read.faults.push(`${shot}.png ${fault}`);
        else writeFileSync(path.join(root, "apps", read.id, `${shot}.png`), seen.pictures[shot]);
      }
  }
  await browser.close();
  cage.close();
}
if (!options.shoot) for (const { folder, faults } of reads.values()) for (const shot of SHOTS) if (folder && !folder.shots[shot]) faults.push(`${shot}.png is missing: run npm run shoot ${folder.id}`);

// ── What it found, for the author and for the person who reviews ──
const lines = ["# Mini-apps check", ""];
for (const fault of strays) lines.push(`- ❌ ${fault}`);
if (base) for (const notice of notices(base, root)) lines.push(`- 👀 ${notice}`);
for (const { id, folder, faults, findings } of reads.values()) {
  const warns = findings.filter((f) => f.level === "warn");
  lines.push(`## ${faults.length ? "❌" : "✅"} ${id}`, "");
  if (folder) lines.push(`**${safe(folder.card.en.name)}** · ${safe(folder.card.fr.name)} · version ${folder.card.version} · by ${safe(folder.card.author)} · ${folder.card.category} · ${Math.ceil(folder.html.length / 1000)} k characters`, "");
  for (const fault of faults) lines.push(`- ❌ ${fault}`);
  for (const warn of warns) lines.push(`- 👀 ${WHY[warn.code]}: ${safe(warn.excerpt)}`);
  if (pictures.has(id)) lines.push(`- Pictures: ${pictures.get(id)!.join(", ")}`);
  lines.push("");
}
lines.push("The check catches the classic traps. It does not replace reading the code: that is what the review is for.", "");
writeFileSync(path.join(out, "summary.md"), lines.join("\n"));
console.log(lines.filter((l) => l && !l.startsWith("The check")).join("\n"));
const bad = strays.length + [...reads.values()].filter((r) => r.faults.length).length;
if (bad) stop(`\n${bad} thing${bad > 1 ? "s" : ""} to fix.`);
