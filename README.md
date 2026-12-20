<p align="center">
  <img src="docs/banner.png" alt="Pokko Apps: small apps, made with Poks, signed and locked in" width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MITNC--1.0-18181c?style=flat-square&labelColor=35353b" alt="MITNC-1.0 license"></a>
  <img src="https://img.shields.io/badge/Node-24-18181c?style=flat-square&labelColor=35353b" alt="Node 24">
  <img src="https://img.shields.io/badge/signed-Ed25519-18181c?style=flat-square&labelColor=35353b" alt="Signed with Ed25519">
  <img src="https://img.shields.io/badge/status-early-18181c?style=flat-square&labelColor=35353b" alt="Early stage">
</p>

<p align="center">
  <a href="https://open-pokko.github.io/mini-apps/">Try the apps</a> ·
  <a href="#whats-inside">What's inside</a> ·
  <a href="#why-its-safe">Why it's safe</a> ·
  <a href="#add-your-app">Add your app</a> ·
  <a href="#your-own-catalogue">Your own catalogue</a>
</p>

---

The catalogue behind the **Mini-apps** shelf of [Open-Pokko](https://github.com/open-pokko/open-pokko)'s Marketplace: small apps made with a Pok and shared by the community, in French and in English. Install one in a click. Your data stays on your server, and an update never touches it.

## What's inside

| | App | Does |
|---|---|---|
| <img src="apps/workout/icon.svg" width="32" alt=""> | **Workout** (Séances) | logs your lifting sets in two taps, with what you did last time in front of you |
| <img src="apps/focus/icon.svg" width="32" alt=""> | **Focus** (Concentration) | times your work, even with the app closed, and shows your week |
| <img src="apps/groceries/icon.svg" width="32" alt=""> | **Groceries** (Courses) | sorts your list by aisle as you write it |
| <img src="apps/split/icon.svg" width="32" alt=""> | **Split** (Partage) | shares the costs of a trip, and finds the fewest transfers to be even |
| <img src="apps/flashcards/icon.svg" width="32" alt=""> | **Flashcards** (Cartes de révision) | turns your notes into cards that come back right before you forget them |
| <img src="apps/merge/icon.svg" width="32" alt=""> | **Merge** (Fusion) | a little game where two Poks of a kind become one |

## Why it's safe

A Pok from the [Shop](https://github.com/open-pokko/shop) is only text. An app is code, so we assume it is hostile and lock it in:

1. **The cage.** An app runs in a closed frame: no Internet, no account, nothing of your Pokko but its own data. Coming from here gives it no extra right.
2. **The signature.** The catalogue is signed (Ed25519) by this repository, and Open-Pokko knows the key. A changed, expired or older catalogue is refused.
3. **The fingerprint.** Each file must match its sha256 in the signed catalogue, which cannot point to another site.
4. **The check.** Each pull request goes through a scan (addresses, hidden code, fake sign-in screens) and is opened in a real browser, with no network.
5. **The review.** A person reads each app before it gets in. The *Reviewed* badge names the exact code they read: change a letter, and it goes away.

The scan catches the classic traps, not everything. That is why the cage exists.

## Layout

```
apps/<id>/         one app: its card, its code, its icon, four screenshots. Everything is readable
template/          where a new app starts from
shared/            the cage and the format, the same files as in Open-Pokko
scripts/           create, try, check, build, sign, verify (Node only; a browser for the check)
site/              the public page
reviewed.json      the apps a person has read
withdrawn.json     the apps taken back because they are dangerous
keys.json          the public keys of the catalogue
```

The `.pokapp` files and the catalogue are never in Git: the workflow makes them, always the same from the same sources. The format is described in [Open-Pokko's documentation](https://github.com/open-pokko/open-pokko/blob/main/docs/pokapp.md).

## Add your app

```sh
npm ci
npm run new my-app     # a folder to start from
npm run try my-app     # opens it, in the same cage as Open-Pokko
npm run shoot my-app   # checks everything and takes the screenshots
```

Already made one in your Pokko? *Propose to the catalogue*, in its menu, gives you the folder ready. The rest is in [CONTRIBUTING.md](CONTRIBUTING.md).

## Your own catalogue

For a team or a school: fork this repository, make your own key ([how](docs/maintaining.md#the-key)), and point your Open-Pokko at it with `POKKO_APPS_URL` and `POKKO_APPS_KEY`. Your catalogue is shown as yours, never as ours.

[MITNC-1.0](LICENSE): MIT-style terms for everyone except Anthropic, PBC. It is source-available, not an OSI-approved open source license. Third-party code keeps its own license, and versions published before this change stay under MIT.
