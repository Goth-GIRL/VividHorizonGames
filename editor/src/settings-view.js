// Site-wide settings (src/data/*.json or src/lib/site.ts) and the colour/design editor.
import { el, clear, debounce } from './ui.js';
import { S, readTextSync, stageText, allPaths, changeKind } from './store.js';
import { humanize } from './content.js';

const LABELS = {
  name: 'Studio name',
  short: 'Short name',
  contactEmail: 'Contact email',
  legalName: 'Legal name',
  country: 'Country / jurisdiction',
  social: 'Social links',
  accent: 'Accent colour',
  accent2: 'Second accent colour',
  href: 'Links to',
  primaryButton: 'Main button',
  secondaryButton: 'Second button',
  lead: 'Intro text',
  eyebrow: 'Small label above the title',
  count: 'How many to show',
  show: 'Show this section',
  home: 'Home page',
  theme: 'Colours',
  sections: 'Home page sections',
};
const HELP = {
  'home.title': 'Press Enter for a line break.',
  'home.primaryButton.label': 'Leave empty to hide the button.',
  'home.secondaryButton.label': 'Leave empty to hide the button.',
  contactEmail: 'Shown on the site and in the Terms and Privacy pages.',
  legalName: 'The legal name of the person or company running the studio.',
};
const LONG = /^(description|lead|summary|intro|about|text|body|title)$/;

export function renderSettings(root) {
  const jsonFiles = allPaths().filter((p) => /^src\/data\/[^/]+\.json$/i.test(p));
  const tsFile = readTextSync('src/lib/site.ts') != null ? 'src/lib/site.ts' : null;
  const tabs = [...jsonFiles, ...(jsonFiles.includes('src/data/site.json') || !tsFile ? [] : [tsFile])];
  const current = new URLSearchParams(location.hash.split('?')[1] || '').get('file') || tabs[0];
  const body = el('div', {});

  clear(
    root,
    el(
      'div',
      { class: 'page narrow' },
      el('p', { class: 'eyebrow' }, 'Site'),
      el('h1', {}, 'Settings'),
      el('p', { class: 'muted' }, 'Studio details, home page text and colours. Changes save here as you type and go live when you publish.'),
      tabs.length > 1 ? el('div', { class: 'tabs', role: 'tablist' }, tabs.map((t) => el('a', { role: 'tab', class: t === current ? 'tab active' : 'tab', 'aria-selected': t === current ? 'true' : 'false', href: `#/settings?file=${encodeURIComponent(t)}` }, t.split('/').pop()))) : null,
      body,
    ),
  );

  if (!current) {
    clear(body, el('p', { class: 'note' }, 'This site has no settings file the editor recognises (src/data/*.json or src/lib/site.ts). You can still edit any file in ', el('a', { href: '#/files' }, 'All files'), '.'));
    return;
  }
  if (current.endsWith('.ts')) return renderTsSettings(body, current);

  const text = readTextSync(current);
  let obj;
  try {
    obj = JSON.parse(text);
  } catch (e) {
    clear(body, el('p', { class: 'form-error' }, `${current} isn’t valid JSON (${e.message}). `, el('a', { href: `#/files/${current}` }, 'Fix it in the file editor')));
    return;
  }
  const save = debounce(() => stageText(current, JSON.stringify(obj, null, 2) + '\n'), 300);
  clear(body, changeKind(current) ? el('p', { class: 'tag tag-changed' }, 'edited · unpublished') : null, jsonForm(obj, save, ''), el('p', { class: 'small muted' }, 'Saved in ', el('a', { href: `#/files/${current}` }, el('code', {}, current)), '.'));
}

function jsonForm(obj, save, prefix) {
  const wrap = el('div', { class: 'json-form' });
  for (const key of Object.keys(obj)) wrap.appendChild(jsonField(obj, key, save, prefix ? `${prefix}.${key}` : key));
  return wrap;
}

