# Add an app

First time here? [Being on our Discord is required](https://github.com/open-pokko/.github/blob/main/CONTRIBUTING.md#your-first-contribution): tell us about your app there, then open an [issue](https://github.com/open-pokko/mini-apps/issues) and wait for it to be assigned to you. Without that, your pull request is closed automatically.

You need [Node 24](https://nodejs.org) and Chrome.

1. **Create.** `npm ci`, then `npm run new my-app`. Or, from your Pokko, *Propose to the catalogue* in the app's menu: put the folder in `apps/`, and the same command with its name adds the files it lacks.
2. **Write.** One file, `app.html`, with its style and its script inside. `npm run try my-app` opens it in the same cage as Open-Pokko, and opens it again each time you save.
3. **Fill the card**, `app.json`: `name` and `description` in French (`fr`) and in English (`en`), `author`, and a `category`: `health`, `focus`, `home`, `money`, `learning`, `games` or `tools`.
4. **Fill `demo.json`.** `data` is what the screenshots show, `at` the moment they are taken, and `fr` the same words in French. `try` is what the check does in the empty app (`click`, `type`, `press`), and `keeps` the text that must still be there after a reload.
5. **Check.** `npm run shoot my-app` checks everything, opens the app on a phone, a small phone and a computer, in light and in dark, and takes the four screenshots, in both languages.
6. **Send.** Open a pull request that only touches `apps/my-app/`, with `Closes #<issue>` in its description.

To update an app, add one to `version` and say what is new in `fr.changes` and `en.changes`. Keep reading the data your older versions wrote: people's data stays, and they can go back.

## A good app

- Does one thing, and does it well. Useful the first time you open it, and beautiful even when empty.
- Works without the Internet, with a finger, with the keyboard, in light and in dark, on a small screen.
- Can be read: enough contrast, a name on every field, and text that grows when people ask for it.
- Speaks French or English, following `navigator.language`.
- Keeps its data in `localStorage` (1 MB at most). Nothing else lasts.

## Its code

- Readable, not minified. No library copied without its license.
- What people type is text: use `textContent`, not `innerHTML`.
- No address, no request, no link to another page: the cage blocks them, and the check refuses them.

## What gets refused

- Asking for a password, a key or a bank card, or looking like a sign-in screen.
- Ads, trackers, hidden or unreadable code.
- Imitating a brand, or pictures and sounds you have no right to use.

AI is welcome, as long as you have read the code, used the app, and can explain both. Agents working on their own are not.

## Its look

Open-Pokko's own colours are quiet, so that apps bring theirs. Pick **one** colour and use it for what matters. Start from the template: its greys are the ones of Open-Pokko, in light and in dark. Text on your colour is always dark (`#0B0B0D`). Keep animations short, and off under `prefers-reduced-motion`.

The **icon** (`icon.svg`) belongs to the same family as the others:

- a square of 24, with its rounded background in your colour, light enough for a dark shape;
- one solid, simple shape, dark, inside the middle 16. No outline, no shadow, no gradient, no letter, no emoji;
- you still know what it is at 32 px. Look at it in small before anything else.

Only change the colour and the path of the template: the check refuses the rest.

## After you send it

The check runs on your pull request and leaves pictures of your app for whoever reviews it. Then a person reads the code and tries the app. Once it is merged, it is signed, published, and people can install it within the hour.
