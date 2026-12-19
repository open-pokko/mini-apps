// The whole chain with a throwaway key: build, sign, put online, check. Then every way to cheat.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { ROOT } from "../scripts/lib.ts";
import { newKeys, readSealed, seal, unpack } from "../shared/pokapp-node.ts";
import { readCatalog } from "../shared/pokapp.ts";

const work = mkdtempSync(path.join(tmpdir(), "mini-apps-"));
const at = (...parts: string[]) => path.join(work, ...parts);
const key = newKeys();
const stranger = newKeys();
const DAY = 864e5;
let site = at("site");
let home = "";
let moved = false;

const server = http.createServer((request, response) => {
  if (moved) return void response.writeHead(302, { Location: "http://127.0.0.1:1/" }).end();
  try {
    response.end(readFileSync(path.join(site, decodeURIComponent(request.url!.slice("/mini-apps/".length)))));
  } catch {
    response.writeHead(404).end();
  }
});
before(async () => {
  writeFileSync(at("keys.json"), JSON.stringify([key.public]));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  home = `http://127.0.0.1:${(server.address() as any).port}/mini-apps/`;
});
after(() => {
  server.close();
  rmSync(work, { recursive: true });
});

const script = (name: string) => path.join(ROOT, "scripts", `${name}.ts`);
const build = (out: string, issued: number) => spawnSync(process.execPath, [script("build"), "--issued", String(issued), "--out", at(out), "--catalog", at(`${out}.json`)], { encoding: "utf8" });
const sign = (out: string, secret = key.secret, next = "", catalog = `${out}.json`) => spawnSync(process.execPath, [script("sign"), "--out", at(out), "--catalog", at(catalog), "--keys", at("keys.json")], { encoding: "utf8", env: { ...process.env, CATALOG_SIGNING_KEY: secret, CATALOG_SIGNING_KEY_NEXT: next } });
// Not spawnSync: the server lives in this process.
const verify = (...more: string[]) =>
  new Promise<string>((done) => {
    const child = spawn(process.execPath, [script("verify"), home, "--keys", at("keys.json"), ...more]);
    let said = "";
    child.stdout.on("data", (part) => (said += part));
    child.stderr.on("data", (part) => (said += part));
    child.on("close", (code) => done(`${code} ${said}`));
  });
const all = (dir: string) => (readdirSync(dir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name))).sort();

const now = Date.now();
test("built twice, the files are the same to the byte", () => {
  for (const out of ["site", "again"]) assert.equal(build(out, now).status, 0);
  assert.deepEqual(all(at("site")), all(at("again")));
  for (const file of all(at("site"))) assert.ok(readFileSync(at("site", file)).equals(readFileSync(at("again", file))), file);
  assert.ok(readFileSync(at("site.json")).equals(readFileSync(at("again.json"))));
  const { apps } = readCatalog(JSON.parse(readFileSync(at("site.json"), "utf8")))!;
  assert.equal(apps.length, 6);
  for (const app of apps) assert.equal(unpack(readFileSync(at("site", app.file))).data, undefined);
});

test("the key must be one everybody knows, and is never shown", () => {
  for (const [secret, next, said] of [
    ["", "", /CATALOG_SIGNING_KEY is missing/],
    ["bm90IGEga2V5", "", /not a key made by/],
    [stranger.secret, "", /not in keys\.json/],
    [key.secret, stranger.secret, /not in keys\.json/],
  ] as const) {
    const { status, stdout, stderr } = sign("site", secret, next);
    assert.equal(status, 1);
    assert.match(stderr, said);
    for (const part of [secret, next].filter(Boolean)) assert.ok(!`${stdout}${stderr}`.includes(part));
  }
  assert.equal(sign("site").status, 0);
});

test("online, everything is checked again", async () => {
  assert.match(await verify("--against", at("site")), /^0 All good: 6 apps/);
});

test("every way to cheat is refused", async () => {
  const signed = readFileSync(at("site/catalog.json"), "utf8");
  const sealed = readSealed(signed)!;
  const catalog = JSON.parse(sealed.signed);
  const [first] = catalog.apps;
  const cheat = async (said: RegExp, change: () => void, ...more: string[]) => {
    site = at("cheat");
    rmSync(site, { recursive: true, force: true });
    cpSync(at("site"), site, { recursive: true });
    change();
    const result = await verify(...more);
    assert.match(result, said);
    assert.match(result, /^1 /);
  };
  const put = (value: unknown) => writeFileSync(at("cheat/catalog.json"), typeof value === "string" ? value : JSON.stringify(value));

  await cheat(/not the file the catalogue describes/, () => {
    const bytes = readFileSync(at("cheat", first.file));
    bytes[bytes.length >> 1] ^= 1;
    writeFileSync(at("cheat", first.file), bytes);
  });
  await cheat(/not the picture/, () => writeFileSync(at("cheat", first.shots[0].file), "x"));
  // The catalogue changed, with the signature of the real one.
  await cheat(/signature/, () => put({ ...sealed, signed: sealed.signed.replace(first.sha256, "0".repeat(64)) }));
  await cheat(/signature/, () => put({ ...sealed, signatures: [] }));
  await cheat(/signature/, () => put({ ...sealed, signatures: [{ ...sealed.signatures[0], sig: Buffer.alloc(64).toString("base64") }] }));
  // Someone else's key, saying it is ours.
  await cheat(/signature/, () => {
    const theirs = readSealed(seal(catalog, [stranger.secret]))!;
    put({ ...theirs, signatures: [{ ...theirs.signatures[0], key: sealed.signatures[0].key }] });
  });
  await cheat(/cannot be read/, () => put("<!doctype html>"));
  await cheat(/expired/, () => put(seal({ ...catalog, issued: now - 99 * DAY, expires: now - 9 * DAY }, [key.secret])));
  // Signed by us, yet pointing somewhere else: the format itself refuses.
  for (const file of ["https://evil.example/a.pokapp", "//evil.example/a.pokapp", "../a.pokapp", "files/../../a.pokapp"]) assert.throws(() => seal({ ...catalog, apps: [{ ...first, file }] }, [key.secret]));
  // An older catalogue, real and still valid, put back online by someone else.
  await cheat(/catalog\.json online is not the one we made/, () => put(seal({ ...catalog, issued: now - DAY }, [key.secret])), "--against", at("site"));
  await cheat(/page\.js online is not the one we made/, () => writeFileSync(at("cheat/page.js"), "alert(1)"), "--against", at("site"));
  moved = true;
  await cheat(/302/, () => {});
  moved = false;
});

test("sign refuses a folder that was touched after the build", () => {
  const catalog = JSON.parse(readFileSync(at("site.json"), "utf8"));
  cpSync(at("again"), at("touched"), { recursive: true });
  writeFileSync(at("touched/files/extra-1-00000000.pokapp"), "x");
  assert.match(sign("touched", key.secret, "", "site.json").stderr, /extra.*is not in the catalogue/);
  rmSync(at("touched/files/extra-1-00000000.pokapp"));
  writeFileSync(at("touched", catalog.apps[0].file), "x");
  assert.match(sign("touched", key.secret, "", "site.json").stderr, /not the file the catalogue describes/);
});

test("changing keys: signed by both, old and new Pokkos follow", async () => {
  writeFileSync(at("keys.json"), JSON.stringify([key.public, stranger.public]));
  assert.equal(sign("site", key.secret, stranger.secret).status, 0);
  site = at("site");
  for (const known of [key, stranger]) {
    writeFileSync(at("keys.json"), JSON.stringify([known.public]));
    assert.match(await verify(), /^0 /);
  }
});
