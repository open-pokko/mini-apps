// The outside of the cage: opens an app nobody has to trust. Open-Pokko does the same thing (web/components/agents/cage.tsx).
// The app runs in a sandboxed frame, with no address, no cookies and no network. It can only ask for one thing: to save its own data.
const MAX_DATA = 1_000_000;

const isChanges = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  let size = 0;
  for (const [key, text] of Object.entries(value)) {
    if (key.length > 200 || (text !== null && typeof text !== "string")) return false;
    size += key.length + (text?.length ?? 0);
  }
  return size <= MAX_DATA;
};

// `values()` gives the app its data each time it starts, `save(changes)` receives what it writes, `stop(why)` says it was put to rest.
// `focus`: the keyboard goes to the app as soon as it opens.
export function openCage(frame, { html, values = () => ({}), save = () => {}, stop = () => {}, focus = false, dark = false, lang = "en", words = { ok: "OK", cancel: "Cancel" }, src = "cage.html" }) {
  let pipe;
  let heard = [];
  let starts = [];
  let gone;
  const halt = (why) => {
    close();
    stop(why);
  };
  // Too many messages, or too heavy (the browser unpacks them here, when `data` is read): the app is running wild, or trying to freeze the page.
  const read = (event) => {
    const now = Date.now();
    const start = performance.now();
    const { data } = event;
    heard = [...heard.filter((m) => now - m.at < 1000), { at: now, took: performance.now() - start }];
    if (heard.length <= 60 && heard.reduce((ms, m) => ms + m.took, 0) < 300) return data;
    halt("busy");
  };
  const listen = (event) => {
    if (event.source !== frame.contentWindow || event.origin !== "null" || read(event) !== "ready") return;
    clearTimeout(gone);
    const now = Date.now();
    starts = [...starts.filter((at) => now - at < 10_000), now];
    if (starts.length > 10) return halt("busy");
    const { port1, port2 } = new MessageChannel();
    pipe = port1;
    pipe.onmessage = obey;
    event.source.postMessage({ html, data: values(), dark, lang, words }, "*", [port2]);
    if (focus) frame.focus();
  };
  const obey = (event) => {
    const data = read(event);
    if (data === "leaving") {
      if (event.target !== pipe) return;
      clearTimeout(gone);
      gone = setTimeout(() => halt("left"), 2000);
    } else if (isChanges(data?.save)) save(data.save);
  };
  // Out of the page and back: the only sure way to stop what runs inside.
  const close = () => {
    window.removeEventListener("message", listen);
    clearTimeout(gone);
    pipe?.close();
    const [parent, next] = [frame.parentNode, frame.nextSibling];
    frame.removeAttribute("src");
    frame.remove();
    parent?.insertBefore(frame, next);
  };
  window.addEventListener("message", listen);
  frame.setAttribute("sandbox", "allow-scripts");
  frame.referrerPolicy = "no-referrer";
  frame.src = src;
  return close;
}