function jsonField(parent, key, save, path) {
  const v = parent[key];
  const label = LABELS[key] || humanize(key);
  const help = HELP[path] ? el('p', { class: 'small muted' }, HELP[path]) : null;
  const id = `j-${path.replace(/[^\w]/g, '-')}`;
  const set = (nv) => {
    parent[key] = nv;
    save();
  };

  if (typeof v === 'boolean') {
    return el('div', { class: 'field field-check' }, el('label', { class: 'check' }, el('input', { type: 'checkbox', id, checked: v, onchange: (e) => set(e.target.checked) }), ' ', label), help);
  }
  if (typeof v === 'number') {
    return el('div', { class: 'field' }, el('label', { for: id }, label), el('input', { id, type: 'number', value: v, oninput: (e) => set(e.target.value === '' ? 0 : Number(e.target.value)) }), help);
  }
  if (typeof v === 'string') {
    if (/^#[0-9a-f]{3,8}$/i.test(v)) {
      const text = el('input', { id, class: 'mono', value: v });
      const pick = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(v) ? v : '#000000', 'aria-label': `${label} picker` });
      pick.addEventListener('input', () => ((text.value = pick.value), set(pick.value)));
      text.addEventListener('input', () => (/^#[0-9a-f]{6}$/i.test(text.value) && (pick.value = text.value), set(text.value)));
      return el('div', { class: 'field' }, el('label', { for: id }, label), el('div', { class: 'color-row' }, pick, text), help);
    }
    const long = v.length > 70 || v.includes('\n') || LONG.test(key);
    const input = long ? el('textarea', { id, rows: Math.min(6, Math.max(2, Math.ceil(v.length / 70) + (v.match(/\n/g) || []).length)), value: v }) : el('input', { id, value: v, type: /email/i.test(key) ? 'email' : 'text' });
    input.addEventListener('input', () => set(input.value));
    return el('div', { class: 'field' }, el('label', { for: id }, label), input, help);
  }
  if (Array.isArray(v)) {
    const box = el('fieldset', { class: 'group' }, el('legend', {}, label));
    const draw = () => {
      clear(
        box,
        el('legend', {}, label),
        help,
        v.length ? null : el('p', { class: 'small muted' }, 'None yet.'),
        v.map((item, i) =>
          el(
            'div',
            { class: 'array-item' },
            item && typeof item === 'object' ? jsonForm(item, save, `${path}.${i}`) : jsonField(v, i, save, `${path}.${i}`),
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => (v.splice(i, 1), save(), draw()) }, 'Remove'),
          ),
        ),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-sm',
            onclick: () => {
              v.push(blankLike(v[0], key));
              save();
              draw();
            },
          },
          '+ Add',
        ),
      );
    };
    draw();
    return box;
  }
  if (v && typeof v === 'object') {
    return el('fieldset', { class: 'group' }, el('legend', {}, label), help, jsonForm(v, save, path));
  }
  // null: treat as text
  const input = el('input', { id, value: '' });
  input.addEventListener('input', () => set(input.value));
  return el('div', { class: 'field' }, el('label', { for: id }, label), input);
}

function blankLike(sample, key) {
  if (sample === undefined) return /social|links/i.test(key) ? { label: '', url: '' } : '';
  if (typeof sample === 'string') return '';
  if (typeof sample === 'number') return 0;
  if (typeof sample === 'boolean') return false;
  if (Array.isArray(sample)) return [];
  if (sample && typeof sample === 'object') return Object.fromEntries(Object.entries(sample).map(([k, x]) => [k, blankLike(x, k)]));
  return '';
}

// ---- src/lib/site.ts (older sites) -------------------------------------------

