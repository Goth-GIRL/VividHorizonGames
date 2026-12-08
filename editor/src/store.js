// Holds the loaded repository and the list of unpublished changes.
import { GitHub } from './github.js';
import { KNOWN, splitFrontmatter, inferFields } from './content.js';

export const CONTENT_ROOTS = ['src/content', 'content'];
const TEXT_EXT = /\.(md|mdx|markdown|json|ya?ml|toml|txt|html?|css|scss|js|mjs|cjs|ts|tsx|jsx|astro|svelte|vue|svg|xml|csv|gitignore|env\.example)$/i;
const PRELOAD = [/^(src\/)?content\/.+\.mdx?$/i, /^src\/data\/.+\.json$/i, /^src\/lib\/site\.ts$/, /^src\/styles\/global\.css$/];

export const isText = (path) => TEXT_EXT.test(path) || !/\.[a-z0-9]+$/i.test(path.split('/').pop());
export const isImage = (path) => /\.(png|jpe?g|gif|webp|avif|svg|ico)$/i.test(path);

export const S = {
  gh: null,
  owner: '',
  repo: '',
  branch: '',
  repoInfo: null,
  canWrite: false,
  head: null,
  tree: new Map(), // path -> {sha, size}
  text: new Map(), // path -> original text as on GitHub
  changes: new Map(), // path -> {action:'put'|'delete', text?, base64?}
  siteUrl: '',
  truncated: false,
  listeners: new Set(),
};

const key = () => `vhe:changes:${S.owner}/${S.repo}@${S.branch}`;

export function onChange(fn) {
  S.listeners.add(fn);
  return () => S.listeners.delete(fn);
}

function emit() {
  try {
    localStorage.setItem(key(), JSON.stringify([...S.changes]));
  } catch {
    // Large image uploads can exceed browser storage; changes still live in memory.
  }
  for (const fn of S.listeners) fn();
}

export async function connect({ token, owner, repo, branch }) {
  const gh = new GitHub(token, owner, repo);
  const info = await gh.repoInfo();
  S.gh = gh;
  S.owner = info.owner.login;
  S.repo = info.name;
  S.repoInfo = info;
  S.branch = branch || info.default_branch;
  S.canWrite = !!(info.permissions && (info.permissions.push || info.permissions.admin));
  try {
    S.changes = new Map(JSON.parse(localStorage.getItem(key()) || '[]'));
  } catch {
    S.changes = new Map();
  }
  await reload();
}

export async function reload(onProgress = () => {}) {
  const gh = S.gh;
  onProgress('Reading the latest version…');
  S.head = await gh.head(S.branch);
  const { files, truncated } = await gh.tree(S.head.treeSha);
  S.tree = files;
  S.truncated = truncated;
  S.text = new Map();
  const wanted = [...files.keys()].filter((p) => PRELOAD.some((r) => r.test(p)));
  let done = 0;
  await pool(wanted, 8, async (p) => {
    S.text.set(p, await gh.blobText(files.get(p).sha));
    onProgress(`Downloading content ${++done}/${wanted.length}…`);
  });
  // Drop staged edits that now match GitHub exactly (e.g. after publishing elsewhere).
  for (const [p, c] of S.changes) {
    if (c.action === 'put' && c.text != null && S.text.get(p) === c.text) S.changes.delete(p);
    if (c.action === 'delete' && !files.has(p)) S.changes.delete(p);
  }
  if (!S.siteUrl) {
    S.siteUrl = (await gh.pagesUrl()) || S.repoInfo.homepage || `https://${S.owner.toLowerCase()}.github.io/${S.repo}/`;
    if (!S.siteUrl.endsWith('/')) S.siteUrl += '/';
  }
  emit();
}

