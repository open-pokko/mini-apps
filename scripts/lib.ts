// Reads the apps of this repository. Whoever wrote them may be hostile: nothing here runs their code, follows a link,
// or prints a name that was not checked first.
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { digest } from "../shared/pokapp-node.ts";
import { appFault, CATEGORIES, glyphOf, isData, isId, lint, MAX_HTML, MAX_SHOT, type Finding, type PokApp } from "../shared/pokapp.ts";

export const ROOT = path.resolve(import.meta.dirname, "..");
export const THEMES = ["light", "dark"] as const;
export const SHOTS = ["light", "dark", "light-fr", "dark-fr"] as const;
// The screenshots are a phone, twice as sharp.
export const PHONE = { width: 390, height: 780 };

export type Said = { name: string; description: string; changes?: string };
export type Card = { id: string; version: number; author: string; category: string; fr: Said; en: Said };
// What the check does in the app. `data` fills it for the screenshots, as if it were `at`. Then, in the empty app, it plays `try`
// like a person would, reloads, and must find `keeps` on the screen. `fr` says each text of `data` in French.
export type Demo = { at: string; data: Record<string, unknown>; fr?: Record<string, string>; try: string[][]; keeps: string };
// localStorage only holds text: anything else in `data` is written as JSON, so that demo.json stays readable.
export const valuesOf = ({ data, fr = {} }: Demo, lang = "en"): Record<string, string> => {
  const words = new Map(lang === "fr" ? Object.entries(fr) : []);
  const said = (value: unknown): unknown =>
    typeof value === "string" ? (words.get(value) ?? value) : Array.isArray(value) ? value.map(said) : isObject(value) ? Object.fromEntries(Object.entries(value).map(([key, one]) => [words.get(key) ?? key, said(one)])) : value;
  return Object.fromEntries(Object.entries(data).map(([key, value]) => [key, typeof value === "string" ? (said(value) as string) : JSON.stringify(said(value))]));
};
export type Folder = { id: string; card: Card; html: string; icon: string; demo: Demo; shots: Partial<Record<(typeof SHOTS)[number], Buffer>> };

const FILES: Record<string, number> = { "app.json": 8_000, "app.html": MAX_HTML * 3, "icon.svg": 4_000, "demo.json": 300_000, ...Object.fromEntries(SHOTS.map((shot) => [`${shot}.png`, MAX_SHOT])) };

// Any text from an app, safe to print in a terminal, a log or a Markdown table.
export const safe = (text: unknown, max = 120) => String(text).replace(/[^\p{L}\p{N} .,:;!?'’"“”«»()/+=_#%&*-]/gu, "·").replace(/[#*_]/g, "\\$&").slice(0, max);

const isObject = (value: unknown): value is Record<string, any> => !!value && typeof value === "object" && !Array.isArray(value);
const only = (value: object, keys: string[]) => Object.keys(value).find((key) => !keys.includes(key));

// ── The icon: one shape, dark, on one colour ──
const ICON = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="(#[0-9A-Fa-f]{6})"\/><path fill="#0B0B0D" d="([^"<>]+)"\/><\/svg>\s*$/;
const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
export function readIcon(svg: string): { icon: string } | { fault: string } {
  const found = ICON.exec(svg);
  const icon = found && `${found[1]} ${found[2]}`;
  if (!icon || !glyphOf(icon)) return { fault: "icon.svg must keep the exact shape of template/icon.svg: only the colour and the path change" };
  if (contrast(found[1], "#0B0B0D") < 4.5) return { fault: "icon.svg: this colour is too dark behind a dark shape" };
  if (contrast(found[1], "#FFFFFF") < 1.25) return { fault: "icon.svg: this colour disappears on a white page" };
  return { icon };
}

