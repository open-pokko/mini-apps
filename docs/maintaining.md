# For maintainers

## Reviewing an app

The check looks for the classic traps. You look for the rest.

1. In **Files changed**, only `apps/<id>/` should move. If a pull request touches `.github/`, `scripts/` or `shared/`, its green tick proves nothing: it could have written it itself. Read that code first, as you would read a stranger's script.
2. Read `app.html` in full. Look for anything you don't understand, and ask about it.
3. Look at the pictures in the **Check** run, then try the app: `gh pr checkout <n>`, `npm run try <id>`. Never run `npm ci` or a script from a pull request that changes them.
4. Merge, then mark the code as read: `npm run review <id>`, in a pull request of your own. The badge is tied to this exact code.

## Taking an app back

An app turns out to be dangerous? Add it to `withdrawn.json`, with the last bad version, in a sentence people will understand:

```json
[{ "id": "my-app", "release": 3, "fr": "Elle affiche de fausses alertes.", "en": "It shows fake warnings." }]
```

It leaves the catalogue, and whoever installed it is warned before opening it. Nothing is deleted from their Pokko. A fixed version, with a higher number, comes back as a normal update.

## The key

The catalogue is signed with a key that only GitHub holds. To make one, on your own computer:

```sh
npm run keygen
```

It writes the secret in a file only you can read, `~/open-pokko-apps.secret`, and shows the public key.

1. Put the secret in the `signing` environment, without it ever being displayed:
   ```sh
   gh secret set CATALOG_SIGNING_KEY --env signing --repo open-pokko/mini-apps < ~/open-pokko-apps.secret
   ```
2. Add the public key to `keys.json` here, and to `web/lib/server/catalog-keys.json` in Open-Pokko.
3. Put the file away somewhere safe and offline, a password manager for example, then delete it from the computer.

### Changing the key

1. `npm run keygen next.secret`, outside of the repository. Add its public key **next to** the old one, in both files, and release Open-Pokko.
2. Store the secret as `CATALOG_SIGNING_KEY_NEXT`. The catalogue now carries both signatures: every Open-Pokko, old or new, accepts it.
3. Once people have had time to update: store the new secret as `CATALOG_SIGNING_KEY`, delete `CATALOG_SIGNING_KEY_NEXT`, and take the old public key out of both files.

### The key leaked

Do not wait: make a new one, replace the old one in the secret and in both files, and release Open-Pokko right away. An Open-Pokko that only knows the old key refuses the new catalogue until it is updated. The apps already installed keep working.

## Publishing

Every change on `main` is checked, built twice, signed, published, then downloaded again and compared. The same happens every Monday, because a signature is only trusted for 90 days. GitHub stops scheduled workflows after 60 days without activity in a repository, and tells you by email: run **Publish** by hand to start again.

## The shared files

`shared/` holds the very files Open-Pokko uses. Change them there first, then run `npm run shared ../open-pokko` to copy them here. Without a folder, the command compares them with Open-Pokko's `main`.
