// The form + live preview editor for one Markdown entry (game, article, patch, page).
import { marked } from 'marked';
import { el, clear, toast, confirmBox, debounce, esc } from './ui.js';
import { S, exists, readTextSync, stageText, stageDelete, unstage, changeKind, collection, items, siteSettings } from './store.js';
import { splitFrontmatter, joinFrontmatter, cleanData, slugify, humanize, defaultValue, validate } from './content.js';
import { stageFile, assetUrl } from './assets.js';

marked.setOptions({ gfm: true, breaks: false });

export function renderItemEditor(root, col, id, { go, preset = {} }) {
  const fields = col.fields;
  const ext = '.md';
  let origPath = null;
  let data = {};
  let body = col.bodyTemplate || '';
  let original = {};

  if (id) {
    const found = items(col).find((it) => it.id === id);
    if (!found) {
      clear(root, el('div', { class: 'page' }, el('h1', {}, 'Not found'), el('p', {}, `No ${col.singular} called “${id}”. `, el('a', { href: `#/c/${col.name}` }, `Back to ${col.label}`))));
      return;
    }
    origPath = found.path;
    const raw = readTextSync(found.path);
    const parsed = splitFrontmatter(raw);
    if (parsed.error) {
      clear(root, el('div', { class: 'page' }, el('h1', {}, found.id), el('p', { class: 'form-error' }, `The settings block at the top of this file has an error, so the form can’t open it: ${parsed.error}`), el('a', { class: 'btn', href: `#/files/${found.path}` }, 'Fix it in the file editor')));
      return;
    }
    data = structuredClone(parsed.data);
    body = parsed.body;
    // Keep the version on GitHub as the reference for which keys existed.
    original = S.text.has(found.path) ? splitFrontmatter(S.text.get(found.path)).data : {};
  } else {
    for (const f of fields) {
      const d = defaultValue(f);
      if (d !== undefined) data[f.key] = d;
    }
    for (const [k, v] of Object.entries(preset)) data[k] = v;
  }

  let slug = origPath ? origPath.split('/').pop().replace(/\.mdx?$/i, '') : '';
  // Unpublished new entries keep following the title until published.
  let slugTouched = !!origPath && S.tree.has(origPath);
  let stagedPath = origPath && S.changes.has(origPath) ? origPath : null;

  const slugInput = el('input', { id: 'f-slug', class: 'mono', value: slug, placeholder: 'made-from-the-title', spellcheck: 'false' });
  const urlHint = el('p', { class: 'small muted' });
  const problemsBox = el('div', { class: 'inline-problems', 'aria-live': 'polite' });
  const savedState = el('span', { class: 'save-state' });
  const preview = el('iframe', { class: 'preview-frame', title: 'Preview', sandbox: 'allow-same-origin' });

  const autoSlug = () => {
    if (slugTouched) return;
    slug = slugify(col.slugFrom ? col.slugFrom(data) || data.title : data.title);
    slugInput.value = slug;
  };

  const pathFor = (s) => `${col.dir}/${s}${origPath ? origPath.slice(origPath.lastIndexOf('.')) : ext}`;

  const stage = () => {
    autoSlug();
    const s = slugify(slug) || '';
    if (!s) {
      savedState.textContent = 'Add a title to save';
      return;
    }
    const path = pathFor(s);
    if (path !== origPath && path !== stagedPath && exists(path)) {
      savedState.textContent = '';
      problemsBox.replaceChildren(el('p', { class: 'form-error' }, `Another ${col.singular} already uses the address “${s}”. Change the title or the address.`));
      return;
    }
    const text = joinFrontmatter(cleanData(data, fields, original), body);
    if (stagedPath && stagedPath !== path && stagedPath !== origPath) unstage(stagedPath);
    if (origPath && path !== origPath) stageDelete(origPath);
    else if (origPath && path === origPath && S.changes.get(origPath)?.action === 'delete') unstage(origPath);
    stageText(path, text);
    stagedPath = path;
    if (!origPath || path !== origPath) history.replaceState(null, '', `#/c/${col.name}/${encodeURIComponent(s)}`);
    refreshMeta();
  };
  const stageSoon = debounce(stage, 350);

  const refreshMeta = () => {
    const s = slugify(slug);
    const kind = stagedPath ? changeKind(stagedPath) : null;
    savedState.textContent = kind ? '● Saved here · not published yet' : origPath ? '✓ Published' : 'Not saved yet';
    savedState.className = `save-state ${kind ? 'pending' : 'done'}`;
    urlHint.textContent = s ? `Address on the site: ${S.siteUrl}${col.urlPrefix}${s}/` : '';
    const probs = validate(data, fields);
    problemsBox.replaceChildren(...(probs.length ? [el('ul', { class: 'problem-list' }, probs.map((p) => el('li', {}, p)))] : []));
  };

  const onEdit = () => {
    stageSoon();
    previewSoon();
  };

  // ---- Fields ----
  const form = el('div', { class: 'fields' });
  for (const f of fields) form.appendChild(fieldControl(f, data, onEdit, col));

  slugInput.addEventListener('input', () => {
    slugTouched = true;
    slug = slugInput.value;
    onEdit();
  });
  slugInput.addEventListener('blur', () => {
    slug = slugify(slugInput.value);
    slugInput.value = slug;
  });

  // ---- Body editor ----
  const bodyArea = el('textarea', { id: 'f-body', class: 'body-editor', value: body, spellcheck: 'true', 'aria-label': 'Main text' });
  bodyArea.addEventListener('input', () => {
    body = bodyArea.value;
    onEdit();
  });
  const imgInput = el('input', { type: 'file', accept: 'image/*', hidden: true });
  imgInput.addEventListener('change', async () => {
    const f = imgInput.files[0];
    if (!f) return;
    const sitePath = await uploadImage(f);
    insert(bodyArea, `![${f.name.replace(/\.[^.]+$/, '')}](${sitePath})`, '');
    imgInput.value = '';
  });
  const tb = (label, title, fn) => el('button', { type: 'button', class: 'tb', title, 'aria-label': title, onclick: () => (fn(), bodyArea.focus()) }, label);
  const toolbar = el(
    'div',
    { class: 'md-toolbar', role: 'toolbar', 'aria-label': 'Formatting' },
    tb('H2', 'Heading', () => linePrefix(bodyArea, '## ')),
    tb('H3', 'Sub-heading', () => linePrefix(bodyArea, '### ')),
    tb(el('b', {}, 'B'), 'Bold', () => insert(bodyArea, '**', '**', 'bold text')),
    tb(el('i', {}, 'I'), 'Italic', () => insert(bodyArea, '_', '_', 'italic text')),
    tb('•', 'Bullet list', () => linePrefix(bodyArea, '- ')),
    tb('1.', 'Numbered list', () => linePrefix(bodyArea, '1. ')),
    tb('❝', 'Quote', () => linePrefix(bodyArea, '> ')),
    tb('🔗', 'Link', () => {
      const url = prompt('Link address (https://…)');
      if (url) insert(bodyArea, '[', `](${url})`, 'link text');
    }),
    tb('🖼', 'Insert image', () => imgInput.click()),
    tb('▶', 'Embed a YouTube video', () => {
      const url = prompt('YouTube link');
      const vid = url && /(?:v=|youtu\.be\/|embed\/)([\w-]{6,})/.exec(url)?.[1];
      if (vid) insert(bodyArea, `\n<iframe width="560" height="315" src="https://www.youtube-nocookie.com/embed/${vid}" title="YouTube video" frameborder="0" allowfullscreen></iframe>\n`, '');
    }),
    tb('—', 'Divider', () => insert(bodyArea, '\n\n---\n\n', '')),
    imgInput,
  );

  // ---- Preview ----
  let previewReady = false;
  const renderPreview = async () => {
    const doc = preview.contentDocument;
    if (!doc || !previewReady) return;
    const target = doc.getElementById('root');
    if (!target) return;
    target.innerHTML = await previewHtml(col, data, body);
    for (const media of target.querySelectorAll('[data-repo-src]')) {
      assetUrl(media.dataset.repoSrc).then((u) => {
        if (!u) return;
        media.src = u;
        if (media.tagName === 'SOURCE') media.parentElement?.load?.();
      }).catch(() => {});
    }
    for (const a of target.querySelectorAll('a')) a.setAttribute('target', '_blank');
  };
  const previewSoon = debounce(renderPreview, 150);
  preview.addEventListener('load', () => {
    previewReady = true;
    renderPreview();
  });
  preview.srcdoc = previewShell();

  // ---- Layout ----
  const isNew = !origPath;
  const liveUrl = origPath ? `${S.siteUrl}${col.urlPrefix}${slug}/` : null;
  const del = el(
    'button',
    {
      class: 'btn btn-danger btn-sm',
      onclick: async () => {
        if (!(await confirmBox(`Delete this ${col.singular}?`, isNew ? 'It hasn’t been published, so it will just be thrown away.' : 'It will be removed from the site when you publish. You can undo this from the Publish page until then.', 'Delete', true))) return;
        if (stagedPath && stagedPath !== origPath) unstage(stagedPath);
        if (origPath) stageDelete(origPath);
        toast(isNew ? 'Thrown away.' : `Deleted. Publish to remove it from the site.`, 'ok');
        go(`#/c/${col.name}`);
      },
    },
    'Delete',
  );
  const revert =
    origPath && S.changes.has(origPath)
      ? el('button', { class: 'btn btn-sm', onclick: async () => (await confirmBox('Undo your changes?', `Go back to the published version of this ${col.singular}.`, 'Undo changes', true)) && (unstage(origPath), go(location.hash)) }, 'Undo changes')
      : null;

  const extras = [];
  if (col.name === 'games' && origPath) {
    extras.push(
      el('div', { class: 'related' }, el('a', { class: 'btn btn-sm', href: `#/c/news/new?game=${encodeURIComponent(slug)}` }, '+ News for this game'), el('a', { class: 'btn btn-sm', href: `#/c/patches/new?game=${encodeURIComponent(slug)}` }, '+ Patch notes for this game')),
    );
  }

  clear(
    root,
    el(
      'div',
      { class: 'editor' },
      el(
        'div',
        { class: 'editor-head' },
        el('a', { href: `#/c/${col.name}`, class: 'muted small' }, `← ${col.label}`),
        el('h1', {}, isNew ? `New ${col.singular}` : data.title || slug),
        el('div', { class: 'editor-actions' }, savedState, liveUrl ? el('a', { class: 'btn btn-sm btn-ghost', href: liveUrl, target: '_blank', rel: 'noopener' }, 'View live ↗') : null, revert, del, el('a', { class: 'btn btn-sm btn-primary', href: '#/changes' }, 'Publish…')),
      ),
      el(
        'div',
        { class: 'editor-grid' },
        el(
          'section',
          { class: 'editor-form', 'aria-label': 'Edit' },
          col.note ? el('p', { class: 'note' }, col.note) : null,
          extras,
          form,
          el('div', { class: 'field' }, el('label', { for: 'f-slug' }, 'Web address'), slugInput, urlHint),
          el('div', { class: 'field' }, el('label', { for: 'f-body' }, 'Main text'), toolbar, bodyArea, el('p', { class: 'small muted' }, 'Markdown: ## heading, **bold**, - list item. Use the buttons if you prefer.')),
          problemsBox,
        ),
        el('section', { class: 'editor-preview', 'aria-label': 'Preview' }, el('div', { class: 'preview-bar' }, el('span', { class: 'dots', 'aria-hidden': 'true' }, '● ● ●'), el('span', { class: 'small muted' }, 'Preview (close to the real page)')), preview),
      ),
    ),
  );
  refreshMeta();
  if (isNew && Object.keys(preset).length) stageSoon();
  root.querySelector('.fields input, .fields select')?.focus();
  return () => {};
}

