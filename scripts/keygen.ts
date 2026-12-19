// npm run keygen [file]    for maintainers: a new key to sign the catalogue. The steps are in docs/maintaining.md.
// The secret goes in a file only you can read. It is never printed.
import { writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { keyName, newKeys } from "../shared/pokapp-node.ts";
import { args, ROOT, stop } from "./lib.ts";

const file = path.resolve(args().rest[0] ?? path.join(homedir(), "open-pokko-apps.secret"));
if (!path.relative(ROOT, file).startsWith("..")) stop("Not inside this repository: a secret here could end up on GitHub.");
const keys = newKeys();
try {
  // wx: never over a key that is already there.
  writeFileSync(file, keys.secret, { mode: 0o600, flag: "wx" });
} catch (error) {
  stop(error.code === "EEXIST" ? `${file} already exists: move it away first, it may be the key in use.` : error.message);
}
console.log(`Secret key: ${file}
Public key (${keyName(keys.public)}): ${keys.public}

What to do with each of them: docs/maintaining.md`);
