// « Try it »: downloads the very file people install, checks its fingerprint, and opens it in the cage.
import { openCage } from "./cage.js";

const MAX = 8_000_000;
const box = document.getElementById("try");
const frame = box.querySelector("iframe");
const state = document.getElementById("try-state");
const words = box.dataset;
let close;
let turn = 0; // only the last app asked for opens

async function download(button) {
  const response = await fetch(button.dataset.try, { redirect: "error" });
  const bytes = await response.arrayBuffer();
  const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (!response.ok || sha !== button.dataset.sha) throw new Error("not the file of the catalogue");
  let text = "";
  for await (const part of read(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream()))) {
    text += part;
    if (text.length > MAX) throw new Error("too big");
  }
  return JSON.parse(text);
}
// Safari cannot loop over a stream yet.
async function* read(stream) {
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    yield value;
  }
}

function end(message) {
  close?.();
  close = undefined;
  frame.hidden = true;
  state.textContent = message;
}

async function open(button) {
  const mine = ++turn;
  const name = button.closest(".card").querySelector("h3").textContent;
  document.getElementById("try-name").textContent = frame.title = name;
  // Without this, the browser cannot keep the app from building new code: the cage would refuse to start.
  const old = !window.trustedTypes;
  end(old ? words.old : words.loading);
  box.showModal();
  if (old) return;
  try {
    const { html } = await download(button);
    if (mine !== turn || !box.open) return;
    // What the app saves stays here, in memory, until you close it.
    const values = {};
    state.textContent = "";
    frame.hidden = false;
    close = openCage(frame, {
      html,
      focus: true,
      dark: true,
      lang: document.documentElement.lang,
      words: { ok: "OK", cancel: words.cancel },
      src: new URL("cage.html", import.meta.url).href,
      values: () => values,
      save: (changes) => Object.entries(changes).forEach(([key, value]) => (value === null ? delete values[key] : (values[key] = value))),
      stop: () => end(words.stopped),
    });
  } catch {
    if (mine === turn) end(words.failed);
  }
}

for (const button of document.querySelectorAll("[data-try]")) {
  button.hidden = false;
  button.onclick = () => open(button);
}
document.getElementById("try-close").onclick = () => box.close();
box.onclose = () => {
  turn++;
  end("");
};
// A click beside the phone closes it.
box.onclick = (event) => event.target === box && box.close();
