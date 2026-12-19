// npm run build            makes the whole site in dist/, and the catalogue, not signed yet, in build/catalog.json
//   --issued <ms>          when the catalogue is dated from: the same date gives exactly the same files
//   --out <dir> --catalog <file>
// It reads the apps, it never runs them.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { digest, pack } from "../shared/pokapp-node.ts";
import { type Catalog, type Entry, isId, readCatalog, type Withdrawn } from "../shared/pokapp.ts";
import { args, listApps, readApp, readJson, ROOT, safe, SHOTS, stop, toApp } from "./lib.ts";
import { LANGS, page } from "./page.ts";

// After this, Open-Pokko no longer trusts the catalogue. The workflow signs a fresh one every week.
const LIFE = 90 * 864e5;

const { options } = args();
const issued = options.issued ? Number(options.issued) : Date.now();
const out = path.resolve(options.out ?? path.join(ROOT, "dist"));
const catalogFile = path.resolve(options.catalog ?? path.join(ROOT, "build/catalog.json"));
// Emptied first, but only a folder this command made.
if (existsSync(out) && readdirSync(out).length && !existsSync(path.join(out, ".nojekyll"))) stop(`${out} is not empty, and I did not make it`);

const { ids, faults } = listApps(ROOT);
const folders = ids.map((id) => {
  const read = readApp(ROOT, id);
  faults.push(...read.faults.map((fault) => `${id}: ${fault}`));
  for (const shot of SHOTS) if (read.folder && !read.folder.shots[shot]) faults.push(`${id}: ${shot}.png is missing`);
  return read.folder!;
});
if (faults.length) stop(faults.join("\n"));

// withdrawn.json: [{ "id", "release", "fr", "en" }]. This release and the ones before are dangerous: whoever has one is told why.
const withdrawn: Withdrawn[] = readJson(path.join(ROOT, "withdrawn.json")).map(({ id, release, fr, en, ...more }) => {
  if (!isId(id) || !fr || !en || Object.keys(more).length) stop(`withdrawn.json: expected id, release, fr and en, not ${safe(JSON.stringify({ id, release, ...more }))}`);
  return { id, release, reason: en, translations: { fr } };
});

const reviewed: Record<string, string> = readJson(path.join(ROOT, "reviewed.json"));
rmSync(out, { recursive: true, force: true });
for (const dir of ["files", "shots", "fonts", "fr"]) mkdirSync(path.join(out, dir), { recursive: true });
// Its content in its name: a file never changes under the same address.
const write = (name: string, end: string, bytes: Buffer) => {
  const sha256 = digest(bytes);
  const file = `${name}-${sha256.slice(0, 8)}${end}`;
  writeFileSync(path.join(out, file), bytes);
  return { file, sha256 };
};

const apps: Entry[] = folders
  .filter(({ id, card }) => !withdrawn.some((w) => w.id === id && card.version <= w.release))
  .map((folder) => {
    const { id, card } = folder;
    const { format, version, html, ...said } = toApp(folder);
    const bytes = pack(toApp(folder));
    return {
      ...said,
      changes: card.en.changes,
      translations: { fr: card.fr },
      category: card.category,
      ...write(`files/${id}-${card.version}`, ".pokapp", bytes),
      bytes: bytes.length,
      reviewed: reviewed[id] === digest(html),
      shots: SHOTS.map((shot) => ({ ...write(`shots/${id}-${shot}`, ".png", folder.shots[shot]!), lang: shot.endsWith("-fr") ? "fr" : "en" })),
    };
  });

const catalog: Catalog = { format: "pokapp-catalog", version: 1, issued, expires: issued + LIFE, apps, withdrawn };
if (!readCatalog(catalog)) stop("This catalogue would be refused by Open-Pokko: check withdrawn.json and --issued.");
mkdirSync(path.dirname(catalogFile), { recursive: true });
writeFileSync(catalogFile, JSON.stringify(catalog));

// ── The public page ──
for (const file of ["page.css", "page.js", "cage.js", "favicon.svg", "og.png", "fonts"]) cpSync(path.join(ROOT, "site", file), path.join(out, file), { recursive: true });
cpSync(path.join(ROOT, "shared/mini-app.html"), path.join(out, "cage.html"));
for (const lang of LANGS) writeFileSync(path.join(out, lang === "en" ? "index.html" : `${lang}/index.html`), page(apps, lang));
// GitHub Pages serves the files as they are.
writeFileSync(path.join(out, ".nojekyll"), "");
console.log(`${apps.length} apps in ${path.relative(process.cwd(), out) || "."}/`);
