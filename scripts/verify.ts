// npm run verify [address]     downloads the published catalogue, and checks it the way Open-Pokko does
//   --against <dir>            everything online must also be, byte for byte, what is in this folder
//   --wait <seconds>           tries again for that long: a new version takes a moment to reach everyone
//   --keys <file>
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { catalogOf, digest, readSealed, signerOf, unpack } from "../shared/pokapp-node.ts";
import { MAX_CATALOG } from "../shared/pokapp.ts";
import { args, readJson, ROOT, stop } from "./lib.ts";

const { options, rest } = args();
const home = new URL(rest[0] ?? "https://open-pokko.github.io/mini-apps/");
const trusted: string[] = readJson(path.resolve(options.keys ?? path.join(ROOT, "keys.json")));
const dir = options.against && path.resolve(options.against);
const until = Date.now() + Number(options.wait ?? 0) * 1000;

async function download(file: string) {
  const url = new URL(file, home);
  if (url.origin !== home.origin || !url.pathname.startsWith(home.pathname)) throw new Error(`${file} is somewhere else`);
  const response = await fetch(url, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(20_000) });
  if (response.status !== 200) throw new Error(`${file}: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function check() {
  const text = (await download("catalog.json")).toString("utf8");
  if (text.length > MAX_CATALOG) throw new Error("catalog.json is too big");
  const sealed = readSealed(text);
  if (!sealed) throw new Error("catalog.json cannot be read");
  if (!signerOf(sealed, trusted)) throw new Error("the signature is not from a key in keys.json");
  const catalog = catalogOf(sealed);
  if (!catalog) throw new Error("the catalogue is not valid");
  if (catalog.expires < Date.now()) throw new Error("the catalogue has expired");
  for (const entry of catalog.apps) {
    const bytes = await download(entry.file);
    if (digest(bytes) !== entry.sha256 || bytes.length !== entry.bytes) throw new Error(`${entry.file} is not the file the catalogue describes`);
    const app = unpack(bytes);
    if (app.id !== entry.id || app.release !== entry.release || app.data) throw new Error(`${entry.file} is not the app the catalogue describes`);
    for (const shot of entry.shots) if (digest(await download(shot.file)) !== shot.sha256) throw new Error(`${shot.file} is not the picture the catalogue describes`);
  }
  if (dir)
    for (const name of readdirSync(dir, { recursive: true }) as string[]) {
      const file = path.join(dir, name);
      if (name !== ".nojekyll" && statSync(file).isFile() && digest(await download(name)) !== digest(readFileSync(file))) throw new Error(`${name} online is not the one we made`);
    }
  return `${catalog.apps.length} apps, dated ${new Date(catalog.issued).toISOString()}, valid until ${new Date(catalog.expires).toISOString().slice(0, 10)}`;
}

for (;;) {
  try {
    console.log(`All good: ${await check()}`);
    break;
  } catch (error) {
    if (Date.now() > until) stop(`Not good: ${error.message}`);
    console.log(`Not yet: ${error.message}`);
    await new Promise((done) => setTimeout(done, 10_000));
  }
}
