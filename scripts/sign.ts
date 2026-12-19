// npm run sign     signs build/catalog.json into dist/catalog.json
//   CATALOG_SIGNING_KEY         the secret key
//   CATALOG_SIGNING_KEY_NEXT    the next one, while we change keys (docs/maintaining.md)
//   --out <dir> --catalog <file> --keys <file>
// It runs no code from the apps, and needs nothing installed.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { digest, keyName, readSealed, seal, signerOf } from "../shared/pokapp-node.ts";
import { MAX_CATALOG, readCatalog } from "../shared/pokapp.ts";
import { args, readJson, ROOT, stop } from "./lib.ts";

const { options } = args();
const out = path.resolve(options.out ?? path.join(ROOT, "dist"));
const trusted: string[] = readJson(path.resolve(options.keys ?? path.join(ROOT, "keys.json")));
const { CATALOG_SIGNING_KEY: key, CATALOG_SIGNING_KEY_NEXT: next } = process.env;
if (!key) stop("CATALOG_SIGNING_KEY is missing. The steps are in docs/maintaining.md.");

const catalog = readCatalog(readJson(path.resolve(options.catalog ?? path.join(ROOT, "build/catalog.json"))));
if (!catalog) stop("The catalogue is not valid.");
// What is signed is what is really there, and nothing else is there.
const files = catalog.apps.flatMap((app) => [app, ...app.shots]);
for (const { file, sha256 } of files) if (digest(readFileSync(path.join(out, file))) !== sha256) stop(`${file} is not the file the catalogue describes.`);
const known = new Set(files.map(({ file }) => file));
for (const dir of ["files", "shots"]) for (const name of readdirSync(path.join(out, dir))) if (!known.has(`${dir}/${name}`)) stop(`${dir}/${name} is not in the catalogue.`);

let text = "";
try {
  text = seal(catalog, [key, next].filter((k) => k !== undefined && k !== "").map((k) => k.trim()));
} catch {
  // Never the error itself: it could show a piece of the key.
  stop("CATALOG_SIGNING_KEY is not a key made by npm run keygen.");
}
const sealed = readSealed(text)!;
const names = trusted.map(keyName);
if (!signerOf(sealed, trusted) || !sealed.signatures.every(({ key }) => names.includes(key))) stop("This key is not in keys.json: nobody would trust the catalogue.");
if (text.length > MAX_CATALOG) stop("The catalogue is too big for Open-Pokko.");
writeFileSync(path.join(out, "catalog.json"), text);
console.log(`Signed: ${catalog.apps.length} apps, dated ${new Date(catalog.issued).toISOString()}`);
