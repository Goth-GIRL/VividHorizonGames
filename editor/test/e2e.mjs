// End-to-end test: opens the built editor from disk and drives it against a
// fake GitHub API that serves the files of the local git checkout.
// Usage: npm run build && npm test   (needs Playwright + Chromium installed)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoDir = path.resolve(here, '../..');
const dist = path.resolve(here, '../dist/index.html');
const shots = path.resolve(here, '../test-results');
fs.mkdirSync(shots, { recursive: true });
const git = (...a) => execFileSync('git', ['-C', repoDir, ...a], { maxBuffer: 1e8 });

const HEAD = git('rev-parse', 'HEAD').toString().trim();
const TREE = git('rev-parse', 'HEAD^{tree}').toString().trim();
const tree = git('ls-tree', '-r', '-l', 'HEAD').toString().trim().split('\n').map((l) => {
  const [meta, p] = l.split('\t');
  const [, type, sha, size] = meta.split(/\s+/);
  return { path: p, type, sha, size: Number(size), mode: '100644' };
});

const commits = [];
let head = HEAD;
const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });

async function fakeGitHub(route) {
  const req = route.request();
  const url = new URL(req.url());
  const p = url.pathname.replace('/repos/acme/site', '');
  const m = req.method();
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (req.headers().authorization !== 'Bearer test-token') return json(route, { message: 'Bad credentials' }, 401);
  if (p === '' ) return json(route, { name: 'site', owner: { login: 'acme' }, default_branch: 'main', permissions: { push: true }, html_url: 'https://github.com/acme/site', pushed_at: new Date().toISOString() });
  if (p === '/git/ref/heads/main') return json(route, { object: { sha: head } });
  if (p.startsWith('/git/commits/') && m === 'GET') return json(route, { tree: { sha: head === HEAD ? TREE : `tree-${head}` } });
  if (p.startsWith('/git/trees/') && m === 'GET') return json(route, { tree, truncated: false });
  if (p.startsWith('/git/blobs/') && m === 'GET') {
    const sha = p.split('/').pop();
    return json(route, { content: git('cat-file', 'blob', sha).toString('base64'), encoding: 'base64' });
  }
  if (p === '/git/blobs' && m === 'POST') return json(route, { sha: 'blob-' + commits.length }, 201);
  if (p === '/git/trees' && m === 'POST') { commits.push({ tree: req.postDataJSON() }); return json(route, { sha: 'newtree' }, 201); }
  if (p === '/git/commits' && m === 'POST') { const c = req.postDataJSON(); commits.at(-1).commit = c; return json(route, { sha: 'c' + commits.length, html_url: 'https://github.com/acme/site/commit/x' }, 201); }
  if (p.startsWith('/git/refs/heads/') && m === 'PATCH') { commits.at(-1).ref = p; return json(route, { object: { sha: head } }); }
  if (p.startsWith('/actions/runs')) return json(route, { workflow_runs: [{ status: 'completed', conclusion: 'success', html_url: 'https://github.com/acme/site/actions', updated_at: new Date().toISOString(), head_sha: head }] });
  if (p === '/pages') return json(route, { html_url: 'https://acme.github.io/site/' });
  return json(route, { message: `Unhandled ${m} ${p}` }, 500);
}

const fail = (msg) => { console.error('FAIL:', msg); process.exitCode = 1; };
const ok = (cond, msg) => (cond ? console.log('ok -', msg) : fail(msg));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
await page.route('https://api.github.com/**', fakeGitHub);
await page.goto(pathToFileURL(dist).href);

// Connect
await page.fill('#repo', 'https://github.com/acme/site');
await page.fill('#token', 'wrong');
await page.click('button[type=submit]');
await page.waitForSelector('.form-error');
ok(/token/i.test(await page.textContent('.form-error')), 'bad token shows a clear error');
await page.fill('#token', 'test-token');
await page.click('button[type=submit]');
await page.waitForSelector('.status-row');
await page.screenshot({ path: `${shots}/1-hub.png` });
const nav = await page.textContent('.sidebar');
const count = (d) => tree.filter((e) => e.path.startsWith(`src/content/${d}/`) && e.path.endsWith('.md')).length;
ok(['Games', 'News', 'Patch notes', 'Pages'].every((l, i) => new RegExp(`${l}\\s*${count(['games', 'news', 'patches', 'pages'][i])}`).test(nav)), 'hub finds games, news, patches and pages');

// New news article
await page.click('text=New article');
await page.fill('#f-title', 'Krigz enters early access!');
await page.fill('#f-summary', 'Big news for everyone.');
await page.selectOption('#f-game', 'legend-of-krigz');
await page.fill('#f-body', '## What is new\n\n- **Raids**\n- Guilds');
await page.waitForTimeout(700);
const pv = page.frameLocator('.preview-frame');
ok((await pv.locator('h1').textContent()) === 'Krigz enters early access!', 'preview shows the title');
ok((await pv.locator('.pv-body strong').textContent()) === 'Raids', 'preview renders Markdown');
ok((await page.inputValue('#f-slug')) === 'krigz-enters-early-access', 'address is made from the title');
await page.screenshot({ path: `${shots}/2-news-editor.png` });