// ---- Field controls ---------------------------------------------------------

function fieldControl(f, data, onEdit, col) {
  const id = `f-${f.key}`;
  const label = el('label', { for: id }, f.label || humanize(f.key), f.required ? el('span', { class: 'req', title: 'Required' }, ' *') : null);
  const help = f.help ? el('p', { class: 'small muted' }, f.help) : null;
  const set = (v) => {
    data[f.key] = v;
    onEdit();
  };
  const v = data[f.key];
  let control;

  switch (f.type) {
    case 'textarea':
      control = el('textarea', { id, rows: 3, value: v ?? '', oninput: (e) => set(e.target.value) });
      break;
    case 'select':
      control = el('select', { id, onchange: (e) => set(e.target.value) }, (f.options.includes(v) || !v ? f.options : [v, ...f.options]).map((o) => el('option', { value: o, selected: o === v }, o)));
      break;
    case 'date':
      control = el('input', { id, type: 'date', value: v ? String(v).slice(0, 10) : '', oninput: (e) => set(e.target.value || undefined) });
      break;
    case 'number':
      control = el('input', { id, type: 'number', value: v ?? '', oninput: (e) => set(e.target.value === '' ? undefined : Number(e.target.value)) });
      break;
    case 'bool':
      return el('div', { class: 'field field-check' }, el('label', { class: 'check' }, el('input', { id, type: 'checkbox', checked: !!(v ?? f.default), onchange: (e) => set(e.target.checked) }), ' ', f.label || humanize(f.key)), help);
    case 'color': {
      const text = el('input', { id, class: 'mono', value: v ?? '', placeholder: '#7c5cff' });
      const pick = el('input', { type: 'color', value: /^#[0-9a-f]{6}$/i.test(v) ? v : '#7c5cff', 'aria-label': `${humanize(f.key)} colour picker` });
      pick.addEventListener('input', () => ((text.value = pick.value), set(pick.value)));
      text.addEventListener('input', () => {
        if (/^#[0-9a-f]{6}$/i.test(text.value)) pick.value = text.value;
        set(text.value);
      });
      control = el('div', { class: 'color-row' }, pick, text);
      break;
    }
    case 'list':
      control = chipList(id, Array.isArray(v) ? v : v ? [v] : [], set, f.placeholder);
      break;
    case 'links':
      control = linksEditor(Array.isArray(v) ? v : [], set);
      break;
    case 'gallery':
      control = galleryEditor(Array.isArray(v) ? v : [], set, () => slugify(data.title) || 'gallery');
      break;
    case 'ref': {
      const target = collection(f.ref);
      const opts = target ? items(target) : [];
      control = el(
        'select',
        { id, onchange: (e) => set(e.target.value || undefined) },
        f.required ? null : el('option', { value: '' }, '— None —'),
        f.required && !v ? el('option', { value: '', selected: true, disabled: true }, `Choose a ${target?.singular || 'item'}…`) : null,
        opts.map((o) => el('option', { value: o.id, selected: o.id === v }, o.data.title || o.id)),
        v && !opts.some((o) => o.id === v) ? el('option', { value: v, selected: true }, `${v} (missing!)`) : null,
      );
      break;
    }
    case 'image': {
      const text = el('input', { id, class: 'mono', value: v ?? '', placeholder: '/images/cover.jpg', oninput: (e) => (set(e.target.value || undefined), showThumb()) });
      const thumb = el('img', { class: 'thumb', alt: '' });
      const showThumb = async () => {
        const p = text.value;
        thumb.hidden = !p;
        if (!p) return;
        thumb.src = /^https?:/.test(p) ? p : (await assetUrl(`public${p.startsWith('/') ? '' : '/'}${p}`).catch(() => '')) || '';
      };
      const file = el('input', { type: 'file', accept: 'image/*', hidden: true });
      file.addEventListener('change', async () => {
        if (!file.files[0]) return;
        const p = await uploadImage(file.files[0], data.title ? slugify(data.title) + '-' + f.key : null);
        text.value = p;
        set(p);
        showThumb();
      });
      control = el('div', {}, el('div', { class: 'image-row' }, text, el('button', { type: 'button', class: 'btn btn-sm', onclick: () => file.click() }, 'Upload…'), v ? el('button', { type: 'button', class: 'btn btn-sm btn-ghost', onclick: () => ((text.value = ''), set(undefined), showThumb()) }, 'Remove') : null, file), thumb);
      showThumb();
      break;
    }
    case 'yaml':
      control = el('textarea', { id, class: 'mono', rows: 4, value: JSON.stringify(v ?? null, null, 2), oninput: (e) => { try { set(JSON.parse(e.target.value)); e.target.classList.remove('invalid'); } catch { e.target.classList.add('invalid'); } } });
      break;
    default:
      control = el('input', { id, value: v ?? '', placeholder: f.placeholder || '', oninput: (e) => set(e.target.value) });
  }
  return el('div', { class: 'field' }, label, control, help);
}

function chipList(id, values, set, placeholder = '') {
  const list = [...values];
  const wrap = el('div', { class: 'chips' });
  const input = el('input', { id, placeholder: list.length ? 'Add…' : placeholder || 'Type and press Enter', class: 'chip-input' });
  const draw = () => {
    clear(wrap, list.map((v, i) => el('span', { class: 'chip' }, v, el('button', { type: 'button', 'aria-label': `Remove ${v}`, onclick: () => (list.splice(i, 1), set([...list]), draw()) }, '×'))), input);
  };
  const add = () => {
    const v = input.value.trim().replace(/,$/, '');
    if (v && !list.includes(v)) {
      list.push(v);
      set([...list]);
    }
    input.value = '';
    draw();
    input.focus();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add();
    } else if (e.key === 'Backspace' && !input.value && list.length) {
      list.pop();
      set([...list]);
      draw();
      input.focus();
    }
  });
  input.addEventListener('blur', () => input.value.trim() && add());
  draw();
  return wrap;
}

function linksEditor(values, set) {
  const list = values.map((l) => ({ ...l }));
  const wrap = el('div', { class: 'links' });
  const draw = () => {
    clear(
      wrap,
      list.map((l, i) =>
        el(
          'div',
          { class: 'link-row' },
          el('input', { placeholder: 'Label, e.g. Wishlist on Steam', value: l.label || '', 'aria-label': `Link ${i + 1} label`, oninput: (e) => ((l.label = e.target.value), set(list.map((x) => ({ ...x })))) }),
          el('input', { placeholder: 'https://…', class: 'mono', value: l.url || '', 'aria-label': `Link ${i + 1} address`, oninput: (e) => ((l.url = e.target.value), set(list.map((x) => ({ ...x })))) }),
          el('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': `Remove link ${i + 1}`, onclick: () => (list.splice(i, 1), set(list.map((x) => ({ ...x }))), draw()) }, '×'),
        ),
      ),
      el('button', { type: 'button', class: 'btn btn-sm', onclick: () => (list.push({ label: '', url: '' }), draw(), wrap.querySelector('.link-row:last-of-type input')?.focus()) }, '+ Add link'),
    );
  };
  draw();
  return wrap;
}

