// npm run new my-app     a new folder in apps/, from the template. If it is already there, only adds the files it lacks.
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isId } from "../shared/pokapp.ts";
import { args, ROOT, safe, stop } from "./lib.ts";

const [id] = args().rest;
if (!id) stop("Give it a name: npm run new my-app");
if (!isId(id)) stop(`${safe(id)} will not do: lowercase letters, digits and dashes, like my-app`);
const dir = path.join(ROOT, "apps", id);
const lacks = readdirSync(path.join(ROOT, "template")).filter((file) => !existsSync(path.join(dir, file)));
if (!lacks.length) stop(`apps/${id} already exists, and has everything`);

for (const file of lacks) cpSync(path.join(ROOT, "template", file), path.join(dir, file));
const card = path.join(dir, "app.json");
if (lacks.includes("app.json")) writeFileSync(card, readFileSync(card, "utf8").replace('"my-app"', JSON.stringify(id)));
console.log(`apps/${id} is ready. From the template, for you to change: ${lacks.join(", ")}.

  npm run try ${id}      opens it, and follows your changes
  npm run shoot ${id}    checks it and takes the four screenshots`);