// ── The screenshots: plain PNGs, with nothing tucked inside ──
export function pngFault(bytes: Buffer): string | null {
  if (bytes.length < 60 || bytes.readUInt32BE(0) !== 0x89504e47 || bytes.readUInt32BE(4) !== 0x0d0a1a0a) return "is not a PNG";
  const [width, height] = [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  if (width !== PHONE.width * 2 || height !== PHONE.height * 2) return `is ${width} × ${height}, not ${PHONE.width * 2} × ${PHONE.height * 2}`;
  let at = 8;
  while (at + 12 <= bytes.length) {
    const size = bytes.readUInt32BE(at);
    const kind = bytes.toString("latin1", at + 4, at + 8);
    if (!["IHDR", "PLTE", "tRNS", "sRGB", "gAMA", "IDAT", "IEND"].includes(kind)) return "carries something else than a picture";
    at += 12 + size;
    if (kind === "IEND") return at === bytes.length ? null : "carries something after the picture";
  }
  return "is cut off";
}

// ── A folder ──

// The ids of a root, refusing at once what is not a plain folder with a plain name.
export function listApps(root: string): { ids: string[]; faults: string[] } {
  const dir = path.join(root, "apps");
  const ids: string[] = [];
  const faults: string[] = [];
  if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return { ids, faults: ["apps/ is missing, or is not a folder"] };
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && isId(entry.name)) ids.push(entry.name);
    else faults.push(`apps/${safe(entry.name, 60)} is not a plain folder with a name like my-app`);
  }
  return { ids: ids.sort(), faults };
}

export type Read = { id: string; author?: string; folder: Folder | null; faults: string[]; findings: Finding[] };

