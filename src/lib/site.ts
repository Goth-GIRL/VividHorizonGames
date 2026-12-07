export const SITE = {
  name: 'Vivid Horizon Games',
  short: 'Vivid Horizon',
  description: 'An independent game studio building worlds worth exploring.',
  // TODO: replace with your real details before going live
  contactEmail: 'hello@vividhorizongames.com',
  legalName: 'Vivid Horizon Games',
  country: 'England and Wales',
  social: [
    // { label: 'Discord', url: 'https://discord.gg/...' },
  ] as { label: string; url: string }[],
};

/** Prefix an internal path with the configured base path. */
export function url(path = '/'): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  let [p, q] = path.split('?');
  if (!p.startsWith('/')) p = `/${p}`;
  if (!p.endsWith('/') && !/\.[a-z0-9]+$/i.test(p)) p += '/';
  return `${base}${p}${q ? `?${q}` : ''}`;
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
