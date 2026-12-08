# Site Editor

A browser app for editing the Vivid Horizon Games website (or any similar static site on GitHub) without touching code. Paste the repository link, and it becomes a hub for game pages, news, patch notes, legal pages, site settings and colours. Pressing **Publish** saves everything to GitHub as one commit, and the site's deploy workflow puts it live.

It is separate from the website: nothing here is part of the site's build, and it runs entirely in your browser. Your GitHub token only ever goes to `api.github.com`.

## Use it

1. Open it at `https://goth-girl.github.io/VividHorizonGames/editor/` (the site's deploy workflow builds and publishes it there), or open the built `dist/index.html` straight from disk.
2. Paste the repository link, e.g. `https://github.com/Goth-GIRL/VividHorizonGames`.
3. Paste a GitHub **fine-grained token** (the app explains how to make one): repository access to that repo only, **Contents: Read and write**. Optional: Pull requests (read/write) for “Send for review”, Actions and Pages (read) to show deploy status.

You can also open it with `?repo=<link>` in the address to prefill the repository.

## What it does

- **Hub**: live site link, deploy status, unpublished changes, quick “New game / article / patch / page”.
- **Games, News, Patch notes, Pages**: forms for every field in `src/content.config.ts` (status, platforms, colours, cover upload, store links, which game a post belongs to, drafts), a Markdown editor with a formatting toolbar and image upload, and a live preview styled with the site's own CSS.
- **Settings**: a form for `src/data/site.json` (studio details, home page text, sections, colours). Falls back to `src/lib/site.ts` on older versions of the site.
- **Design**: the colour and size variables in `src/styles/global.css`.
- **All files**: browse, edit, upload or delete any file in the repository.
- **Publish**: review and discard changes, then publish straight to the branch or send them as a pull request. It blocks publishing anything that would break the site build (missing required fields, posts pointing at a game that doesn't exist) and warns if someone else changed the same files on GitHub in the meantime.

Edits are kept in your browser until you publish, so closing the tab doesn't lose them.

Other folders of Markdown files under `src/content/` or `content/` show up automatically, with a form guessed from their existing files.

## Develop

```bash
cd editor
npm install
npm run dev      # http://localhost:5173
npm run build    # one self-contained file: dist/index.html
npm test         # end-to-end test against a fake GitHub API (needs Playwright + Chromium)
```

Source: `src/main.js` (app shell, hub, lists, files, publishing), `src/editor-view.js` (entry editor and preview), `src/settings-view.js` (settings and design), `src/content.js` (field definitions), `src/store.js` (loaded repo and pending changes), `src/github.js` (GitHub API).
