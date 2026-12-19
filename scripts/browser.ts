// Opens apps in a real browser, in the same cage as Open-Pokko (shared/), with nothing to reach but this very server.
import { readFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Frame, type Page } from "playwright-core";
import { CAGE_HEADERS } from "../shared/cage-headers.mjs";
import { type Folder, PHONE, ROOT, safe, THEMES, valuesOf } from "./lib.ts";

const HOST = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Check</title><style>html,body{margin:0;height:100%}iframe{display:block;border:0;width:100%;height:100%}</style>
<iframe title="App"></iframe><script type="module">
import { openCage } from "/cage.js";
let close;
window.start = ({ html, data, dark, lang }) => {
  close?.();
  window.values = { ...data };
  window.stopped = null;
  document.documentElement.style.background = dark ? "#1A1A1C" : "#FFFFFF";
  close = openCage(document.querySelector("iframe"), { html, dark, lang, values: () => window.values, stop: (why) => (window.stopped = why), save: (changes) => { for (const [k, v] of Object.entries(changes)) v === null ? delete window.values[k] : (window.values[k] = v); } });
};
window.ready = true;
</script>`;

const CAGE = readFileSync(path.join(ROOT, "shared/mini-app.html"), "utf8");
const PROBE = CAGE.slice(0, CAGE.indexOf('Function("")')).split("\n").length - 1;

// The cage and its host page, on this machine only. A file gets what its address says after « ?since= ».
type Served = { type: string; body: string | Buffer };
export async function serveCage(more: Record<string, (since: string) => Served | Promise<Served>> = {}, port = 0) {
  const files: typeof more = {
    "/": () => ({ type: "text/html", body: HOST }),
    "/cage.js": () => ({ type: "text/javascript", body: readFileSync(path.join(ROOT, "site/cage.js")) }),
    "/cage.html": () => ({ type: "text/html", body: CAGE }),
    ...more,
  };
  const server = http.createServer(async (request, response) => {
    const { pathname, searchParams } = new URL(request.url!, "http://here");
    if (!Object.hasOwn(files, pathname)) return void response.writeHead(404).end();
    const { type, body } = await files[pathname](searchParams.get("since") ?? "");
    const cage = pathname === "/cage.html" ? Object.fromEntries(CAGE_HEADERS.map(({ key, value }) => [key, value])) : {};
    response.writeHead(200, { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store", ...cage }).end(body);
  });
  await new Promise<void>((done, failed) => server.once("error", failed).listen(port, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/`, close: () => server.close() };
}

// The screen's density goes to Chrome itself, the same as in newContext below: Chrome 159 applies a density given
// only by newContext twice in a frame of another process, and the app then sees half of its width.
const DENSITY = 2;

// In CI, the machine is thrown away and has no network: Chrome's own sandbox does not start there. On yours, it stays on.
export const openBrowser = (): Promise<Browser> => chromium.launch({ channel: "chrome", executablePath: process.env.CHROME, headless: true, chromiumSandbox: !process.env.CI, args: [`--force-device-scale-factor=${DENSITY}`] });

// ── Runs inside the app ──

