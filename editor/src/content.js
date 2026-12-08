// Content model: how Markdown files with YAML frontmatter map to editor forms.
import * as yaml from 'js-yaml';

export const CONTENT_DIR = 'src/content';

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Field types: text, textarea, select, date, color, bool, number, list, links, ref, image.
 * Known collections for the Vivid Horizon site. Any other folder in src/content
 * gets a form inferred from its existing files.
 */
export const KNOWN = {
  games: {
    label: 'Games',
    singular: 'game',
    icon: '🎮',
    urlPrefix: 'games/',
    fields: [
      { key: 'title', type: 'text', required: true },
      { key: 'tagline', type: 'text', required: true, help: 'One line that sells it.' },
      { key: 'status', type: 'select', required: true, options: ['In development', 'Early access', 'Released'], default: 'In development' },
      { key: 'genre', type: 'text' },
      { key: 'platforms', type: 'list', help: 'Press Enter after each platform.', placeholder: 'PC' },
      { key: 'releaseDate', type: 'date', label: 'Release date' },
      { key: 'accent', type: 'color', default: '#7c5cff', help: 'Colour for the generated cover and highlights.' },
      { key: 'cover', type: 'image', help: 'Optional cover image. Uploads go to public/images/.' },
      { key: 'featured', type: 'bool', help: 'Show on the home page.' },
      { key: 'order', type: 'number', default: 100, help: 'Lower numbers come first.' },
      { key: 'links', type: 'links', help: 'Store pages, Discord, trailer…' },
      { key: 'gallery', type: 'gallery', label: 'Screenshots', help: 'Shown as a grid on the game page. Alt text describes each image for people using screen readers.' },
    ],
    bodyTemplate: 'Describe the game here: the world, what players do, what makes it different.\n\n## Features\n\n- \n',
  },
  news: {
    label: 'News',
    singular: 'article',
    icon: '📰',
    urlPrefix: 'news/',
    sortBy: 'date',
    fields: [
      { key: 'title', type: 'text', required: true },
      { key: 'date', type: 'date', required: true, default: today },
      { key: 'summary', type: 'textarea', required: true, help: 'Shown in lists and search results.' },
      { key: 'game', type: 'ref', ref: 'games', help: 'Leave empty for studio-wide news.' },
      { key: 'draft', type: 'bool', help: 'Drafts are hidden on the site.' },
    ],
    bodyTemplate: '',
  },
  patches: {
    label: 'Patch notes',
    singular: 'patch',
    icon: '🛠️',
    urlPrefix: 'patch-notes/',
    sortBy: 'date',
    slugFrom: (d) => (d.version ? [d.game, d.version] : [d.game, d.title]).filter(Boolean).join('-'),
    fields: [
      { key: 'game', type: 'ref', ref: 'games', required: true },
      { key: 'version', type: 'text', placeholder: '0.2.0', help: 'Optional.' },
      { key: 'title', type: 'text', required: true, help: 'Usually the game name and version.' },
      { key: 'date', type: 'date', required: true, default: today },
      { key: 'summary', type: 'textarea' },
      { key: 'draft', type: 'bool', help: 'Drafts are hidden on the site.' },
    ],
    bodyTemplate: '## New\n\n- \n\n## Changes\n\n- \n\n## Fixes\n\n- \n',
  },
  pages: {
    label: 'Pages',
    singular: 'page',
    icon: '📄',
    urlPrefix: '',
    fields: [
      { key: 'title', type: 'text', required: true },
      { key: 'description', type: 'textarea' },
      { key: 'eyebrow', type: 'text', help: 'Small label above the title.' },
      { key: 'updated', type: 'date', label: 'Last updated' },
      { key: 'showInHeader', type: 'bool', label: 'Show in header menu' },
      { key: 'showInFooter', type: 'bool', label: 'Show in footer', default: true },
      { key: 'order', type: 'number', default: 100 },
      { key: 'draft', type: 'bool' },
    ],
    bodyTemplate: '',
    note: 'You can write {{name}}, {{legalName}}, {{contactEmail}} and {{country}} and they are filled in from the site settings.',
  },
};

export function splitFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) return { data: {}, body: text, error: null };
  try {
    const data = yaml.load(m[1], { schema: yaml.CORE_SCHEMA }) || {};
    return { data, body: m[2].replace(/^\r?\n/, ''), error: null };
  } catch (e) {
    return { data: {}, body: m[2], error: e.message };
  }
}

export function joinFrontmatter(data, body) {
  const fm = yaml.dump(data, { schema: yaml.CORE_SCHEMA, lineWidth: -1, noRefs: true }).trimEnd();
  return `---\n${fm}\n---\n\n${(body || '').replace(/^\n+/, '')}`.replace(/\n*$/, '\n');
}

/** Removes empty values so files stay tidy; keeps keys the file already had. */
export function cleanData(data, fields, original = {}) {
  const out = {};
  const order = [...fields.map((f) => f.key), ...Object.keys(data)];
  for (const key of order) {
    if (key in out || !(key in data)) continue;
    const v = data[key];
    const field = fields.find((f) => f.key === key);
    const had = key in original;
    if (v === undefined || v === null || v === '') continue;
    if (Array.isArray(v) && v.length === 0 && !had) continue;
    if (field?.type === 'bool' && v === false && !had && field.default !== true) continue;
    out[key] = v;
  }
  return out;
}

export function slugify(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Guesses a form for collections the editor does not know about. */
export function inferFields(items) {
  const seen = new Map();
  for (const it of items) {
    for (const [k, v] of Object.entries(it.data || {})) {
      if (seen.has(k)) continue;
      let type = 'text';
      if (typeof v === 'boolean') type = 'bool';
      else if (typeof v === 'number') type = 'number';
      else if (Array.isArray(v)) type = v.every((x) => typeof x !== 'object') ? 'list' : 'yaml';
      else if (v && typeof v === 'object') type = 'yaml';
      else if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) type = 'date';
      else if (/^#[0-9a-f]{3,8}$/i.test(String(v))) type = 'color';
      else if (String(v).length > 90) type = 'textarea';
      seen.set(k, { key: k, type });
    }
  }
  if (!seen.has('title')) seen.set('title', { key: 'title', type: 'text' });
  return [...seen.values()];
}

export function humanize(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
}

export function defaultValue(field) {
  return typeof field.default === 'function' ? field.default() : field.default;
}

export function validate(data, fields) {
  const problems = [];
  for (const f of fields) {
    const v = data[f.key];
    if (f.required && (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length))) {
      problems.push(`${f.label || humanize(f.key)} is required.`);
    }
    if (f.type === 'links' && Array.isArray(v)) {
      v.forEach((l, i) => {
        if (!l.label || !/^https?:\/\/\S+$/.test(l.url || '')) problems.push(`Link ${i + 1} needs a label and a full URL starting with https://.`);
      });
    }
    if (f.type === 'gallery' && Array.isArray(v)) {
      v.forEach((g, i) => {
        if (!g.src) problems.push(`Screenshot ${i + 1} needs an image.`);
      });
    }
    if (f.type === 'date' && v && !/^\d{4}-\d{2}-\d{2}/.test(String(v))) problems.push(`${humanize(f.key)} must be a date.`);
  }
  return problems;
}
