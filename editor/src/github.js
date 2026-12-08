// Thin wrapper around the GitHub REST API. Everything runs in the browser
// with a personal access token; nothing goes through any other server.

const API = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Accepts "owner/repo", "https://github.com/owner/repo(.git)", "…/tree/branch". */
export function parseRepoUrl(input) {
  let s = String(input || '').trim();
  if (!s) return null;
  s = s.replace(/^git@github\.com:/i, 'https://github.com/');
  s = s.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '');
  s = s.replace(/[?#].*$/, '').replace(/\/+$/, '');
  const parts = s.split('/');
  if (parts.length < 2 || !parts[0] || !parts[1]) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, '');
  let branch = null;
  if (parts[2] === 'tree' && parts[3]) branch = parts.slice(3).join('/');
  if (!/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;
  return { owner, repo, branch };
}

export function utf8ToBase64(str) {
  return bytesToBase64(new TextEncoder().encode(str));
}

export function bytesToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(b64.replace(/\s/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export class GitHub {
  constructor(token, owner, repo) {
    this.token = token;
    this.owner = owner;
    this.repo = repo;
  }

  get base() {
    return `/repos/${this.owner}/${this.repo}`;
  }

  async req(path, { method = 'GET', body, allow404 = false } = {}) {
    const res = await fetch(path.startsWith('http') ? path : API + path, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${this.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (allow404 && res.status === 404) return null;
    if (!res.ok) {
      let msg = res.statusText;
      try {
        const j = await res.json();
        msg = j.message || msg;
      } catch {}
      throw new GitHubError(res.status, explain(res.status, msg));
    }
    if (res.status === 204) return null;
    return res.json();
  }

  repoInfo() {
    return this.req(this.base);
  }

  user() {
    return this.req('/user');
  }

  async head(branch) {
    const ref = await this.req(`${this.base}/git/ref/heads/${encodeURIComponent(branch).replace(/%2F/g, '/')}`);
    const commit = await this.req(`${this.base}/git/commits/${ref.object.sha}`);
    return { commitSha: ref.object.sha, treeSha: commit.tree.sha };
  }

  /** Returns Map(path -> {sha, size, type}) for every file in the tree. */
  async tree(treeSha) {
    const t = await this.req(`${this.base}/git/trees/${treeSha}?recursive=1`);
    const map = new Map();
    for (const e of t.tree) if (e.type === 'blob') map.set(e.path, { sha: e.sha, size: e.size });
    return { files: map, truncated: !!t.truncated };
  }

  async blobBytes(sha) {
    const b = await this.req(`${this.base}/git/blobs/${sha}`);
    return base64ToBytes(b.content || '');
  }

  async blobText(sha) {
    return new TextDecoder().decode(await this.blobBytes(sha));
  }

  /**
   * Writes all changes as a single commit on top of `parentSha` and moves the branch.
   * changes: [{ path, action: 'put'|'delete', text?, base64? }]
   */
  async commit({ branch, parentSha, baseTreeSha, message, changes }) {
    const entries = [];
    for (const c of changes) {
      if (c.action === 'delete') {
        entries.push({ path: c.path, mode: '100644', type: 'blob', sha: null });
      } else if (c.base64 != null) {
        const blob = await this.req(`${this.base}/git/blobs`, {
          method: 'POST',
          body: { content: c.base64, encoding: 'base64' },
        });
        entries.push({ path: c.path, mode: '100644', type: 'blob', sha: blob.sha });
      } else {
        entries.push({ path: c.path, mode: '100644', type: 'blob', content: c.text });
      }
    }
    const tree = await this.req(`${this.base}/git/trees`, {
      method: 'POST',
      body: { base_tree: baseTreeSha, tree: entries },
    });
    const commit = await this.req(`${this.base}/git/commits`, {
      method: 'POST',
      body: { message, tree: tree.sha, parents: [parentSha] },
    });
    await this.req(`${this.base}/git/refs/heads/${branch}`, {
      method: 'PATCH',
      body: { sha: commit.sha, force: false },
    });
    return commit;
  }

  createBranch(name, sha) {
    return this.req(`${this.base}/git/refs`, { method: 'POST', body: { ref: `refs/heads/${name}`, sha } });
  }

  openPullRequest({ head, base, title, body }) {
    return this.req(`${this.base}/pulls`, { method: 'POST', body: { head, base, title, body } });
  }

  async latestRun(branch) {
    try {
      const r = await this.req(`${this.base}/actions/runs?branch=${encodeURIComponent(branch)}&per_page=1`);
      return r.workflow_runs?.[0] || null;
    } catch {
      return null; // token may not have Actions read access
    }
  }

  async pagesUrl() {
    try {
      const p = await this.req(`${this.base}/pages`, { allow404: true });
      return p?.html_url || null;
    } catch {
      return null;
    }
  }
}

function explain(status, msg) {
  if (status === 401) return 'GitHub rejected the token. Check it was copied fully and has not expired.';
  if (status === 403 && /rate limit/i.test(msg)) return 'GitHub rate limit reached. Wait a few minutes and try again.';
  if (status === 403) return `GitHub refused this (${msg}). The token probably lacks write access to this repository.`;
  if (status === 404) return `Not found (${msg}). Check the repository link, and that the token can see this repository.`;
  if (status === 409) return `GitHub reported a conflict (${msg}). Someone else may have changed the site; reload and try again.`;
  if (status === 422) return `GitHub could not accept this (${msg}).`;
  return `GitHub error ${status}: ${msg}`;
}
