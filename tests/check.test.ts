// What a pull request could try, on copies of the template.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { changes, listApps, notices, readApp, ROOT, safe, versionFaults } from "../scripts/lib.ts";

const made: string[] = [];
after(() => made.forEach((dir) => rmSync(dir, { recursive: true })));

// A repository with one good app, « notes ».
function repo() {
  const root = mkdtempSync(path.join(tmpdir(), "mini-apps-"));
  made.push(root);
  const dir = path.join(root, "apps/notes");
  cpSync(path.join(ROOT, "template"), dir, { recursive: true });
  edit(dir, "app.json", (text) => text.replace("my-app", "notes").replace("Mon app", "Mes notes").replace("My app", "My notes").replace("your name or nickname", "ana"));
  return { root, dir };
}
const edit = (dir: string, file: string, change: (text: string) => string) => writeFileSync(path.join(dir, file), change(readFileSync(path.join(dir, file), "utf8")));
const card = (dir: string, change: (card: any) => void) =>
  edit(dir, "app.json", (text) => {
    const value = JSON.parse(text);
    change(value);
    return JSON.stringify(value);
  });
const faults = (root: string) => readApp(root, "notes").faults.join("\n");

test("the apps of this repository pass, and so does the template once it has a name", () => {
  const { ids, faults: strays } = listApps(ROOT);
  assert.deepEqual(strays, []);
  for (const id of ids) assert.deepEqual(readApp(ROOT, id).faults, [], id);
  assert.equal(faults(repo().root), "");
});

