import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One Markdown file per game in src/content/games/
const games = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/games' }),
  schema: z.object({
    title: z.string(),
    tagline: z.string(),
    status: z.enum(['In development', 'Early access', 'Released']),
    platforms: z.array(z.string()).default([]),
    genre: z.string().optional(),
    releaseDate: z.coerce.date().optional(),
    // Accent colour used for the game's cover art and highlights
    accent: z.string().default('#7c5cff'),
    // Optional cover image placed in /public, e.g. "/images/krigz-cover.jpg"
    cover: z.string().optional(),
    // Optional screenshots shown on the game page, e.g. [{ src: "/images/game/shot-01.jpg", alt: "..." }]
    gallery: z.array(z.object({ src: z.string(), alt: z.string().default('') })).default([]),
    links: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
    featured: z.boolean().default(false),
    order: z.number().default(100),
  }),
});

// One Markdown file per news article in src/content/news/
const news = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/news' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    // Leave out for studio-wide news
    game: reference('games').optional(),
    draft: z.boolean().default(false),
  }),
});

// One Markdown file per patch in src/content/patches/
const patches = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/patches' }),
  schema: z.object({
    title: z.string(),
    // Optional: shown as a "v1.2.0" tag when set
    version: z.string().optional(),
    date: z.coerce.date(),
    game: reference('games'),
    summary: z.string().optional(),
    draft: z.boolean().default(false),
  }),
});

// Standalone pages (Terms, Privacy, About...) in src/content/pages/. URL is /<file-name>/.
// Text may use {{name}}, {{contactEmail}}, {{legalName}} and {{country}} from src/data/site.json.
const pages = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/pages' }),
  schema: z.object({
    title: z.string(),
    description: z.string().optional(),
    eyebrow: z.string().optional(),
    updated: z.coerce.date().optional(),
    showInHeader: z.boolean().default(false),
    showInFooter: z.boolean().default(true),
    order: z.number().default(100),
    draft: z.boolean().default(false),
  }),
});

export const collections = { games, news, patches, pages };
