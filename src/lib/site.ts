import data from '../data/site.json';

export interface SiteSettings {
  name: string;
  description: string;
  contactEmail: string;
  legalName: string;
  country: string;
  social: { label: string; url: string }[];
  theme: { accent: string; accent2: string };
  home: {
    eyebrow: string;
    title: string;
    lead: string;
    primaryButton: { label: string; href: string };
    secondaryButton: { label: string; href: string };
    sections: Record<'games' | 'news' | 'patches', { show: boolean; title: string; count: number }>;
  };
}

/** Studio settings and home page text. Edit src/data/site.json, not this file. */
export const SITE: SiteSettings = data as SiteSettings;

/** Replace {{name}}, {{contactEmail}}, {{legalName}}, {{country}} in page text. */
export function fillTokens(text: string): string {
  // Also matches the URL-encoded form (%7B%7B...%7D%7D) that Markdown links produce.
  return text.replace(/(?:\{\{|%7B%7B)\s*(name|contactEmail|legalName|country)\s*(?:\}\}|%7D%7D)/gi, (_, k: keyof SiteSettings) => String(SITE[k]));
}

/** Prefix an internal path with the configured base path. External URLs are returned unchanged. */
export function url(path = '/'): string {
  if (/^([a-z]+:|\/\/|#)/i.test(path)) return path;
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  let [p, q] = path.split('?');
  if (!p.startsWith('/')) p = `/${p}`;
  if (!p.endsWith('/') && !/\.[a-z0-9]+$/i.test(p)) p += '/';
  return `${base}${p}${q ? `?${q}` : ''}`;
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