function galleryEditor(values, set, folder) {
  const list = values.map((g) => ({ ...g }));
  const wrap = el('div', { class: 'gallery' });
  const emit = () => set(list.map((g) => ({ src: g.src || '', alt: g.alt || '' })));
  const files = el('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  files.addEventListener('change', async () => {
    for (const f of files.files) {
      const src = await uploadImage(f, null, `public/images/${folder()}`);
      list.push({ src, alt: '' });
    }
    files.value = '';
    emit();
    draw();
  });
  const thumbFor = (img, src) => {
    img.removeAttribute('src');
    if (!src) return;
    if (/^https?:/.test(src)) img.src = src;
    else assetUrl(`public${src.startsWith('/') ? '' : '/'}${src}`).then((u) => u && (img.src = u)).catch(() => {});
  };
  const draw = () => {
    clear(
      wrap,
      list.map((g, i) => {
        const img = el('img', { class: 'gallery-thumb', alt: '' });
        thumbFor(img, g.src);
        const move = (d) => {
          const j = i + d;
          if (j < 0 || j >= list.length) return;
          [list[i], list[j]] = [list[j], list[i]];
          emit();
          draw();
        };
        return el(
          'div',
          { class: 'gallery-row' },
          img,
          el(
            'div',
            { class: 'gallery-fields' },
            el('input', { class: 'mono', value: g.src || '', placeholder: '/images/shot.jpg', 'aria-label': `Screenshot ${i + 1} image`, oninput: (e) => ((g.src = e.target.value), emit(), thumbFor(img, g.src)) }),
            el('input', { value: g.alt || '', placeholder: 'Describe the image', 'aria-label': `Screenshot ${i + 1} description`, oninput: (e) => ((g.alt = e.target.value), emit()) }),
          ),
          el(
            'div',
            { class: 'gallery-actions' },
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': `Move screenshot ${i + 1} up`, disabled: i === 0, onclick: () => move(-1) }, '↑'),
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': `Move screenshot ${i + 1} down`, disabled: i === list.length - 1, onclick: () => move(1) }, '↓'),
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': `Remove screenshot ${i + 1}`, onclick: () => (list.splice(i, 1), emit(), draw()) }, '×'),
          ),
        );
      }),
      el('button', { type: 'button', class: 'btn btn-sm', onclick: () => files.click() }, '+ Add screenshots…'),
      files,
    );
  };
  draw();
  return wrap;
}

