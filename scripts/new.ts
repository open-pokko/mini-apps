// npm run new my-app     a new folder in apps/, from the template
import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isId } from "../shared/pokapp.ts";
import { args, ROOT, safe, stop } from "./lib.ts";

const [id] = args().rest;
if (!id) stop("Give it a name: npm run new my-app");
if (!isId(id)) stop(`${safe(id)} will not do: lowercase letters, digits and dashes, like my-app`);
const dir = path.join(ROOT, "apps", id);
if (existsSync(dir)) stop(`apps/${id} already exists`);

cpSync(path.join(ROOT, "template"), dir, { recursive: true });
const card = path.join(dir, "app.json");
writeFileSync(card, readFileSync(card, "utf8").replace('"my-app"', JSON.stringify(id)));
console.log(`apps/${id} is ready.

  npm run try ${id}      opens it, and follows your changes
  npm run shoot ${id}    checks it and takes the two screenshots`);
