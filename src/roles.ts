import { regionalFallbacks, textRoles, type Role } from './design.js';
import type { Profile, VariantContent, VariantLayout } from './schema.js';
import type { PreviewRegion } from './typst.js';
import { exec } from './typst-runtime.js';

type Sizes = { size_pt: number; cjk_size_pt: number; latin_size_pt: number };
type RoleStyle = Sizes & { latin: string; cjk: string; fonts: string[]; regional?: { east: string[]; kana: string[] }; latinFallback?: string; cjkFallback?: string };
export type RoleStyles = Record<Role, RoleStyle>;
export type RoleRegion = PreviewRegion & Sizes & { role: Role; node?: string; url?: string; label: string };

// These are absolute sizes for each role, not nested em multipliers. An
// override never affects a sibling, even title -> subtitle or contact -> URL.
export function roleRecipe(layout: VariantLayout, lang: VariantContent['lang']): RoleStyles {
  const theme = layout.theme?.style !== 'legacy' ? layout.theme : undefined;
  const journal = theme && theme.style !== 'modern', ruled = theme?.style === 'journal-ruled';
  const academic = layout.template === 'academic-cv', base = layout.font_size_pt;
  const contact = (ruled ? 1 : 0.96) * base;
  const citation = Math.max(0.93 * base, 9.5);
  const defaults: Record<Role, number> = {
    name: !theme ? (academic ? 20 : 18) : (ruled ? 2.27 : journal ? 2.2 : 2.18) * base,
    section: (!theme ? 1.12 : ruled ? 1.27 : journal ? lang === 'zh' ? 1.2 : 1.32 : 1.14) * base,
    title: (!theme ? 1 : ruled ? 1.09 : 1.04) * base, subtitle: base, bullet: base,
    contact, homepage: contact, date: (!theme || ruled ? 1 : 0.95) * base,
    citation_title: academic ? (!theme ? 1 : ruled ? 1.09 : 1.04) * base : citation, citation_label: academic ? base : citation,
  };
  const result = {} as RoleStyles;
  for (const key of textRoles) {
    const override = layout.typography?.[key];
    const head = key === 'section' || key === 'name';
    const serif = theme ? journal && head : academic;
    const latin = override?.en ?? override?.latin ?? (head ? theme?.heading : theme?.body) ??
      (!theme ? academic ? 'Times New Roman' : 'Arial' : ruled ? head ? 'Source Serif 4' : 'Source Sans 3'
        : journal ? head ? 'Constantia' : 'Calibri' : 'Segoe UI');
    const legacy = override?.cjk ?? (head ? theme?.heading_cjk : theme?.body_cjk) ??
      (!theme ? academic ? 'SimSun' : 'Microsoft YaHei' : serif ? 'Noto Serif SC' : 'Noto Sans SC');
    const locale = layout.cjk_region ?? 'zh-Hans';
    const regional = !!layout.cjk_region || !!(override?.zh_hans || override?.zh_hant || override?.ja || override?.en);
    const script = (region: typeof locale) => {
      const key = region === 'ja' ? 'ja' : region === 'zh-Hant' ? 'zh_hant' : 'zh_hans';
      const fallback = 'Noto ' + (serif ? 'Serif ' : 'Sans ') + (region === 'ja' ? 'JP' : region === 'zh-Hant' ? 'TC' : 'SC');
      return [...new Set([override?.[key] ?? (region === 'zh-Hans' ? legacy : fallback),
        fallback, ...regionalFallbacks(fallback), 'Microsoft YaHei'])];
    };
    const east = script(locale);
    const cjk = regional ? east[0] : legacy;
    const fallbacks = serif || latin === 'Source Serif 4' ? ['Times New Roman', 'Libertinus Serif'] : ['Arial'];
    const fonts = [...new Set([latin, ...fallbacks, ...(regional ? east : [cjk, ...regionalFallbacks(cjk), 'Microsoft YaHei'])])];
    const size_pt = override?.size_pt ?? +defaults[key].toFixed(5);
    result[key] = { latin, cjk, fonts, ...(regional && { regional: { east, kana: script('ja') } }), size_pt, latin_size_pt: override?.latin_size_pt ?? size_pt,
      cjk_size_pt: override?.cjk_size_pt ?? size_pt };
  }
  return result;
}

