// Images and other binary files: staging uploads and showing them in previews.
import { S, stageBinary } from './store.js';
import { bytesToBase64 } from './github.js';
import { toast } from './ui.js';

export async function stageFile(path, file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.length > 20 * 1024 * 1024) {
    toast(`${file.name} is over 20 MB. Large files make the site slow; consider compressing it.`, 'warn', 8000);
  }
  stageBinary(path, bytesToBase64(bytes));
}

const MIME = { svg: 'image/svg+xml', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', mp4: 'video/mp4', webm: 'video/webm' };
const cache = new Map();

/** A URL the browser can display for a repo file, whether staged or on GitHub. */
export async function assetUrl(path) {
  const ext = (/\.([a-z0-9]+)$/i.exec(path)?.[1] || '').toLowerCase();
  const mime = MIME[ext] || 'image/jpeg';
  const c = S.changes.get(path);
  if (c?.base64) return `data:${mime};base64,${c.base64}`;
  if (c?.text != null) return `data:${mime};charset=utf-8,${encodeURIComponent(c.text)}`;
  const meta = S.tree.get(path);
  if (!meta) return null;
  if (!cache.has(meta.sha)) {
    cache.set(meta.sha, S.gh.blobBytes(meta.sha).then((b) => URL.createObjectURL(new Blob([b], { type: mime }))));
  }
  return cache.get(meta.sha);
}
