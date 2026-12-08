// Checks unpublished changes for mistakes that would break the site's build.
import { S, readTextSync, collections, items, exists } from './store.js';
import { splitFrontmatter, validate, humanize } from './content.js';

export function validateAll() {
  const problems = [];
  const cols = collections();
  for (const [path, c] of S.changes) {
    if (c.action !== 'put' || c.text == null) continue;
    const col = cols.find((x) => path.startsWith(x.dir + '/') && /\.mdx?$/i.test(path));
    const id = path.split('/').pop().replace(/\.[^.]+$/, '');
    if (col) {
      const href = `#/c/${col.name}/${encodeURIComponent(id)}`;
      const { data, error } = splitFrontmatter(c.text);
      if (error) {
        problems.push({ where: path, href: `#/files/${path}`, message: `The settings block has an error: ${error}` });
        continue;
      }
      if (!col.known) continue;
      for (const m of validate(data, col.fields)) problems.push({ where: data.title || id, href, message: m });
      for (const f of col.fields.filter((f) => f.type === 'ref')) {
        const v = data[f.key];
        const target = cols.find((x) => x.name === f.ref);
        if (v && target && !items(target).some((it) => it.id === v)) {
          problems.push({ where: data.title || id, href, message: `${humanize(f.key)} “${v}” doesn’t exist (was it renamed or deleted?).` });
        }
      }
    } else if (/\.json$/i.test(path)) {
      try {
        JSON.parse(c.text);
      } catch (e) {
        problems.push({ where: path, href: `#/files/${path}`, message: `Not valid JSON: ${e.message}` });
      }
    }
  }
  // Deleting a game that news or patch notes still point to breaks the build.
  for (const [path, c] of S.changes) {
    if (c.action !== 'delete') continue;
    const games = cols.find((x) => x.name === 'games');
    if (!games || !path.startsWith(games.dir + '/')) continue;
    const id = path.split('/').pop().replace(/\.[^.]+$/, '');
    if (exists(path)) continue;
    for (const col of cols) {
      for (const it of items(col)) {
        if (it.data.game === id) problems.push({ where: it.data.title || it.id, href: `#/c/${col.name}/${encodeURIComponent(it.id)}`, message: `Still belongs to the deleted game “${id}”. Change its game or delete it too.` });
      }
    }
  }
  return problems;
}