// Report family availability, not a claim about the face of each shaped glyph.
// Cache only a short-lived local catalog, never include it in the bundle.
let catalog: { key: string; until: number; list: Promise<string[]> } | undefined;
export async function fontFamilies(bin: string, args: string[]) {
  const key = JSON.stringify([bin, ...args]);
  if (!catalog || catalog.key !== key || Date.now() > catalog.until) {
    const list = exec(bin, ['fonts', ...args], { windowsHide: true }).then(r =>
      [...new Set(r.stdout.trim().split(/\r?\n/).filter(name => name && name.length <= 128 && !/[\x00-\x1f\x7f/\\:]/.test(name)))]);
    catalog = { key, list, until: Date.now() + 30_000 };
  }
  return catalog.list.catch(() => undefined);
}
export async function fontAvailability(bin: string, args: string[], recipe: RoleStyles): Promise<RoleStyles> {
  const names = await fontFamilies(bin, args);
  const installed = names && new Set(names.map(name => name.toLowerCase()));
  const available = (name: string) => installed?.has(name.toLowerCase());
  const result = {} as RoleStyles;
  for (const role of textRoles) {
    const style = recipe[role];
    const boundary = style.fonts.indexOf(style.cjk);
    const fallback = (chain: string[]) => !installed ? 'unknown' : available(chain[0]) ? undefined
      : chain.slice(1).find(available) ?? 'system';
    result[role] = { ...style, latinFallback: fallback(style.fonts.slice(0, Math.max(1, boundary))),
      cjkFallback: fallback(style.regional?.east ?? style.fonts.slice(boundary)) };
  }
  return result;
}

export function textTargets(content: VariantContent, profile: Profile) {
  const targets: Array<{ id: string; role: Role; label: string; node?: string; url?: string }> = [];
  const add = (role: Role, label: string, node?: string, url?: string, suffix = node ?? '') => {
    targets.push({ id: role + ':' + suffix, role, label, node, url });
  };
  add('name', profile.name[content.lang] ?? Object.values(profile.name)[0]!);
  for (const key of ['email', 'phone', 'location'] as const) {
    const value = profile[key];
    if (value) add('contact', value, undefined, !content.resume ? undefined : key === 'email' ?
      'mailto:' + value : key === 'phone' && /^[+0-9 ()-]+$/.test(value) ?
        'tel:' + value.replace(/[ ()-]/g, '') : undefined, key);
  }
  profile.links?.forEach((link, i) => add('homepage', link.label, undefined, link.url, String(i)));
  for (const section of content.sections) {
    add('section', section.title, section.id);
    for (const item of section.items) {
      const node = section.id + '/' + item.id;
      const paper = content.mode === 'academic_cv' ? item.publication : undefined;
      add(paper ? 'citation_title' : 'title', item.title, node, paper?.url ?? item.url);
      if (item.subtitle) add('subtitle', item.subtitle, node);
      if (item.date) add('date', item.date, node);
      if (paper) add('citation_label', [...paper.authors, paper.venue, paper.status].filter(Boolean).join(' · '), node);
      if (item.citation) {
        add('citation_title', item.citation.title, node);
        add('citation_label', item.citation.label, node, item.citation.url);
      }
      for (const bullet of item.bullets) add('bullet', bullet.text, node + '/' + bullet.id);
    }
  }
  return targets;
}