async function pool(items, n, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

/** All file paths as they will be after publishing. */
export function allPaths() {
  const set = new Set(S.tree.keys());
  for (const [p, c] of S.changes) c.action === 'delete' ? set.delete(p) : set.add(p);
  return [...set].sort();
}

export function exists(path) {
  const c = S.changes.get(path);
  if (c) return c.action !== 'delete';
  return S.tree.has(path);
}

/** Current text of a file (staged version if edited). Loads from GitHub when needed. */
export async function readText(path) {
  const c = S.changes.get(path);
  if (c) return c.action === 'delete' ? null : c.text ?? null;
  if (S.text.has(path)) return S.text.get(path);
  const meta = S.tree.get(path);
  if (!meta) return null;
  const t = await S.gh.blobText(meta.sha);
  S.text.set(path, t);
  return t;
}

export function readTextSync(path) {
  const c = S.changes.get(path);
  if (c) return c.action === 'delete' ? null : c.text ?? null;
  return S.text.get(path) ?? null;
}

export function stageText(path, text) {
  if (S.tree.has(path) && S.text.get(path) === text) S.changes.delete(path);
  else S.changes.set(path, { action: 'put', text });
  emit();
}

export function stageBinary(path, base64) {
  S.changes.set(path, { action: 'put', base64 });
  emit();
}

export function stageDelete(path) {
  if (S.tree.has(path)) S.changes.set(path, { action: 'delete' });
  else S.changes.delete(path);
  emit();
}

export function unstage(path) {
  S.changes.delete(path);
  emit();
}

export function unstageAll() {
  S.changes.clear();
  emit();
}

export function changeKind(path) {
  const c = S.changes.get(path);
  if (!c) return null;
  if (c.action === 'delete') return 'deleted';
  return S.tree.has(path) ? 'changed' : 'added';
}

// ---- Collections ----------------------------------------------------------

const parseCache = new Map();
function parse(text) {
  let r = parseCache.get(text);
  if (!r) {
    r = splitFrontmatter(text);
    if (parseCache.size > 500) parseCache.clear();
    parseCache.set(text, r);
  }
  return r;
}

export function collections() {
  const found = new Map();
  for (const p of allPaths()) {
    for (const root of CONTENT_ROOTS) {
      const m = new RegExp(`^${root}/([^/]+)/[^/]+\\.mdx?$`, 'i').exec(p);
      if (m && !found.has(m[1])) found.set(m[1], `${root}/${m[1]}`);
    }
  }
  // Show the site's known sections first, in a sensible order.
  const order = Object.keys(KNOWN);
  const names = [...found.keys()].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
  return names.map((name) => {
    const known = KNOWN[name];
    const col = { name, dir: found.get(name), known: !!known, ...(known || { label: name[0].toUpperCase() + name.slice(1), singular: 'entry', icon: '📁', urlPrefix: `${name}/` }) };
    if (!known) col.fields = inferFields(items(col));
    return col;
  });
}

export function collection(name) {
  return collections().find((c) => c.name === name) || null;
}

export function items(col) {
  const out = [];
  for (const p of allPaths()) {
    if (!p.startsWith(col.dir + '/')) continue;
    const rest = p.slice(col.dir.length + 1);
    if (rest.includes('/') || !/\.mdx?$/i.test(rest)) continue;
    const text = readTextSync(p);
    if (text == null) continue;
    const { data, body, error } = parse(text);
    out.push({ id: rest.replace(/\.mdx?$/i, ''), path: p, data, body, error, status: changeKind(p) });
  }
  const sortBy = col.sortBy;
  out.sort((a, b) =>
    sortBy
      ? String(b.data[sortBy] || '').localeCompare(String(a.data[sortBy] || ''))
      : (a.data.order ?? 100) - (b.data.order ?? 100) || String(a.data.title || a.id).localeCompare(String(b.data.title || b.id)),
  );
  return out;
}

export function siteSettings() {
  const p = 'src/data/site.json';
  const t = readTextSync(p);
  if (t == null) return {};
  try {
    return JSON.parse(t);
  } catch {
    return {};
  }
}