const look = () => {
  const faults: string[] = [];
  const name = (el: Element) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${typeof el.className === "string" && el.className ? `.${el.className.split(" ")[0]}` : ""} “${(el.textContent ?? "").trim().slice(0, 24)}”`;
  const shown = (el: Element) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return box.width > 1 && box.height > 1 && style.visibility !== "hidden" && el.checkVisibility({ checkOpacity: true });
  };
  if (document.documentElement.scrollWidth > innerWidth + 1) faults.push(`is wider than the screen (${document.documentElement.scrollWidth} px in ${innerWidth})`);

  for (const el of document.querySelectorAll("button, a[href], input, select, textarea, [role=button]")) {
    if (!shown(el) || (el as HTMLInputElement).type === "hidden") continue;
    const labels = (el as HTMLInputElement).labels;
    const said = el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.getAttribute("title") || [...(labels ?? [])].map((l) => l.textContent).join("").trim() || (el.matches("button, a, [role=button]") ? (el.textContent ?? "").trim() : "");
    if (!said) faults.push(`${name(el)} has no name for a screen reader`);
    const box = (labels?.length ? labels[0] : el).getBoundingClientRect();
    if (Math.max(box.height, el.getBoundingClientRect().height) < 24) faults.push(`${name(el)} is too small for a finger (${Math.round(box.height)} px high)`);
  }

  // Contrast of every piece of text with what is behind it.
  const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  canvas.canvas.width = canvas.canvas.height = 1;
  const rgba = (color: string) => {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = color;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top: number[], under: number[]) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);
  const light = ([r, g, b]: number[]) => [r, g, b].map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set<Element>();
  while (walk.nextNode()) {
    const el = walk.currentNode.parentElement!;
    // A value that was never meant to be read.
    const odd = /^(?:false|true|null)$|\b(?:undefined|NaN)\b|\[object \w+\]/.exec(walk.currentNode.textContent!.trim());
    if (odd && !el.closest("script, style") && shown(el)) faults.push(`${name(el)} shows “${odd[0]}”`);
    if (seen.has(el) || !walk.currentNode.textContent!.trim() || el.closest("svg, script, style, :disabled, [aria-disabled=true]") || !shown(el)) continue;
    seen.add(el);
    const layers: number[][] = [];
    let image = false;
    for (let at: Element | null = el; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (style.backgroundImage !== "none") image = true;
      layers.unshift(rgba(style.backgroundColor));
    }
    if (image) continue;
    const back = layers.reduce((under, top) => over(top, under), rgba("Canvas"));
    const style = getComputedStyle(el);
    const front = over(rgba(style.color), back);
    const [hi, lo] = [light(front), light(back)].sort((a, b) => b - a);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const size = parseFloat(style.fontSize);
    const big = size >= 24 || (size >= 18.6 && Number(style.fontWeight) >= 700);
    if (ratio < (big ? 3 : 4.5)) faults.push(`${name(el)} is hard to read (contrast ${ratio.toFixed(1)})`);
  }
  return [...new Set(faults)].slice(0, 12);
};

// Everything a person can read, fields included.
const words = () => `${document.body.innerText}\n${[...document.querySelectorAll("input, textarea, select")].map((el) => (el as HTMLInputElement).value).join("\n")}\n${[...document.querySelectorAll("[aria-label]")].map((el) => el.getAttribute("aria-label")).join("\n")}`;

// ── The visit ──

export type Visit = { faults: string[]; pictures: Record<string, Buffer> };

export async function visit(browser: Browser, url: string, folder: Folder): Promise<Visit> {
  const faults: string[] = [];
  const pictures: Record<string, Buffer> = {};
  const say = (where: string, text: string) => faults.push(`${where}: ${safe(text, 200)}`);

  const at = async (where: string, options: Parameters<Browser["newContext"]>[0], run: (open: (data: Record<string, string>, lang: string) => Promise<Frame>, page: Page) => Promise<void>) => {
    const context: BrowserContext = await browser.newContext({ deviceScaleFactor: DENSITY, timezoneId: "Europe/Paris", reducedMotion: "reduce", serviceWorkers: "block", ...options });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date(`${folder.demo.at}:00+01:00`));
    // Nothing exists outside: no request may leave, and trying is already a fault.
    await context.route("**/*", (route) => {
      if (new URL(route.request().url()).origin === new URL(url).origin) return route.continue();
      say(where, `tried to reach ${route.request().url()}`);
      return route.abort();
    });
    page.on("pageerror", (error) => say(where, `error: ${error.message}`));
    page.on("console", (message) => {
      const text = message.text();
      // What the cage itself makes Chrome say: a wall it does not know yet, and forms, which the cage gives back to the app.
      if (message.type() !== "error" || /Unrecognized Content-Security-Policy directive 'webrtc'|^Blocked form submission/.test(text)) return;
      // On opening, the cage tries to build code, to be sure it cannot. Anywhere else, that is the app trying.
      if (/requires 'TrustedScript'/.test(text) && message.location().lineNumber === PROBE) return;
      say(where, text);
    });
    page.on("popup", () => say(where, "tried to open a window"));
    page.on("download", () => say(where, "tried to download a file"));
    try {
      await page.goto(url);
      await page.waitForFunction("window.ready");
      const open = async (data: Record<string, string>, lang: string) => {
        await page.evaluate(([app]) => (window as any).start(app), [{ html: folder.html, data, dark: options!.colorScheme === "dark", lang }]);
        await page.waitForTimeout(250);
        const frame = page.frames().find((f) => f.url().endsWith("/cage.html"));
        if (!frame) throw new Error("the app did not open");
        await frame.waitForFunction(() => document.readyState === "complete" && !!document.body, undefined, { timeout: 8000 });
        await frame.waitForTimeout(250);
        if ((await frame.evaluate(words)).trim().length < 10) say(where, "the screen is empty");
        return frame;
      };
      await run(open, page);
      const stopped = await page.evaluate(() => (window as any).stopped);
      if (stopped) say(where, stopped === "busy" ? "the app runs wild: it was stopped" : "the app tried to go to another page: it was stopped");
    } catch (error) {
      say(where, String(error.message).split("\n")[0]);
    } finally {
      await context.close();
    }
  };
  const check = async (where: string, frame: Frame) => (await frame.evaluate(look)).forEach((fault) => say(where, fault));
  const demo = valuesOf(folder.demo);

  await Promise.all([
    ...THEMES.map((theme) =>
      at(`phone, ${theme}`, { viewport: PHONE, hasTouch: true, isMobile: true, colorScheme: theme }, async (open, page) => {
        const frame = await open(demo, "en");
        pictures[theme] = await page.screenshot();
        await check(`phone, ${theme}`, frame);
        // The same data gives the same screen again.
        const before = await frame.evaluate(words);
        const saved = await page.evaluate(() => (window as any).values);
        const again = await open(saved, "en");
        if ((await again.evaluate(words)) !== before) say(`phone, ${theme}`, "the data does not come back the same after a reload");
        const french = await open(valuesOf(folder.demo, "fr"), "fr");
        if ((await french.evaluate(words)) === before) say(`phone, ${theme}`, "the app says the same thing in French and in English (navigator.language)");
        await check(`phone, ${theme}, French`, french);
        pictures[`${theme}-fr`] = await page.screenshot();
      }),
    ),
    ...THEMES.map((theme) =>
      at(`small phone, empty, ${theme}`, { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, colorScheme: theme }, async (open, page) => {
        const frame = await open({}, "en");
        pictures[`empty-${theme}`] = await page.screenshot();
        await check(`small phone, empty, ${theme}`, frame);
      }),
    ),
    at("computer", { viewport: { width: 1280, height: 800 }, colorScheme: "dark" }, async (open, page) => {
      const frame = await open(demo, "en");
      pictures.computer = await page.screenshot();
      await check("computer", frame);
    }),
    at("using it", { viewport: PHONE, colorScheme: "light" }, async (open, page) => {
      const frame = await open({}, "en");
      for (const [act, target, text] of folder.demo.try) {
        try {
          if (act === "click") await frame.locator(target).first().click({ timeout: 4000 });
          else if (act === "type") await frame.locator(target).first().fill(text ?? "", { timeout: 4000 });
          else await page.keyboard.press(target);
        } catch {
          return say("using it", `could not ${act} ${target}`);
        }
        await frame.waitForTimeout(120);
        await check("using it", frame);
      }
      pictures.used = await page.screenshot();
      await frame.waitForTimeout(400);
      const saved = await page.evaluate(() => (window as any).values);
      if (!Object.keys(saved).length) return say("using it", "nothing was saved in localStorage");
      const again = await open(saved, "en");
      if (!(await again.evaluate(words)).includes(folder.demo.keeps)) say("using it", `after a reload, “${folder.demo.keeps}” is gone`);
    }),
  ]);
  return { faults: [...new Set(faults)], pictures };
}
