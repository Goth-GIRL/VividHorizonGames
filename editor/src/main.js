import './styles.css';
import { parseRepoUrl } from './github.js';
import { stageFile, assetUrl } from './assets.js';
import { el, clear, toast, confirmBox, modal, debounce, timeAgo } from './ui.js';
import { S, connect, reload, onChange, allPaths, exists, readText, readTextSync, stageText, stageDelete, unstage, unstageAll, changeKind, collections, collection, items, isImage, isText, siteSettings } from './store.js';
import { renderItemEditor } from './editor-view.js';
import { renderSettings, renderTheme } from './settings-view.js';
import { validateAll } from './validate.js';

const app = document.getElementById('app');
const CONN_KEY = 'vhe:conn';
const RECENT_KEY = 'vhe:recent';

// ---- Connection -----------------------------------------------------------

function savedConn() {
  try {
    return JSON.parse(localStorage.getItem(CONN_KEY) || sessionStorage.getItem(CONN_KEY) || 'null');
  } catch {
    return null;
  }
}

function recentRepos() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
  } catch {
    return [];
  }
}

function renderConnect(prefill = {}, error = '') {
  const recent = recentRepos();
  const repoInput = el('input', { id: 'repo', name: 'repo', required: true, placeholder: 'https://github.com/owner/repository', value: prefill.repoUrl || '', autocomplete: 'off', spellcheck: 'false' });
  const tokenInput = el('input', { id: 'token', name: 'token', type: 'password', required: true, placeholder: 'github_pat_…', value: prefill.token || '', autocomplete: 'off', spellcheck: 'false' });
  const branchInput = el('input', { id: 'branch', name: 'branch', placeholder: 'Default branch', value: prefill.branch || '' });
  const remember = el('input', { type: 'checkbox', id: 'remember', checked: prefill.remember ?? true });
  const status = el('p', { class: error ? 'form-error' : 'muted small', role: 'alert' }, error);
  const submit = el('button', { class: 'btn btn-primary btn-lg', type: 'submit' }, 'Connect');

  const form = el(
    'form',
    {
      class: 'connect-card',
      onsubmit: async (e) => {
        e.preventDefault();
        const parsed = parseRepoUrl(repoInput.value);
        if (!parsed) {
          status.className = 'form-error';
          status.textContent = 'That doesn’t look like a GitHub repository link. Paste something like https://github.com/owner/repository.';
          return;
        }
        const conn = { repoUrl: repoInput.value.trim(), token: tokenInput.value.trim(), branch: branchInput.value.trim() || parsed.branch || '', remember: remember.checked };
        submit.disabled = true;
        status.className = 'muted small';
        status.textContent = 'Connecting…';
        await start(conn, (msg) => (status.textContent = msg)).catch((err) => {
          status.className = 'form-error';
          status.textContent = err.message;
        });
        submit.disabled = false;
      },
    },
    el('div', { class: 'brand-mark big' }, '◭'),
    el('h1', {}, 'Site Editor'),
    el('p', { class: 'muted' }, 'Paste your website’s GitHub link to edit pages, post news and publish patch notes. Changes are saved straight back to GitHub.'),
    el('label', { for: 'repo' }, 'GitHub repository link'),
    repoInput,
    el('label', { for: 'token' }, 'GitHub access token'),
    tokenInput,
    el(
      'details',
      { class: 'help' },
      el('summary', {}, 'How do I get a token?'),
      el(
        'ol',
        {},
        el('li', {}, 'Open ', el('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'GitHub → New fine-grained token'), '.'),
        el('li', {}, 'Give it a name like “Site editor” and an expiry date.'),
        el('li', {}, 'Under ', el('b', {}, 'Repository access'), ', choose ', el('b', {}, 'Only select repositories'), ' and pick your website’s repository.'),
        el('li', {}, 'Under ', el('b', {}, 'Permissions'), ', set ', el('b', {}, 'Contents: Read and write'), '. Optional: ', el('b', {}, 'Pull requests: Read and write'), ' (for drafts), ', el('b', {}, 'Actions: Read-only'), ' and ', el('b', {}, 'Pages: Read-only'), ' (to show the live site and deploy status).'),
        el('li', {}, 'Create it, copy it, and paste it above.'),
      ),
      el('p', { class: 'small muted' }, 'The token only ever goes to api.github.com. It is stored in this browser only if you tick “Remember”.'),
    ),
    el('details', { class: 'help' }, el('summary', {}, 'Advanced'), el('label', { for: 'branch' }, 'Branch to edit'), branchInput),
    el('label', { class: 'check' }, remember, ' Remember me on this device'),
    submit,
    status,
    recent.length
      ? el(
          'div',
          { class: 'recent' },
          el('p', { class: 'eyebrow' }, 'Recent'),
          recent.map((r) => el('button', { type: 'button', class: 'chip', onclick: () => (repoInput.value = r) }, r.replace(/^https:\/\/github\.com\//, ''))),
        )
      : null,
  );
  clear(app, el('div', { class: 'connect' }, form));
  (prefill.repoUrl ? tokenInput : repoInput).focus();
}

async function start(conn, onProgress = () => {}) {
  const parsed = parseRepoUrl(conn.repoUrl);
  await connect({ token: conn.token, owner: parsed.owner, repo: parsed.repo, branch: conn.branch || parsed.branch });
  const store = conn.remember ? localStorage : sessionStorage;
  (conn.remember ? sessionStorage : localStorage).removeItem(CONN_KEY);
  store.setItem(CONN_KEY, JSON.stringify(conn));
  const url = `https://github.com/${S.owner}/${S.repo}`;
  localStorage.setItem(RECENT_KEY, JSON.stringify([url, ...recentRepos().filter((r) => r !== url)].slice(0, 5)));
  onProgress('Loaded.');
  if (!location.hash || location.hash === '#/') location.hash = '#/dashboard';
  route();
}

function disconnect() {
  localStorage.removeItem(CONN_KEY);
  sessionStorage.removeItem(CONN_KEY);
  S.gh = null;
  location.hash = '';
  renderConnect({ repoUrl: `https://github.com/${S.owner}/${S.repo}` });
}

// ---- Shell ----------------------------------------------------------------

const main = el('main', { class: 'main', id: 'main', tabindex: '-1' });
const nav = el('nav', { class: 'sidebar', 'aria-label': 'Editor' });
const topbar = el('header', { class: 'topbar' });
let shellMounted = false;

function mountShell() {
  if (shellMounted && app.contains(main)) return;
  clear(app, el('div', { class: 'shell' }, nav, el('div', { class: 'content' }, topbar, main)));
  shellMounted = true;
}

function renderChrome(active) {
  const cols = collections();
  const n = S.changes.size;
  const link = (href, icon, label, extra) =>
    el('a', { href, class: active === href ? 'nav-link active' : 'nav-link', 'aria-current': active === href ? 'page' : null }, el('span', { class: 'nav-icon', 'aria-hidden': 'true' }, icon), el('span', {}, label), extra);
  clear(
    nav,
    el('a', { href: '#/dashboard', class: 'brand' }, el('span', { class: 'brand-mark' }, '◭'), el('span', {}, S.repo)),
    link('#/dashboard', '⌂', 'Hub'),
    el('p', { class: 'nav-head' }, 'Content'),
    cols.map((c) => link(`#/c/${c.name}`, c.icon, c.label, el('span', { class: 'count' }, items(c).length))),
    cols.length ? null : el('p', { class: 'small muted nav-note' }, 'No Markdown content folders found.'),
    el('p', { class: 'nav-head' }, 'Site'),
    link('#/settings', '⚙', 'Settings'),
    readTextSync('src/styles/global.css') != null ? link('#/theme', '◐', 'Design') : null,
    link('#/files', '🗂', 'All files'),
    link('#/changes', '⇪', 'Publish', n ? el('span', { class: 'count count-hot' }, n) : null),
  );
  clear(
    topbar,
    el('div', { class: 'crumbs' }, el('a', { href: S.repoInfo.html_url, target: '_blank', rel: 'noopener', class: 'muted' }, `${S.owner}/${S.repo}`), el('span', { class: 'branch' }, `⎇ ${S.branch}`)),
    el(
      'div',
      { class: 'top-actions' },
      el('a', { class: 'btn btn-ghost', href: S.siteUrl, target: '_blank', rel: 'noopener' }, 'View site ↗'),
      el('button', { class: 'btn btn-ghost', onclick: doReload, title: 'Fetch the latest version from GitHub' }, '↻ Reload'),
      el('a', { class: n ? 'btn btn-primary' : 'btn', href: '#/changes' }, n ? `Publish ${n} change${n === 1 ? '' : 's'}` : 'All published'),
      el('button', { class: 'btn btn-ghost', onclick: disconnect, title: 'Forget the token and disconnect' }, 'Log out'),
    ),
  );
}

async function doReload() {
  toast('Fetching the latest version from GitHub…');
  try {
    await reload();
    toast('Up to date with GitHub.', 'ok');
    route();
  } catch (e) {
    toast(e.message, 'error', 8000);
  }
}

// ---- Router ---------------------------------------------------------------

let currentRoute = '';
let leaveHook = null;

function route() {
  if (!S.gh) return;
  const hash = location.hash || '#/dashboard';
  const parts = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  mountShell();
  leaveHook?.();
  leaveHook = null;
  currentRoute = hash;
  let active = hash;
  try {
    if (parts[0] === 'c' && parts[1]) {
      const col = collection(parts[1]);
      active = `#/c/${parts[1]}`;
      if (!col) renderMissing();
      else if (parts[2] === undefined) renderList(col);
      else leaveHook = renderItemEditor(main, col, parts[2] === 'new' ? null : parts.slice(2).join('/'), { go, preset: Object.fromEntries(new URLSearchParams(hash.split('?')[1] || '')) });
    } else if (parts[0] === 'settings') leaveHook = renderSettings(main);
    else if (parts[0] === 'theme') leaveHook = renderTheme(main);
    else if (parts[0] === 'files') {
      active = '#/files';
      parts[1] ? renderFile(parts.slice(1).join('/')) : renderFiles();
    } else if (parts[0] === 'changes') renderChanges();
    else {
      active = '#/dashboard';
      renderDashboard();
    }
  } catch (e) {
    console.error(e);
    clear(main, el('div', { class: 'page' }, el('h1', {}, 'Something went wrong'), el('pre', { class: 'error-box' }, e.stack || e.message)));
  }
  renderChrome(active.split('?')[0]);
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

window.addEventListener('hashchange', route);
onChange(() => S.gh && app.contains(nav) && renderChrome(currentRoute.split('?')[0].replace(/^(#\/c\/[^/]+).*/, '$1').replace(/^#\/files\/.*/, '#/files')));
window.addEventListener('beforeunload', (e) => {
  if (S.changes.size) e.preventDefault();
});

function renderMissing() {
  clear(main, el('div', { class: 'page' }, el('h1', {}, 'Not found'), el('p', {}, el('a', { href: '#/dashboard' }, 'Back to the hub'))));
}

// ---- Dashboard ------------------------------------------------------------

function renderDashboard() {
  const cols = collections();
  const deploy = el('span', { class: 'muted small' }, 'Checking deploy status…');
  const recent = [];
  for (const c of cols) for (const it of items(c)) if (it.data.date) recent.push({ c, it });
  recent.sort((a, b) => String(b.it.data.date).localeCompare(String(a.it.data.date)));

  clear(
    main,
    el(
      'div',
      { class: 'page' },
      el('p', { class: 'eyebrow' }, 'Hub'),
      el('h1', {}, siteSettings().name || S.repo),
      el('p', { class: 'lead' }, 'Everything on your website, in one place. Edit anything, then press Publish to send it live.'),
      el(
        'div',
        { class: 'status-row' },
        el('div', { class: 'status-card' }, el('p', { class: 'eyebrow' }, 'Live site'), el('a', { href: S.siteUrl, target: '_blank', rel: 'noopener' }, S.siteUrl.replace(/^https?:\/\//, '')), el('div', {}, deploy)),
        el(
          'div',
          { class: 'status-card' },
          el('p', { class: 'eyebrow' }, 'Unpublished'),
          el('strong', { class: 'big-num' }, S.changes.size),
          S.changes.size ? el('a', { href: '#/changes' }, 'Review and publish →') : el('span', { class: 'muted small' }, 'Everything is live.'),
        ),
        el('div', { class: 'status-card' }, el('p', { class: 'eyebrow' }, 'Access'), S.canWrite ? el('span', { class: 'ok' }, '● Can publish') : el('span', { class: 'warn' }, '● Read only: this token can’t save changes'), el('div', { class: 'small muted' }, `Last change on GitHub: ${S.repoInfo.pushed_at ? timeAgo(S.repoInfo.pushed_at) : 'unknown'}`)),
      ),
      el('h2', { class: 'section-title' }, 'Create'),
      el(
        'div',
        { class: 'quick' },
        cols.map((c) => el('a', { class: 'quick-card', href: `#/c/${c.name}/new` }, el('span', { class: 'quick-icon', 'aria-hidden': 'true' }, c.icon), el('span', {}, `New ${c.singular}`))),
      ),
      el('h2', { class: 'section-title' }, 'Content'),
      el(
        'div',
        { class: 'col-grid' },
        cols.map((c) => {
          const list = items(c);
          return el(
            'a',
            { class: 'col-card', href: `#/c/${c.name}` },
            el('div', { class: 'col-card-head' }, el('span', { 'aria-hidden': 'true' }, c.icon), el('strong', {}, c.label), el('span', { class: 'count' }, list.length)),
            el('ul', {}, list.slice(0, 3).map((it) => el('li', {}, it.data.title || it.id))),
          );
        }),
      ),
      recent.length
        ? [
            el('h2', { class: 'section-title' }, 'Latest posts'),
            el(
              'ul',
              { class: 'rows' },
              recent.slice(0, 6).map(({ c, it }) =>
                el('li', {}, el('a', { href: `#/c/${c.name}/${encodeURIComponent(it.id)}`, class: 'row' }, el('span', { class: 'tag' }, c.singular), el('span', { class: 'row-title' }, it.data.title || it.id), it.data.draft ? el('span', { class: 'tag tag-warn' }, 'draft') : null, el('span', { class: 'muted small' }, String(it.data.date)))),
              ),
            ),
          ]
        : null,
      el(
        'p',
        { class: 'small muted foot-links' },
        el('a', { href: `${S.repoInfo.html_url}/archive/refs/heads/${S.branch}.zip` }, 'Download the whole site (.zip)'),
        ' · ',
        el('a', { href: S.repoInfo.html_url, target: '_blank', rel: 'noopener' }, 'Open on GitHub'),
        S.truncated ? el('span', { class: 'warn' }, ' · This repository is very large; some files may be missing from “All files”.') : null,
      ),
    ),
  );
  S.gh.latestRun(S.branch).then((run) => {
    if (!run) return (deploy.textContent = 'Deploy status unavailable (needs Actions read access).');
    clear(deploy, runBadge(run));
  });
}

export function runBadge(run) {
  const state = run.status !== 'completed' ? 'running' : run.conclusion === 'success' ? 'ok' : 'fail';
  const label = state === 'running' ? 'Deploying…' : state === 'ok' ? 'Deployed' : `Deploy ${run.conclusion || 'failed'}`;
  return el('a', { href: run.html_url, target: '_blank', rel: 'noopener', class: `badge badge-${state}` }, `● ${label}`, el('span', { class: 'muted' }, ` · ${timeAgo(run.updated_at || run.created_at)}`));
}

// ---- Collection list ------------------------------------------------------

function renderList(col) {
  const all = items(col);
  const games = collection('games');
  const gameTitles = new Map(games ? items(games).map((g) => [g.id, g.data.title || g.id]) : []);
  const search = el('input', { type: 'search', placeholder: `Search ${col.label.toLowerCase()}…`, class: 'search', 'aria-label': 'Search' });
  const gameFilter = col.fields?.some((f) => f.key === 'game') && gameTitles.size > 1 ? el('select', { 'aria-label': 'Filter by game' }, el('option', { value: '' }, 'All games'), [...gameTitles].map(([id, t]) => el('option', { value: id }, t))) : null;
  const list = el('ul', { class: 'rows' });
  const draw = () => {
    const q = search.value.toLowerCase();
    const g = gameFilter?.value;
    const shown = all.filter((it) => (!q || JSON.stringify(it.data).toLowerCase().includes(q) || it.id.includes(q)) && (!g || it.data.game === g));
    clear(
      list,
      shown.length
        ? shown.map((it) =>
            el(
              'li',
              {},
              el(
                'a',
                { class: 'row', href: `#/c/${col.name}/${encodeURIComponent(it.id)}` },
                col.name === 'games' ? el('span', { class: 'swatch', style: { background: it.data.accent || '#7c5cff' } }) : null,
                el('span', { class: 'row-title' }, it.data.title || it.id, it.data.tagline || it.data.summary ? el('span', { class: 'row-sub' }, it.data.tagline || it.data.summary) : null),
                it.data.game ? el('span', { class: 'tag' }, gameTitles.get(it.data.game) || it.data.game) : null,
                it.data.status ? el('span', { class: 'tag' }, it.data.status) : null,
                it.data.version ? el('span', { class: 'tag mono' }, `v${it.data.version}`) : null,
                it.data.draft ? el('span', { class: 'tag tag-warn' }, 'draft') : null,
                it.error ? el('span', { class: 'tag tag-bad' }, 'has errors') : null,
                it.status ? el('span', { class: `tag tag-${it.status}` }, it.status === 'added' ? 'new · unpublished' : 'edited · unpublished') : null,
                el('span', { class: 'muted small' }, it.data.date ? String(it.data.date) : ''),
              ),
            ),
          )
        : el('li', { class: 'empty' }, all.length ? 'Nothing matches.' : `No ${col.label.toLowerCase()} yet.`),
    );
  };
  search.addEventListener('input', draw);
  gameFilter?.addEventListener('change', draw);
  const deleted = [...S.changes].filter(([p, c]) => c.action === 'delete' && p.startsWith(col.dir + '/'));
  clear(
    main,
    el(
      'div',
      { class: 'page' },
      el('div', { class: 'page-head' }, el('div', {}, el('p', { class: 'eyebrow' }, 'Content'), el('h1', {}, col.label)), el('a', { class: 'btn btn-primary', href: `#/c/${col.name}/new` }, `+ New ${col.singular}`)),
      col.note ? el('p', { class: 'muted small' }, col.note) : null,
      el('div', { class: 'toolbar' }, search, gameFilter),
      list,
      deleted.length ? el('p', { class: 'small muted' }, `${deleted.length} deleted (not yet published). `, el('a', { href: '#/changes' }, 'Review')) : null,
    ),
  );
  draw();
}

// ---- Files ----------------------------------------------------------------

function renderFiles() {
  const filter = el('input', { type: 'search', class: 'search', placeholder: 'Filter files, e.g. public/images', 'aria-label': 'Filter files' });
  const list = el('ul', { class: 'rows files' });
  const draw = () => {
    const q = filter.value.toLowerCase();
    const paths = allPaths().filter((p) => !q || p.toLowerCase().includes(q));
    clear(
      list,
      paths.slice(0, 400).map((p) => {
        const k = changeKind(p);
        return el('li', {}, el('a', { class: 'row', href: `#/files/${p.split('/').map(encodeURIComponent).join('/')}` }, el('span', { class: 'mono row-title' }, p), k ? el('span', { class: `tag tag-${k}` }, k) : null));
      }),
      paths.length > 400 ? el('li', { class: 'empty' }, `${paths.length - 400} more. Type to filter.`) : null,
    );
  };
  filter.addEventListener('input', draw);
  const upload = el('input', { type: 'file', multiple: true, hidden: true });
  const folder = el('input', { value: 'public/images', 'aria-label': 'Upload folder', class: 'mono' });
  upload.addEventListener('change', async () => {
    for (const f of upload.files) {
      const path = `${folder.value.replace(/^\/+|\/+$/g, '')}/${f.name.replace(/\s+/g, '-')}`;
      await stageFile(path, f);
    }
    toast(`${upload.files.length} file(s) added. Publish to upload them.`, 'ok');
    draw();
  });
  clear(
    main,
    el(
      'div',
      { class: 'page' },
      el('p', { class: 'eyebrow' }, 'Advanced'),
      el('h1', {}, 'All files'),
      el('p', { class: 'muted' }, 'Every file in the repository. Edit code and text directly, or upload images and downloads.'),
      el(
        'div',
        { class: 'toolbar' },
        filter,
        el('span', { class: 'muted small' }, 'Upload to'),
        folder,
        el('button', { class: 'btn', onclick: () => upload.click() }, 'Upload…'),
        el('button', {
          class: 'btn',
          onclick: async () => {
            const input = el('input', { class: 'mono', placeholder: 'src/content/pages/about.md', style: { width: '100%' } });
            const v = await modal({ title: 'New file', body: el('div', {}, el('p', { class: 'muted' }, 'Path of the new file:'), input), buttons: [{ label: 'Cancel', value: null }, { label: 'Create', value: 'ok', primary: true }] });
            const p = input.value.trim().replace(/^\/+/, '');
            if (v && p) {
              if (exists(p)) return toast('That file already exists.', 'error');
              stageText(p, '');
              go(`#/files/${p}`);
            }
          },
        }, 'New file'),
        upload,
      ),
      list,
    ),
  );
  draw();
}

// ---- Publish --------------------------------------------------------------

function describeChanges() {
  const parts = [];
  for (const [p] of S.changes) {
    const k = changeKind(p);
    const col = collections().find((c) => p.startsWith(c.dir + '/'));
    const t = readTextSync(p);
    const title = t && col ? (/^title:\s*['"]?(.+?)['"]?\s*$/m.exec(t)?.[1] || p.split('/').pop()) : p.split('/').pop();
    parts.push(`${k === 'added' ? 'Add' : k === 'deleted' ? 'Remove' : 'Update'} ${col ? col.singular + ' ' : ''}${col ? `"${title}"` : title}`);
  }
  if (parts.length === 1) return parts[0];
  return `Update site (${parts.length} changes)\n\n${parts.map((p) => `- ${p}`).join('\n')}`;
}

function renderChanges() {
  const changes = [...S.changes].sort(([a], [b]) => a.localeCompare(b));
  const problems = validateAll();
  const msg = el('textarea', { class: 'commit-msg', rows: 4, value: changes.length ? describeChanges() : '', 'aria-label': 'Description of the changes' });
  const result = el('div', { class: 'result', 'aria-live': 'polite' });
  const btnMain = el('button', { class: 'btn btn-primary btn-lg', disabled: !changes.length || !S.canWrite || problems.length > 0 }, `Publish to ${S.branch}`);
  const btnDraft = el('button', { class: 'btn btn-lg', disabled: !changes.length || !S.canWrite || problems.length > 0 }, 'Send for review instead');
  btnMain.addEventListener('click', () => publish('direct', msg.value, [btnMain, btnDraft], result));
  btnDraft.addEventListener('click', () => publish('pr', msg.value, [btnMain, btnDraft], result));
  clear(
    main,
    el(
      'div',
      { class: 'page narrow' },
      el('p', { class: 'eyebrow' }, 'Publish'),
      el('h1', {}, changes.length ? `${changes.length} unpublished change${changes.length === 1 ? '' : 's'}` : 'Everything is published'),
      changes.length ? el('p', { class: 'muted' }, 'These edits are saved in this browser. Publishing saves them to GitHub as one update, and the site rebuilds automatically.') : el('p', { class: 'muted' }, 'Make an edit anywhere and it will show up here.', ' ', el('a', { href: '#/dashboard' }, 'Back to the hub')),
      changes.length
        ? el(
            'ul',
            { class: 'rows' },
            changes.map(([p]) => {
              const k = changeKind(p);
              const col = collections().find((c) => p.startsWith(c.dir + '/') && /\.mdx?$/.test(p));
              const href = col && k !== 'deleted' ? `#/c/${col.name}/${encodeURIComponent(p.split('/').pop().replace(/\.mdx?$/, ''))}` : `#/files/${p}`;
              return el('li', { class: 'row' }, el('span', { class: `tag tag-${k}` }, k), el('a', { class: 'mono row-title', href }, p), el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => (await confirmBox('Discard this change?', `Your edits to ${p} will be lost.`, 'Discard', true)) && (unstage(p), route()) }, 'Discard'));
            }),
          )
        : null,
      problems.length ? el('div', { class: 'problems', role: 'alert' }, el('strong', {}, 'Fix these before publishing (the site would fail to build):'), el('ul', {}, problems.map((p) => el('li', {}, el('a', { href: p.href }, p.where), `: ${p.message}`)))) : null,
      !S.canWrite ? el('p', { class: 'form-error' }, 'This token can only read the repository. Create a token with Contents: Read and write to publish.') : null,
      changes.length ? [el('label', { for: 'msg' }, 'What changed (saved in the site’s history)'), msg, el('div', { class: 'publish-actions' }, btnMain, btnDraft), el('p', { class: 'small muted' }, `“Publish” makes it live straight away. “Send for review” puts it on a separate branch and opens a pull request you can check before merging.`), el('button', { class: 'btn btn-ghost btn-sm', onclick: async () => (await confirmBox('Discard all changes?', 'Every unpublished edit will be lost.', 'Discard all', true)) && (unstageAll(), route()) }, 'Discard all changes')] : null,
      result,
    ),
  );
  msg.id = 'msg';
  return result;
}

async function publish(mode, message, buttons, result) {
  buttons.forEach((b) => (b.disabled = true));
  const say = (t) => clear(result, el('p', { class: 'muted' }, t));
  try {
    say('Checking for changes made elsewhere…');
    const latest = await S.gh.head(S.branch);
    if (latest.commitSha !== S.head.commitSha) {
      const { files } = await S.gh.tree(latest.treeSha);
      const conflicts = [...S.changes.keys()].filter((p) => (files.get(p)?.sha || null) !== (S.tree.get(p)?.sha || null));
      if (conflicts.length && !(await confirmBox('Someone else changed these files', `Since you loaded the site, these files were changed on GitHub: ${conflicts.join(', ')}. Publishing will overwrite those changes with yours.`, 'Overwrite', true))) {
        say('Cancelled. Use Reload to get the latest version; your edits are kept.');
        buttons.forEach((b) => (b.disabled = false));
        return;
      }
    }
    const changes = [...S.changes].map(([path, c]) => ({ path, ...c }));
    const msg = message.trim() || describeChanges();
    let branch = S.branch;
    let pr = null;
    if (mode === 'pr') {
      branch = `editor/${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}`;
      say('Creating a review branch…');
      await S.gh.createBranch(branch, latest.commitSha);
    }
    say('Uploading…');
    const commit = await S.gh.commit({ branch, parentSha: latest.commitSha, baseTreeSha: latest.treeSha, message: msg, changes });
    if (mode === 'pr') {
      say('Opening the pull request…');
      pr = await S.gh.openPullRequest({ head: branch, base: S.branch, title: msg.split('\n')[0], body: `${msg}\n\nMade with the site editor.` }).catch((e) => ({ error: e.message }));
    }
    unstageAll();
    await reload();
    result = renderChanges();
    clear(
      result,
      el(
        'div',
        { class: 'success' },
        el('h2', {}, mode === 'pr' ? 'Sent for review' : 'Published'),
        mode === 'pr'
          ? pr?.html_url
            ? el('p', {}, 'Your changes are in ', el('a', { href: pr.html_url, target: '_blank', rel: 'noopener' }, `pull request #${pr.number}`), '. Merge it on GitHub to make them live.')
            : el('p', {}, `Your changes are on the branch ${branch}, but the pull request couldn’t be opened (${pr?.error}). Open it on GitHub.`)
          : el('p', {}, 'Saved to GitHub. The site is rebuilding and usually updates within a couple of minutes.'),
        el('p', {}, el('a', { href: commit.html_url || `${S.repoInfo.html_url}/commit/${commit.sha}`, target: '_blank', rel: 'noopener' }, 'See the update on GitHub ↗'), mode === 'direct' ? [' · ', el('a', { href: S.siteUrl, target: '_blank', rel: 'noopener' }, 'Open the site ↗')] : null),
        mode === 'direct' ? watchDeploy() : null,
      ),
    );
  } catch (e) {
    clear(result, el('p', { class: 'form-error' }, `Couldn’t publish: ${e.message} Your edits are still here.`));
    buttons.forEach((b) => (b.disabled = false));
  }
}

function watchDeploy() {
  const box = el('p', { class: 'small muted' }, 'Waiting for the site to start rebuilding…');
  let tries = 0;
  const tick = async () => {
    if (!document.body.contains(box)) return;
    const run = await S.gh.latestRun(S.branch);
    if (run && run.head_sha === S.head.commitSha) {
      clear(box, run.status === 'completed' ? '' : 'Rebuilding: ', runBadge(run));
      if (run.status === 'completed') return;
    } else if (!run && tries > 1) {
      return (box.textContent = 'Deploy status unavailable for this token.');
    }
    if (++tries < 40) setTimeout(tick, 8000);
  };
  setTimeout(tick, 3000);
  return box;
}

// ---- Boot -----------------------------------------------------------------

const saved = savedConn();
if (saved?.token && saved?.repoUrl) {
  clear(app, el('div', { class: 'connect' }, el('div', { class: 'connect-card' }, el('div', { class: 'brand-mark big' }, '◭'), el('p', { class: 'muted' }, 'Loading your site…'))));
  start(saved).catch((e) => renderConnect(saved, e.message));
} else {
  // When hosted on GitHub Pages at <owner>.github.io/<repo>/editor/, suggest that repository.
  const pages = /^([\w-]+)\.github\.io$/i.exec(location.hostname);
  const pagesRepo = pages && location.pathname.split('/')[1] && location.pathname.split('/')[1] !== 'editor' ? `https://github.com/${pages[1]}/${location.pathname.split('/')[1]}` : '';
  const fromLink = new URLSearchParams(location.search).get('repo') || pagesRepo;
  renderConnect({ repoUrl: fromLink || '' });
}

export { go, route };
