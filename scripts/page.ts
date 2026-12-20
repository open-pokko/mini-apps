// The public page of the catalogue, in each language: plain HTML, complete before any script runs.
import { type Entry, glyphOf } from "../shared/pokapp.ts";

export const LANGS = ["en", "fr"] as const;
type Lang = (typeof LANGS)[number];

const HOME = "https://open-pokko.github.io/mini-apps/";
const REPO = "https://github.com/open-pokko/mini-apps";
const WORDS = {
  en: {
    title: "Small apps for your Pokko",
    lede: "Made with a Pok, shared as a single file, installed in one click. Try one here: it opens locked in, and forgets what you type.",
    make: "Make yours",
    get: "Get Open-Pokko",
    skip: "Skip to the apps",
    apps: "The apps",
    other: "Français",
    by: "by",
    reviewed: "Reviewed",
    reviewedWhy: "Someone on the team read all of its code",
    try: "Try it",
    tryOne: (name: string) => `Try ${name}`,
    file: "Download",
    fileOne: (name: string) => `Download ${name} (.pokapp)`,
    shot: (name: string) => `${name} on a phone`,
    kb: "KB",
    steps: [
      ["Install it", "In your Pokko, open Marketplace, then Mini-apps. Or drop a downloaded .pokapp file on your own apps."],
      ["It stays locked in", "No Internet, no account, nothing of your Pokko but its own data. Being in the catalogue gives an app no extra right."],
      ["Nobody swaps it", "The catalogue is signed. Your Pokko checks the signature, then the fingerprint of each file, and refuses at the slightest doubt."],
    ],
    note: "Nothing you type here is kept",
    close: "Close",
    loading: "Opening…",
    failed: "This app could not be opened. Try again in a moment.",
    old: "This browser is too old to lock the app in safely. Update it to try the apps.",
    stopped: "This app misbehaved, so it was stopped.",
    cancel: "Cancel",
    categories: { health: "Health", focus: "Work", home: "Home", money: "Money", learning: "Learning", games: "Games", tools: "Tools" },
    footer: "MITNC-1.0 licensed · made by its contributors",
  },
  fr: {
    title: "Des petites apps pour ton Pokko",
    lede: "Faites avec un Pok, partagées en un seul fichier, installées en un clic. Essaie-les ici : elles s’ouvrent enfermées, et oublient ce que tu écris.",
    make: "Faire la tienne",
    get: "Installer Open-Pokko",
    skip: "Aller aux apps",
    apps: "Les apps",
    other: "English",
    by: "par",
    reviewed: "Relue",
    reviewedWhy: "Quelqu’un de l’équipe a lu tout son code",
    try: "Essayer",
    tryOne: (name: string) => `Essayer ${name}`,
    file: "Télécharger",
    fileOne: (name: string) => `Télécharger ${name} (.pokapp)`,
    shot: (name: string) => `${name} sur un téléphone`,
    kb: "Ko",
    steps: [
      ["Installe-la", "Dans ton Pokko, ouvre Marketplace, puis Mini-apps. Ou dépose un fichier .pokapp téléchargé sur tes propres apps."],
      ["Elle reste enfermée", "Ni Internet, ni compte, rien de ton Pokko à part ses propres données. Venir du catalogue ne donne aucun droit de plus."],
      ["Personne ne l’échange", "Le catalogue est signé. Ton Pokko vérifie la signature, puis l’empreinte de chaque fichier, et refuse au moindre doute."],
    ],
    note: "Rien de ce que tu écris ici n’est gardé",
    close: "Fermer",
    loading: "Ouverture…",
    failed: "Cette app n’a pas pu s’ouvrir. Réessaie dans un moment.",
    old: "Ce navigateur est trop ancien pour bien enfermer l’app. Mets-le à jour pour essayer.",
    stopped: "Cette app se comportait mal : elle a été arrêtée.",
    cancel: "Annuler",
    categories: { health: "Santé", focus: "Travail", home: "Maison", money: "Argent", learning: "Apprendre", games: "Jeux", tools: "Outils" },
    footer: "Licence MITNC-1.0 · fait par ses contributeurs",
  },
};

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
// Every text of an app goes through here.
const esc = (text: unknown) => String(text).replace(/[&<>"']/g, (c) => ESCAPES[c]);

const icon = (value: string, size: number) => {
  const glyph = glyphOf(value)!;
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="6" fill="${esc(glyph.color)}"/><path fill="#0B0B0D" d="${esc(glyph.path)}"/></svg>`;
};
const MARK = '<svg width="24" height="24" viewBox="0 0 100 100" aria-hidden="true"><path fill="#FF6B4A" d="M50 14c26 0 42 18 42 42 0 23-16 34-42 34S8 79 8 56c0-24 16-42 42-42Z"/><path fill="#FF6B4A" d="M50 15c0-8 5-12 12-12-1 8-5 12-12 12Z"/><ellipse cx="52" cy="48" rx="4.8" ry="10.5" fill="#0B0B0D"/><ellipse cx="72" cy="48" rx="4.8" ry="10.5" fill="#0B0B0D"/></svg>';

export function page(apps: Entry[], lang: Lang): string {
  const w = WORDS[lang];
  const up = lang === "en" ? "" : "../";
  const here = lang === "en" ? HOME : `${HOME}${lang}/`;
  const other = lang === "en" ? "fr/" : "../";

  const card = (app: Entry) => {
    const said = app.translations?.[lang] ?? app;
    return `
      <li class="card" id="${esc(app.id)}">
        <div class="shot"><img src="${up}${esc(app.shots.filter((shot) => shot.lang === lang)[1].file)}" width="390" height="780" alt="${esc(w.shot(said.name))}" loading="lazy" decoding="async"></div>
        <div class="about">
          ${icon(app.icon, 52)}
          <div>
            <h3>${esc(said.name)}</h3>
            <p class="by">${esc(w.categories[app.category as keyof typeof w.categories])} · <span>${w.by} ${esc(app.author || "?")}</span></p>
          </div>
          ${app.reviewed ? `<span class="badge" title="${esc(w.reviewedWhy)}"><svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="m3.5 8.5 3 3 6-7"/></svg>${w.reviewed}</span>` : ""}
        </div>
        <p class="what">${esc(said.description)}</p>
        <div class="acts">
          <button class="pill solid" type="button" hidden data-try="${up}${esc(app.file)}" data-sha="${esc(app.sha256)}" aria-label="${esc(w.tryOne(said.name))}">${w.try}</button>
          <a class="pill ghost" href="${up}${esc(app.file)}" download aria-label="${esc(w.fileOne(said.name))}">${w.file}<span>${Math.max(1, Math.round(app.bytes / 1000))} ${w.kb}</span></a>
        </div>
      </li>`;
  };

  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'; require-trusted-types-for 'script'; trusted-types 'none'">
<meta name="referrer" content="no-referrer">
<title>${w.title} · Open-Pokko</title>
<meta name="description" content="${esc(w.lede)}">
<meta name="theme-color" content="#0B0B0D">
<meta property="og:title" content="${w.title}">
<meta property="og:description" content="${esc(w.lede)}">
<meta property="og:image" content="${HOME}og.png">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${here}">
<link rel="alternate" hreflang="en" href="${HOME}">
<link rel="alternate" hreflang="fr" href="${HOME}fr/">
<link rel="icon" href="${up}favicon.svg" type="image/svg+xml">
<link rel="preload" href="${up}fonts/Geist-Variable.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${up}page.css">
<script type="module" src="${up}page.js"></script>
</head>
<body>
<a class="skip" href="#apps">${w.skip}</a>
<header class="nav">
  <a class="wordmark" href="https://open-pokko.github.io/website/">${MARK}<span><span class="dim">open-</span>pokko</span></a>
  <nav>
    <a href="${other}" hreflang="${lang === "en" ? "fr" : "en"}" lang="${lang === "en" ? "fr" : "en"}">${w.other}</a>
    <a href="${REPO}">GitHub</a>
  </nav>
</header>

<main>
  <section class="hero">
    <div class="icons" aria-hidden="true">${apps.slice(0, 6).map((app) => icon(app.icon, 56)).join("")}</div>
    <h1>${w.title}</h1>
    <p class="lede">${w.lede}</p>
    <div class="acts">
      <a class="pill solid" href="${REPO}/blob/main/CONTRIBUTING.md">${w.make}</a>
      <a class="pill ghost" href="https://github.com/open-pokko/open-pokko">${w.get}</a>
    </div>
  </section>

  <h2 class="sr" id="apps">${w.apps}</h2>
  <ul class="cards">${apps.map(card).join("")}
  </ul>

  <section class="steps">${w.steps.map(([title, text]) => `
    <div><h2>${title}</h2><p>${text}</p></div>`).join("")}
  </section>
</main>

<footer class="footer">
  <span>${w.footer}</span>
  <nav>
    <a href="https://open-pokko.github.io/website/">Open-Pokko</a>
    <a href="${REPO}">GitHub</a>
    <a href="https://github.com/open-pokko/.github/blob/main/SECURITY.md">${lang === "en" ? "Security" : "Sécurité"}</a>
  </nav>
</footer>

<dialog id="try" aria-labelledby="try-name" data-failed="${esc(w.failed)}" data-old="${esc(w.old)}" data-stopped="${esc(w.stopped)}" data-loading="${esc(w.loading)}" data-cancel="${esc(w.cancel)}">
  <div class="try-head">
    <div><strong id="try-name"></strong><span>${w.note}</span></div>
    <button class="pill ghost" type="button" id="try-close">${w.close}</button>
  </div>
  <div class="try-app"><iframe hidden></iframe><p role="status" id="try-state"></p></div>
</dialog>
</body>
</html>
`;
  // French wants a space before these, but never at the start of a line.
  return lang === "fr" ? html.replace(/ (?=[:;?!»])/g, "\u00a0") : html;
}