// Typst 0.15 emits transparent annotation rectangles per shaped run, already
// split by line and page. No guessing by string length or parsing glyph paths.
// Only local SVG previews receive temporary ordinal links; strip them before
// returning pages. Real destinations travel separately with the hit targets.
const annotation = /<g\b[^>]*>|<\/g>|<a(?: transform="translate\(([-.\d]+)(?: ([-.\d]+))?\)")? href="https:\/\/folio\.invalid\/hit\/(\d+)(-compact)?" xlink:href="[^"]*"><rect width="([\d.]+)" height="([\d.]+)" fill="transparent" stroke="none"\/><\/a>/g;
export function previewText(pages: string[], targets: ReturnType<typeof textTargets>, styles: RoleStyles, layout: VariantLayout) {
  const boxes: RoleRegion[] = [];
  const width = 210 * 72 / 25.4, height = 297 * 72 / 25.4;
  const cleaned = pages.map((svg, index) => {
    // Typst emits translation groups around grid cells, sometimes omitting
    // the annotation's own identity transform. Glyph matrices have no links.
    const offsets = [[0, 0]];
    return svg.replace(annotation, (tag, dx, dy, ordinal, compact, w, h) => {
      const [x0, y0] = offsets.at(-1)!;
      if (tag.startsWith('<g')) {
        if (!tag.endsWith('/>')) {
          const shift = tag.match(/translate\(([-.\d]+)(?: ([-.\d]+))?\)/);
          offsets.push([x0 + Number(shift?.[1] ?? 0), y0 + Number(shift?.[2] ?? 0)]);
        }
        return tag;
      }
      if (tag === '</g>') { if (offsets.length > 1) offsets.pop(); return tag; }
      const x = x0 + Number(dx ?? 0), y = y0 + Number(dy ?? 0);
      const target = targets[+ordinal];
      if (!target || ![x, y, w, h].every(v => Number.isFinite(+v)) || +w <= 0 || +h <= 0) return '';
      const role = target.role, style = styles[role];
      const base = compact && !layout.typography?.[role]?.size_pt
        ? layout.font_size_pt * 1.04 * (role === 'title' ? 1.05 : 1) : style.size_pt;
      const size = { size_pt: base, latin_size_pt: layout.typography?.[role]?.latin_size_pt ?? base,
        cjk_size_pt: layout.typography?.[role]?.cjk_size_pt ?? base };
      const left = Math.max(0, +x / width * 100), right = Math.max(0, 100 - (+x + +w) / width * 100);
      const top = Math.max(0, +y / height * 100), bottom = Math.min(100, (+y + +h) / height * 100);
      if (left + right >= 100 || top >= bottom) return '';
      const prev = boxes.at(-1);
      if (prev && prev.id === target.id && prev.page === index + 1 &&
        Math.min(prev.top + prev.height, bottom) - Math.max(top, prev.top) > 0.5 * Math.min(prev.height, bottom - top)) {
        const y2 = Math.max(prev.top + prev.height, bottom);
        prev.top = Math.min(top, prev.top);
        prev.height = y2 - prev.top;
        prev.inset = Math.min(left, prev.inset);
        prev.rightInset = Math.min(right, prev.rightInset!);
      } else {
        boxes.push({ ...target, ...size, page: index + 1, top, height: bottom - top, inset: left, rightInset: right });
      }
      return '';
    });
  });
  if (cleaned.some(page => page.includes('href="https://folio.invalid/hit/'))) throw new Error('Unexpected Typst hit rectangle format.');
  return { pages: cleaned, roleRegions: boxes };
}

const reasons = ['single', 'global_single', 'paired', 'publication', 'citation', 'too_many_bullets',
  'unbreakable', 'too_tall', 'alone', 'neighbor_incompatible', 'unavailable'] as const;
export type ColumnRow = { items: string[]; reason: typeof reasons[number]; field?: string };
export type ColumnDiagnostic = { section: string; requested: 1 | 2; effective: 'single' | 'paired' | 'mixed'; rows: ColumnRow[] };

export function columnResults(content: VariantContent, layout: VariantLayout, marks: unknown): ColumnDiagnostic[] {
  return content.sections.map(section => {
    const requested = layout.section_columns?.[section.id] === 2 ? 2 : 1;
    const ids = section.items.map(item => section.id + '/' + item.id);
    const rows: ColumnRow[] = [];
    const source = Array.isArray(marks) ? marks.filter(mark => mark?.section === section.id) : [];
    let cursor = 0;
    for (const row of source) {
      if (!reasons.includes(row.reason) || !Array.isArray(row.items) || row.items.length !== (row.reason === 'paired' ? 2 : 1)
        || row.items.some((id: unknown, i: number) => id !== ids[cursor + i])) break;
      rows.push({ items: row.items, reason: row.reason, ...(typeof row.field === 'string' && { field: row.field }) });
      cursor += row.items.length;
    }
    if (cursor !== ids.length) {
      rows.length = 0;
      for (const id of ids) rows.push({ items: [id], reason: requested === 1 ? 'single' : 'unavailable' });
    }
    const pairs = rows.filter(row => row.reason === 'paired').length;
    return { section: section.id, requested, effective: !pairs ? 'single' : pairs === rows.length ? 'paired' : 'mixed', rows };
  });
}
