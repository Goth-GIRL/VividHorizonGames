# Vivid Horizon Games website

A minimal, static website for the studio: games, news, patch notes, Terms and Conditions and Privacy Policy. Built with [Astro](https://astro.build). No database or server needed: everything is Markdown files.

## Run it locally

```bash
npm install
npm run dev       # http://localhost:4321
npm run build     # outputs the static site to dist/
npm run preview   # serves dist/ locally
```

Needs Node.js 22 or newer.

## Adding content

All content lives in `src/content/`. Add a Markdown file and the site picks it up.

### A game: `src/content/games/<game-id>.md`

The file name becomes the game's ID and URL (`/games/<game-id>/`).

```md
---
title: My New Game
tagline: One line that sells it.
status: In development        # In development | Early access | Released
genre: Roguelike
platforms: [PC, Switch]
releaseDate: 2027-05-01       # optional
accent: "#ff7a59"             # colour for the generated cover
cover: /images/my-new-game.jpg  # optional, file goes in public/images/
featured: true                # show on the home page
order: 2                      # lower comes first
links:
  - label: Wishlist on Steam
    url: https://store.steampowered.com/app/000000
---

The game's description, in Markdown.
```

### A news article: `src/content/news/<slug>.md`

```md
---
title: Big announcement
date: 2027-01-15
summary: Shown in lists and search results.
game: legend-of-krigz   # optional; leave out for studio-wide news
draft: false            # true hides it
---
```

### Patch notes: `src/content/patches/<slug>.md`

```md
---
title: Legend Of Krigz 0.2.0
version: 0.2.0
date: 2027-02-01
game: legend-of-krigz   # required, must match a game's file name
summary: Optional one-liner.
---

## New
- ...

## Fixes
- ...
```

Articles and patch notes tied to a game also appear on that game's page. The News and Patch notes pages can be filtered by game.

## Before going live

- [ ] Replace the placeholder text in `src/content/` (files marked `PLACEHOLDER`).
- [ ] Set your real contact email, legal name and country in `src/lib/site.ts`.
- [ ] Review `src/pages/terms.astro` and `src/pages/privacy.astro`. They are templates written for a UK-based studio with no tracking or sign-ups. Update them if that changes (analytics, newsletter, accounts), and get them checked by a professional.

## Deploying

`.github/workflows/deploy.yml` builds and publishes the site to GitHub Pages on every push to `main`. To turn it on: repository **Settings → Pages → Source: GitHub Actions**. The site will be at `https://goth-girl.github.io/VividHorizonGames/`.

Using a custom domain: add it under Settings → Pages, add a `public/CNAME` file containing the domain, and in the workflow set `SITE_URL` to `https://yourdomain.com` and `BASE_PATH` to `/`.

The site is plain static files in `dist/`, so it also works on Netlify, Cloudflare Pages or Vercel with build command `npm run build` and output directory `dist`.

## Project structure

```
src/
  content/          games, news and patch notes (Markdown)
  content.config.ts the fields each content type accepts
  pages/            one file per route
  components/       header, footer, cards, lists
  layouts/          page shells
  styles/global.css colours, type and spacing
  lib/site.ts       studio name, contact details, helpers
public/             static files (favicon, images)
```