test("links and stray files never get in", () => {
  const { root, dir } = repo();
  symlinkSync("/etc/passwd", path.join(dir, "light.png"));
  writeFileSync(path.join(dir, "run.sh"), "echo hi");
  assert.match(faults(root), /light\.png does not belong here/);
  assert.match(faults(root), /run\.sh does not belong here/);
  symlinkSync("/etc", path.join(root, "apps/etc"));
  mkdirSync(path.join(root, "apps/$(touch pwned)"));
  mkdirSync(path.join(root, "apps/__proto__"));
  const { ids, faults: strays } = listApps(root);
  assert.deepEqual(ids, ["notes"]);
  assert.equal(strays.length, 3);
  // What ends up in a log or in the summary cannot be read as a command or as Markdown.
  assert.ok(!/[$`<>|[\]\n]/.test(strays.join("")));
  assert.equal(safe("::set-output name=x::\n## [click](javascript:1) <img>"), "::set-output name=x::·\\#\\# ·click·(javascript:1) ·img·");
});

test("an app that hides something is refused", () => {
  const slip: [RegExp, (html: string) => string][] = [
    [/Internet address/, (html) => html.replace("<main>", '<main><img src="https://evil.example/x.png" alt="">')],
    [/reach the Internet/, (html) => html.replace("draw();\n</script>", "fetch('/x');\n</script>")],
    [/hidden characters/, (html) => html.replace("Nothing yet", "Nothing\u202E yet")],
    [/builds code out of text/, (html) => html.replace("draw();\n</script>", "[]['constructor'];\n</script>")],
    [/a password/, (html) => html.replace('maxlength="200"', 'type="password"')],
    [/signing in/, (html) => html.replace("Nothing yet.", "Your session expired, sign in.")],
    [/nobody can read/, (html) => html.replace("draw();\n</script>", 'const x = "\\x66\\x65\\x74\\x63\\x68";\n</script>')],
    [/another page/, (html) => html.replace("draw();\n</script>", "location.href = x;\n</script>")],
    [/minified/, (html) => html.replace("draw();\n</script>", `${"a = b + c; ".repeat(90)}\n</script>`)],
    [/let people zoom/, (html) => html.replace("initial-scale=1", "initial-scale=1, user-scalable=no")],
    [/prefers-color-scheme/, (html) => html.replaceAll("prefers-color-scheme", "prefers-contrast")],
  ];
  for (const [expected, change] of slip) {
    const { root, dir } = repo();
    edit(dir, "app.html", change);
    assert.match(faults(root), expected);
  }
  // The same eyes on the card and on the demo data, which nobody thinks of reading.
  const { root, dir } = repo();
  edit(dir, "demo.json", (text) => text.replace("Call the dentist", "see https://evil.example"));
  assert.match(faults(root), /demo\.json: .*evil/);
});

test("a card must be complete, true, and in both languages", () => {
  const wrong: [RegExp, (card: any) => void][] = [
    [/id must be the name of the folder/, (c) => (c.id = "other")],
    [/fr is missing/, (c) => delete c.fr],
    [/en\.description/, (c) => (c.en.description = "Nice")],
    [/category/, (c) => (c.category = "crypto")],
    [/still the ones of the template/, (c) => (c.author = "your name or nickname")],
    [/unknown field homepage/, (c) => (c.homepage = "https://x.example")],
    [/en\.changes must say/, (c) => (c.version = 2)],
    [/name is not valid/, (c) => (c.en.name = "<b>Notes</b>")],
    [/letters that look alike/, (c) => (c.en.name = "Nоtes")], // the « о » is Cyrillic
    [/letters that look alike/, (c) => (c.author = "Open-Pοkko")], // the « ο » is Greek
    [/release is not valid/, (c) => (c.version = "1; rm -rf /")],
  ];
  for (const [expected, change] of wrong) {
    const { root, dir } = repo();
    card(dir, change);
    assert.match(faults(root), expected);
  }
  const { root, dir } = repo();
  edit(dir, "icon.svg", (svg) => svg.replace("<path", '<image href="x"/><path'));
  assert.match(faults(root), /icon\.svg/);
  edit(dir, "icon.svg", () => readFileSync(path.join(ROOT, "template/icon.svg"), "utf8").replace("#A1A1AA", "#1F2937"));
  assert.match(faults(root), /too dark/);
});

test("pictures carry nothing but a picture", () => {
  const { root, dir } = repo();
  const good = readFileSync(path.join(ROOT, "apps/focus/light.png"));
  writeFileSync(path.join(dir, "light.png"), good);
  assert.equal(faults(root), "");
  writeFileSync(path.join(dir, "light.png"), Buffer.concat([good, Buffer.from("<script>")]));
  assert.match(faults(root), /something after the picture/);
  writeFileSync(path.join(dir, "light.png"), good.subarray(0, 5000));
  assert.match(faults(root), /cut off/);
  writeFileSync(path.join(dir, "light.png"), "<svg/>".repeat(20));
  assert.match(faults(root), /not a PNG/);
});

test("a change goes up one version, and an app comes alone", () => {
  const [base, next] = [repo(), repo()];
  assert.deepEqual(versionFaults(base.root, readApp(next.root, "notes")), []);
  edit(next.dir, "app.html", (html) => html.replace("Nothing yet", "Nothing here"));
  assert.match(versionFaults(base.root, readApp(next.root, "notes"))[0], /must go up to 2/);
  card(next.dir, (c) => Object.assign(c, { version: 2, fr: { ...c.fr, changes: "Un mot" }, en: { ...c.en, changes: "One word" } }));
  assert.deepEqual(versionFaults(base.root, readApp(next.root, "notes")), []);
  // Back to the first one: refused, people would never get it.
  assert.match(versionFaults(next.root, readApp(base.root, "notes"))[0], /goes down/);
  // The same pull request also loosens the check, or adds a workflow.
  assert.deepEqual(changes(base.root, next.root), ["apps/notes/app.html", "apps/notes/app.json"]);
  mkdirSync(path.join(next.root, ".github/workflows"), { recursive: true });
  writeFileSync(path.join(next.root, ".github/workflows/x.yml"), "on: push");
  const { status, stdout } = spawnSync(process.execPath, [path.join(ROOT, "scripts/check.ts"), "--static", "--root", next.root, "--base", base.root, "--out", path.join(next.root, "report")], { encoding: "utf8" });
  assert.equal(status, 1);
  assert.match(stdout, /make two pull requests.*workflows\/x\.yml/);
});

test("nothing slips in next to an app, not even where nobody looks", () => {
  const [base, next] = [repo(), repo()];
  // What npm ci leaves in our own copy does not count.
  for (const [dir, name] of [[base.root, "ours"], [next.root, "theirs"]]) {
    mkdirSync(path.join(dir, "node_modules"));
    writeFileSync(path.join(dir, "node_modules", `${name}.js`), "x");
  }
  writeFileSync(path.join(next.root, "dist"), "x");
  assert.deepEqual(changes(base.root, next.root), ["dist", "node_modules/theirs.js"]);
});

test("the reviewer is told who signs, and what disappears", () => {
  const [base, next] = [repo(), repo()];
  const told = () => notices(base.root, next.root);
  assert.deepEqual(told(), []);
  card(next.dir, (c) => (c.author = "someone else"));
  assert.match(told().join(), /apps\/notes: the author changes, from .* to someone else/);
  card(next.dir, (c) => (c.author = "The Open Pokko team"));
  assert.match(told().join(), /signs as Open-Pokko/);
  cpSync(next.dir, path.join(next.root, "apps/other"), { recursive: true });
  card(path.join(next.root, "apps/other"), (c) => (c.id = "other"));
  rmSync(next.dir, { recursive: true });
  assert.match(told().join(), /apps\/notes disappears.*apps\/other is new, and signs as Open-Pokko/s);
});