export function readApp(root: string, id: string): Read {
  const faults: string[] = [];
  const dir = path.join(root, "apps", id);
  if (!isId(id) || !lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return { id, folder: null, faults: ["is not a folder"], findings: [] };
  const raw: Record<string, Buffer> = {};
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    // A symbolic link could point at the runner's own files.
    if (!Object.hasOwn(FILES, entry.name) || !entry.isFile()) faults.push(`${safe(entry.name, 60)} does not belong here: only ${Object.keys(FILES).join(", ")}`);
    else if (lstatSync(path.join(dir, entry.name)).size > FILES[entry.name]) faults.push(`${entry.name} is too big`);
    else raw[entry.name] = readFileSync(path.join(dir, entry.name));
  }
  for (const name of ["app.json", "app.html", "icon.svg", "demo.json"]) if (!raw[name]) faults.push(`${name} is missing`);
  const text = (name: string) => {
    try {
      return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(raw[name]);
    } catch {
      faults.push(`${name} is not plain UTF-8 text`);
      return "";
    }
  };
  const json = (name: string) => {
    try {
      const value = JSON.parse(text(name));
      if (isObject(value)) return value;
    } catch {}
    faults.push(`${name} is not valid JSON`);
    return null;
  };
  if (faults.length) return { id, folder: null, faults, findings: [] };

  const card = json("app.json");
  const demo = json("demo.json");
  const html = text("app.html");
  const drawn = readIcon(text("icon.svg"));
  if ("fault" in drawn) faults.push(drawn.fault);
  if (!card || !demo || "fault" in drawn) return { id, folder: null, faults, findings: [] };

  const extra = only(card, ["id", "version", "author", "category", "fr", "en"]);
  if (extra) faults.push(`app.json: unknown field ${safe(extra, 40)}`);
  if (card.id !== id) faults.push("app.json: id must be the name of the folder");
  if (!CATEGORIES.includes(card.category)) faults.push(`app.json: category must be one of ${CATEGORIES.join(", ")}`);
  if (typeof card.author !== "string" || !card.author.trim()) faults.push("app.json: author is missing");
  const blank = readJson(path.join(ROOT, "template/app.json"));
  if ([card.author === blank.author, card.fr?.name === blank.fr.name, card.en?.name === blank.en.name].includes(true)) faults.push("app.json: author and name are still the ones of the template");
  for (const said of [card.author, card.fr?.name, card.en?.name]) if (/\p{Script=Latin}/u.test(said) && /[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(said)) faults.push(`app.json: “${safe(said, 40)}” mixes letters that look alike, from two alphabets`);
  for (const lang of ["fr", "en"]) {
    const said = card[lang];
    if (!isObject(said)) faults.push(`app.json: ${lang} is missing`);
    else {
      const odd = only(said, ["name", "description", "changes"]);
      if (odd) faults.push(`app.json: unknown field ${lang}.${safe(odd, 40)}`);
      if (typeof said.description !== "string" || said.description.trim().length < 20) faults.push(`app.json: ${lang}.description must say what the app does, in a sentence`);
      if (said.description?.length > 200) faults.push(`app.json: ${lang}.description is too long (200 characters at most)`);
      if (card.version > 1 && (typeof said.changes !== "string" || !said.changes.trim())) faults.push(`app.json: ${lang}.changes must say what version ${safe(card.version, 8)} brings`);
      if (said.changes !== undefined && (typeof said.changes !== "string" || said.changes.length > 200)) faults.push(`app.json: ${lang}.changes is too long (200 characters at most)`);
    }
  }
  const steps = demo.try;
  if (only(demo, ["at", "data", "fr", "try", "keeps"]) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(demo.at) || !isObject(demo.data) || (demo.fr !== undefined && !isData(demo.fr)) || !isData(valuesOf(demo as Demo)) || typeof demo.keeps !== "string" || !demo.keeps.trim() || !Array.isArray(steps) || !steps.length || steps.length > 40 || !steps.every((s) => Array.isArray(s) && s.length >= 2 && s.length <= 3 && s.every((part) => typeof part === "string" && part.length <= 200) && ["click", "type", "press"].includes(s[0]))) faults.push("demo.json: expected at, data, try and keeps, as in template/demo.json");

  if (html.length > MAX_HTML) faults.push(`app.html is too long (${MAX_HTML.toLocaleString("en")} characters at most)`);
  for (const [what, rule] of Object.entries({ "start with <!doctype html>": /^<!doctype html>/i, "have a <title>": /<title>[^<]+<\/title>/i, 'have <meta name="viewport" content="width=device-width, initial-scale=1">': /<meta name="viewport" content="width=device-width, initial-scale=1[^"]*">/i, "handle prefers-color-scheme": /prefers-color-scheme/, 'have <meta name="color-scheme" content="light dark">': /<meta name="color-scheme" content="light dark">/i })) if (!rule.test(html)) faults.push(`app.html must ${what}`);
  if (/\b(?:animation|transition)\b/.test(html) && !/prefers-reduced-motion/.test(html)) faults.push("app.html moves things, so it must respect prefers-reduced-motion");
  if (/user-scalable\s*=\s*(?:no|0)|maximum-scale/i.test(html)) faults.push("app.html must let people zoom");

  const shots: Folder["shots"] = {};
  for (const shot of SHOTS) {
    const bytes = raw[`${shot}.png`];
    if (!bytes) continue;
    const fault = pngFault(bytes);
    if (fault) faults.push(`${shot}.png ${fault}: run npm run shoot ${id}`);
    else shots[shot] = bytes;
  }

  const folder = { id, card, html, icon: drawn.icon, demo, shots } as Folder;
  if (!faults.length) {
    const fault = appFault(toApp(folder));
    if (fault) faults.push(`app.json: ${safe(fault, 40)} is not valid`);
  }
  // The card is read by people, the demo is shown in the screenshots: both go through the same check as the code.
  const findings = lint(html);
  for (const [name, value] of [["app.json", card], ["demo.json", demo]] as const) {
    for (const found of lint(Object.values(flat(value)).join("\n"))) if (found.level === "block") findings.push({ ...found, excerpt: `${name}: ${found.excerpt}` });
  }
  for (const found of findings) if (found.level === "block") faults.push(`${WHY[found.code] ?? found.code}: ${safe(found.excerpt)}`);
  return { id, author: String(card.author), folder: faults.length ? null : folder, faults, findings };
}

const flat = (value: unknown): string[] => (typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(flat) : []);

export const WHY: Record<string, string> = {
  invisible: "hidden characters",
  external: "an Internet address",
  network: "tries to reach the Internet",
  leave: "tries to open another page",
  code: "builds code out of text",
  escaped: "code written so that nobody can read it",
  buried: "code hidden where nobody scrolls: far to the right, or after empty pages",
  lookalike: "a word that mixes two alphabets which look alike",
  blob: "a long unreadable block",
  minified: "minified code (a line of 800 characters or more)",
  password: "mentions a password, a key or a bank card",
  login: "mentions signing in",
  brand: "mentions a brand",
  clear: "erases everything at once (localStorage.clear)",
};

// What goes in the .pokapp. Never the demo, nor anyone's data.
export const toApp = ({ id, card, html, icon }: Pick<Folder, "id" | "card" | "html" | "icon">): PokApp => ({
  format: "pokapp",
  version: 1,
  id,
  release: card.version,
  name: card.en.name,
  icon,
  description: card.en.description,
  author: card.author,
  lang: "en",
  translations: { fr: { name: card.fr.name, description: card.fr.description } },
  html,
});

export const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8"));

// ── What changed since `base` ── An app that changes must say so with a higher version: people are only offered what goes up.
export function versionFaults(base: string, { folder }: Read): string[] {
  if (!folder || !existsSync(path.join(base, "apps", folder.id, "app.json"))) return [];
  const before = readApp(base, folder.id).folder;
  if (!before) return [];
  const [a, b] = [before, folder].map((f) => JSON.stringify({ ...toApp(f), release: 0 }));
  if (folder.card.version < before.card.version) return [`app.json: version goes down, from ${before.card.version} to ${folder.card.version}`];
  return a !== b && folder.card.version === before.card.version ? [`app.json: the app changed, so version must go up to ${before.card.version + 1}`] : [];
}

// What the person who reviews must not miss, between `base` and `root`: an app that goes away, changes hands, or signs as us.
export function notices(base: string, root: string): string[] {
  const authors = (dir: string) => new Map(listApps(dir).ids.map((id) => [id, readApp(dir, id).author ?? ""]));
  const [before, after] = [authors(base), authors(root)];
  const gone = [...before.keys()].filter((id) => !after.has(id)).map((id) => `apps/${id} disappears from the catalogue`);
  return gone.concat(
    [...after].filter(([id, author]) => author && before.get(id) !== author).flatMap(([id, author]) => {
      const was = before.get(id);
      const ours = /pokko/i.test(author);
      if (was === undefined) return ours ? [`apps/${id} is new, and signs as Open-Pokko`] : [];
      return [`apps/${id}: the author changes, from ${safe(was, 40)} to ${safe(author, 40)}${ours ? ", and signs as Open-Pokko" : ""}`];
    }),
  );
}

// ── What a pull request touches ── Files are compared, links are never followed. `ours`: what npm and our scripts leave behind.
function files(dir: string, ours: string[], under = ""): Map<string, string> {
  const found = new Map<string, string>();
  for (const entry of readdirSync(path.join(dir, under), { withFileTypes: true })) {
    const name = path.posix.join(under, entry.name);
    if (!under && [".git", ...ours].includes(entry.name)) continue;
    if (entry.isDirectory()) for (const [file, seal] of files(dir, ours, name)) found.set(file, seal);
    else found.set(name, entry.isFile() ? digest(readFileSync(path.join(dir, name))) : "not a file");
  }
  return found;
}
export function changes(base: string, root: string): string[] {
  const [before, after] = [files(base, ["node_modules", "dist", "build", "report"]), files(root, [])];
  return [...new Set([...before.keys(), ...after.keys()])].filter((name) => before.get(name) !== after.get(name)).sort();
}

export function args(argv = process.argv.slice(2)) {
  const options: Record<string, string> = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) rest.push(argv[i]);
    else options[argv[i].slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") && !["shoot", "static"].includes(argv[i].slice(2)) ? argv[++i] : "yes";
  }
  return { options, rest };
}

export function stop(message: string): never {
  console.error(message);
  process.exit(1);
}