// ---- Text helpers -----------------------------------------------------------

function insert(area, before, after, placeholder = '') {
  const { selectionStart: s, selectionEnd: e, value } = area;
  const sel = value.slice(s, e) || placeholder;
  area.setRangeText(before + sel + after, s, e, 'end');
  if (!value.slice(s, e) && placeholder) area.setSelectionRange(s + before.length, s + before.length + sel.length);
  area.dispatchEvent(new Event('input'));
}

function linePrefix(area, prefix) {
  const { selectionStart: s, selectionEnd: e, value } = area;
  const lineStart = value.lastIndexOf('\n', s - 1) + 1;
  const block = value.slice(lineStart, e);
  const out = block
    .split('\n')
    .map((l) => (l.startsWith(prefix) ? l.slice(prefix.length) : prefix + l.replace(/^(#+ |- |> |\d+\. )/, '')))
    .join('\n');
  area.setRangeText(out, lineStart, e, 'end');
  area.dispatchEvent(new Event('input'));
}

async function uploadImage(file, baseName, dir = 'public/images') {
  const ext = (/\.([a-z0-9]+)$/i.exec(file.name)?.[1] || 'png').toLowerCase();
  let name = slugify(baseName || file.name.replace(/\.[^.]+$/, '')) || 'image';
  let path = `${dir}/${name}.${ext}`;
  for (let i = 2; exists(path); i++) path = `${dir}/${name}-${i}.${ext}`;
  await stageFile(path, file);
  toast(`Image added (${Math.round(file.size / 1024)} KB). It uploads when you publish.`, 'ok');
  return path.replace(/^public/, '');
}

// ---- Preview ----------------------------------------------------------------

function previewShell() {
  const css = readTextSync('src/styles/global.css') || '';
  const s = siteSettings();
  const theme = s.theme ? `:root{${s.theme.accent ? `--accent:${s.theme.accent};` : ''}${s.theme.accent2 ? `--accent-2:${s.theme.accent2};` : ''}}` : '';
  return `<!doctype html><html><head><meta charset="utf-8"><style>${css}${theme}
  body{min-height:auto}
  .pv{padding:2.5rem 0 4rem}
  .pv-cover{aspect-ratio:16/7;border-radius:var(--radius,14px);margin-bottom:2rem;overflow:hidden;display:grid;place-items:center;font-weight:700;font-size:2rem;color:#fff;letter-spacing:-.02em}
  .pv-cover img{width:100%;height:100%;object-fit:cover}
  .pv-meta{display:flex;flex-wrap:wrap;gap:.5rem;margin:1rem 0 1.5rem}
  .pv-chip{font-size:.8rem;border:1px solid var(--line,#333);border-radius:999px;padding:.15rem .7rem;color:var(--muted,#999)}
  .pv-links{display:flex;gap:.6rem;flex-wrap:wrap;margin-bottom:2rem}
  .pv-btn{display:inline-block;padding:.55rem 1rem;border-radius:10px;background:var(--accent,#8b6cff);color:#fff;text-decoration:none;font-weight:600;font-size:.95rem}
  .pv-body{max-width:70ch}
  .pv-body img{border-radius:10px;margin:1rem 0}
  .pv-body iframe{max-width:100%}
  .pv-body ul{padding-left:1.2rem}
  .pv-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:.8rem}
  .pv-gallery img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:10px;background:var(--bg-elev,#222)}
  .pv-body table{border-collapse:collapse;width:100%;margin:1rem 0}.pv-body th,.pv-body td{border:1px solid var(--line,#333);padding:.4rem .6rem;text-align:left}
  .pv-body video{max-width:100%;border-radius:10px}
  .pv-body .img-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:.8rem}.pv-body .img-grid img{margin:0}
  .pv-draft{display:inline-block;background:#ffb02033;color:#ffb020;border-radius:6px;padding:.1rem .5rem;font-size:.8rem;margin-bottom:1rem}
  </style></head><body><main><div class="container pv" id="root"></div></main></body></html>`;
}

async function previewHtml(col, d, body) {
  const s = siteSettings();
  let md = body || '';
  if (col.name === 'pages') {
    md = md.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (s[k] != null ? String(s[k]) : m));
  }
  let html = marked.parse(md);
  // Site-absolute (/images/x) and page-relative (../../images/x) media both live in public/.
  html = html.replace(/<(img|video|source)([^>]*?)\ssrc=(["'])((?:\.\.\/)+|\/)([^"']+)\3/g, (m, tag, pre, q, lead, rest) => `<${tag}${pre} data-repo-src="public/${rest}" src=""`);
  const gameTitle = (id) => {
    const g = collection('games');
    return (g && items(g).find((x) => x.id === id)?.data.title) || id;
  };
  const date = d.date ? new Date(String(d.date)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '';
  const draft = d.draft ? '<span class="pv-draft">Draft: hidden on the site</span>' : '';
  if (col.name === 'games') {
    const accent = /^#[0-9a-f]{3,8}$/i.test(d.accent || '') ? d.accent : '#7c5cff';
    const cover = d.cover ? `<img data-repo-src="${esc(/^https?:/.test(d.cover) ? '' : 'public' + (d.cover.startsWith('/') ? '' : '/') + d.cover)}" src="${esc(/^https?:/.test(d.cover) ? d.cover : '')}" alt="">` : esc(d.title || '');
    const meta = [d.status, d.genre, ...(d.platforms || []), d.releaseDate ? `Release ${d.releaseDate}` : ''].filter(Boolean);
    const shots = (Array.isArray(d.gallery) ? d.gallery : []).filter((g) => g && g.src);
    const gallery = shots.length
      ? `<h2 style="margin-top:2.5rem">Screenshots</h2><div class="pv-gallery">${shots.map((g) => `<img ${/^https?:/.test(g.src) ? `src="${esc(g.src)}"` : `data-repo-src="${esc('public' + (g.src.startsWith('/') ? '' : '/') + g.src)}" src=""`} alt="${esc(g.alt || '')}">`).join('')}</div>`
      : '';
    const links = (d.links || []).filter((l) => l.label).map((l) => `<a class="pv-btn" href="${esc(l.url)}">${esc(l.label)}</a>`).join('');
    return `<div class="pv-cover" style="background:linear-gradient(135deg, ${esc(accent)}, color-mix(in srgb, ${esc(accent)} 35%, #000))">${cover}</div>
      <p class="eyebrow">${esc(d.status || 'Game')}</p><h1>${esc(d.title || 'Untitled game')}</h1><p class="lead">${esc(d.tagline || '')}</p>
      <div class="pv-meta">${meta.map((m) => `<span class="pv-chip">${esc(m)}</span>`).join('')}</div><div class="pv-links">${links}</div><div class="pv-body">${html}</div>${gallery}`;
  }
  if (col.name === 'news' || col.name === 'patches') {
    const eyebrow = [date, d.game ? gameTitle(d.game) : col.name === 'news' ? 'Studio news' : '', d.version ? `v${d.version}` : ''].filter(Boolean).map(esc).join(' · ');
    return `${draft}<p class="eyebrow">${eyebrow}</p><h1>${esc(d.title || 'Untitled')}</h1>${d.summary ? `<p class="lead">${esc(d.summary)}</p>` : ''}<hr style="border:0;border-top:1px solid var(--line);margin:2rem 0"><div class="pv-body">${html}</div>`;
  }
  if (col.name === 'pages') {
    return `${draft}${d.eyebrow ? `<p class="eyebrow">${esc(d.eyebrow)}</p>` : ''}<h1>${esc(d.title || 'Untitled page')}</h1>${d.description ? `<p class="lead">${esc(d.description)}</p>` : ''}${d.updated ? `<p class="muted">Last updated ${esc(d.updated)}</p>` : ''}<div class="pv-body">${html}</div>`;
  }
  return `<h1>${esc(d.title || 'Untitled')}</h1><div class="pv-body">${html}</div>`;
}