function renderTsSettings(body, path) {
  let text = readTextSync(path);
  const re = /^(\s*)(\w+):\s*'((?:[^'\\]|\\.)*)'/gm;
  const fields = [...text.matchAll(re)].map((m) => ({ key: m[2], value: m[3].replace(/\\'/g, "'") }));
  if (!fields.length) {
    clear(body, el('p', { class: 'note' }, 'No simple settings found. ', el('a', { href: `#/files/${path}` }, 'Edit the file directly'), '.'));
    return;
  }
  const values = Object.fromEntries(fields.map((f) => [f.key, f.value]));
  const save = debounce(() => {
    let out = readTextSync(path);
    for (const [k, v] of Object.entries(values)) {
      out = out.replace(new RegExp(`^(\\s*)${k}:\\s*'((?:[^'\\\\]|\\\\.)*)'`, 'm'), (m, sp) => `${sp}${k}: '${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`);
    }
    stageText(path, out);
  }, 300);
  clear(
    body,
    fields.map((f) => {
      const id = `t-${f.key}`;
      const input = el(f.value.length > 70 ? 'textarea' : 'input', { id, value: f.value, rows: 3 });
      input.addEventListener('input', () => ((values[f.key] = input.value), save()));
      return el('div', { class: 'field' }, el('label', { for: id }, LABELS[f.key] || humanize(f.key)), input, HELP[f.key] ? el('p', { class: 'small muted' }, HELP[f.key]) : null);
    }),
    el('p', { class: 'small muted' }, 'Saved in ', el('a', { href: `#/files/${path}` }, el('code', {}, path)), '. For social links and anything else, edit the file directly.'),
  );
}

// ---- Design: CSS custom properties -----------------------------------------------

export function renderTheme(root) {
  const path = 'src/styles/global.css';
  const css = readTextSync(path) || '';
  // Every ":root { … }" block, including the light-mode one inside a media query.
  const blocks = [];
  const re = /(@media[^{]*\{\s*)?:root\s*\{([^}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const media = m[1] ? m[1].replace(/\{\s*$/, '').trim() : null;
    const vars = [...m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((v) => ({ name: v[1], value: v[2].trim() }));
    blocks.push({ media, start: m.index + m[0].indexOf(m[2]), inner: m[2], vars });
  }
  const values = blocks.map((b) => Object.fromEntries(b.vars.map((v) => [v.name, v.value])));
  const site = readTextSync('src/data/site.json');
  const save = debounce(() => {
    let out = css;
    // Apply edits from the last block backwards so offsets stay valid.
    for (let i = blocks.length - 1; i >= 0; i--) {
      const b = blocks[i];
      const inner = b.inner.replace(/(--[\w-]+)(\s*:\s*)([^;]+);/g, (mm, name, sep) => `${name}${sep}${values[i][name]};`);
      out = out.slice(0, b.start) + inner + out.slice(b.start + b.inner.length);
    }
    stageText(path, out);
  }, 300);

  const NAMES = { '--bg': 'Background', '--bg-elev': 'Cards and panels', '--line': 'Borders', '--text': 'Text', '--muted': 'Secondary text', '--accent': 'Accent', '--accent-2': 'Second accent', '--radius': 'Corner roundness', '--max': 'Page width', '--font': 'Main font', '--mono': 'Code font' };
  clear(
    root,
    el(
      'div',
      { class: 'page narrow' },
      el('p', { class: 'eyebrow' }, 'Site'),
      el('h1', {}, 'Design'),
      el('p', { class: 'muted' }, 'The site’s colours, fonts and sizes.', site && /"theme"/.test(site) ? [' The accent colours are set in ', el('a', { href: '#/settings' }, 'Settings'), ' and override the ones here.'] : null),
      blocks.length ? null : el('p', { class: 'note' }, 'No design variables found in ', el('code', {}, path), '.'),
      blocks.map((b, i) =>
        el(
          'fieldset',
          { class: 'group' },
          el('legend', {}, b.media ? (/light/.test(b.media) ? 'Light mode (visitors using a light theme)' : b.media) : 'Main (dark mode)'),
          b.vars.map((v) => {
            const id = `css-${i}-${v.name}`;
            const isColor = /^#[0-9a-f]{3,8}$/i.test(v.value);
            const text = el('input', { id, class: 'mono', value: v.value });
            const row = [text];
            if (isColor) {
              const pick = el('input', { type: 'color', value: v.value.length === 7 ? v.value : '#000000', 'aria-label': `${v.name} picker` });
              pick.addEventListener('input', () => ((text.value = pick.value), (values[i][v.name] = pick.value), save()));
              row.unshift(pick);
            }
            text.addEventListener('input', () => ((values[i][v.name] = text.value), save()));
            return el('div', { class: 'field' }, el('label', { for: id }, NAMES[v.name] || v.name, el('span', { class: 'mono muted small' }, `  ${v.name}`)), el('div', { class: 'color-row' }, row));
          }),
        ),
      ),
      el('p', { class: 'small muted' }, 'For anything else, edit ', el('a', { href: `#/files/${path}` }, el('code', {}, path)), ' directly.'),
    ),
  );
}