// Edit the game: add a platform and a link
await page.click('.sidebar >> text=Games');
await page.click('text=Legend Of Krigz');
await page.fill('#f-platforms', 'Steam Deck');
await page.keyboard.press('Enter');
await page.click('text=+ Add link');
await page.locator('.link-row').last().locator('input').first().fill('Wishlist');
await page.locator('.link-row').last().locator('input').nth(1).fill('https://store.steampowered.com/app/1');
const shotsBefore = await page.locator('.gallery-row').count();
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
await page.setInputFiles('.gallery input[type=file]', [{ name: 'Shot One.png', mimeType: 'image/png', buffer: png }, { name: 'shot2.png', mimeType: 'image/png', buffer: png }]);
await page.fill(`[aria-label="Screenshot ${shotsBefore + 1} description"]`, 'A raid boss');
await page.click(`[aria-label="Move screenshot ${shotsBefore + 2} up"]`);
await page.waitForTimeout(700);
ok((await page.frameLocator('.preview-frame').locator('.pv-gallery img').count()) === shotsBefore + 2, 'preview shows the screenshots grid');
await page.screenshot({ path: `${shots}/3-game-editor.png`, fullPage: true });

// Settings: change home intro
await page.click('.sidebar >> text=Settings');
await page.fill('#j-home-lead', 'New intro text.');
await page.fill('#j-contactEmail', 'team@example.com');
await page.waitForTimeout(500);
await page.screenshot({ path: `${shots}/4-settings.png`, fullPage: true });

// Patch with no game should block publishing
await page.goto(page.url().replace(/#.*/, '#/c/patches/new'));
await page.fill('#f-version', '0.3.0');
await page.fill('#f-body', '<div class="img-grid"><img src="../../images/a.png" alt="A"></div>\n\n<table><tr><td>HP</td><td>+10</td></tr></table>\n');
await page.fill('#f-title', 'Broken patch');
await page.waitForTimeout(600);
await page.click('.top-actions >> text=/Publish \\d/');
await page.waitForSelector('.problems');
ok(/Game is required/.test(await page.textContent('.problems')), 'publish is blocked when a patch has no game');
ok(await page.isDisabled('text=Publish to main'), 'publish button disabled while there are problems');
await page.click('.problems a');
await page.selectOption('#f-game', 'legend-of-krigz');
await page.waitForTimeout(600);
ok((await page.inputValue('#f-slug')) === 'legend-of-krigz-0-3-0', 'patch address is made from game and version');

// Delete the example article
await page.click('.sidebar >> text=News');
await page.click('text=Welcome to Vivid Horizon Games');
await page.click('.editor-actions >> text=Delete');
await page.click('.modal button.btn-danger');

// Publish
await page.click('.sidebar >> text=Publish');
await page.waitForSelector('text=Publish to main');
await page.screenshot({ path: `${shots}/5-publish.png`, fullPage: true });
await page.click('text=Publish to main');
await page.waitForSelector('.success', { timeout: 8000 }).catch(async () => { console.log('RESULT:', await page.textContent('.result')); });
await page.screenshot({ path: `${shots}/6-published.png`, fullPage: true });
ok(commits.length === 1, 'one commit made');
const entries = commits[0]?.tree.tree || [];
const byPath = Object.fromEntries(entries.map((e) => [e.path, e]));
console.log(entries.map((e) => `   ${e.sha === null ? 'delete' : 'write '} ${e.path}`).join('\n'));
const news = byPath['src/content/news/krigz-enters-early-access.md']?.content || '';
ok(/title: Krigz enters early access!/.test(news) && /game: legend-of-krigz/.test(news) && /## What is new/.test(news) && /date: \d{4}-\d{2}-\d{2}/.test(news), 'new article written with correct frontmatter');
const game = byPath['src/content/games/legend-of-krigz.md']?.content || '';
ok(/- Steam Deck/.test(game) && /url: https:\/\/store\.steampowered\.com\/app\/1/.test(game) && game.includes(`accent: '${/accent:\s*["']?(#[0-9a-fA-F]+)/.exec(git('show', 'HEAD:src/content/games/legend-of-krigz.md').toString())[1]}'`), 'game edit keeps fields and adds platform + link');
ok(/  - src: \/images\/legend-of-krigz\/shot2\.png\n    alt: ''\n  - src: \/images\/legend-of-krigz\/shot-one\.png\n    alt: A raid boss/.test(game), 'gallery saved in order with alt text');
ok(byPath['public/images/legend-of-krigz/shot-one.png']?.sha && byPath['public/images/legend-of-krigz/shot2.png']?.sha, 'screenshots uploaded as images');
const site = JSON.parse(byPath['src/data/site.json']?.content || '{}');
ok(site.home?.lead === 'New intro text.' && site.contactEmail === 'team@example.com' && site.home?.title === 'We build worlds\nworth exploring.', 'settings saved as valid JSON, untouched values kept');
const patch = byPath['src/content/patches/legend-of-krigz-0-3-0.md']?.content || '';
ok(patch.includes('<div class="img-grid"><img src="../../images/a.png" alt="A"></div>') && patch.includes('<table><tr><td>HP</td><td>+10</td></tr></table>'), 'raw HTML in the body is kept exactly');
ok(byPath['src/content/news/welcome-to-vivid-horizon-games.md']?.sha === null, 'deleted article removed');
ok(commits[0]?.commit.parents[0] === HEAD && commits[0]?.ref === '/git/refs/heads/main', 'commit goes on top of main');
ok(/^Update site \(7 changes\)/.test(commits[0]?.commit.message), 'commit message summarises changes');
ok(!errors.length, `no console errors ${errors.join(' | ')}`);

// Write the generated files to disk so the real site can be built with them.
const out = process.env.EDITOR_TEST_OUT;
if (out) {
  for (const e of entries) {
    const f = path.join(out, e.path);
    if (e.sha === null) fs.rmSync(f, { force: true });
    else if (e.content != null) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, e.content); }
  }
  console.log('wrote changes to', out);
}
await browser.close();
