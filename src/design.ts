import type { VariantContent, VariantLayout } from './schema.js';

// Percent of the local text size, not points. The resolved recipe travels with
// frozen Typst sources so future default changes don't restyle old exports.
export const latinFaces = ['Segoe UI', 'Calibri', 'Arial', 'Constantia', 'Cambria', 'Georgia', 'Times New Roman',
  'Source Sans 3', 'Source Serif 4', 'IBM Plex Sans'] as const;
export const cjkFaces = ['Noto Sans SC', 'Noto Serif SC', 'Microsoft YaHei', 'SimSun', 'LXGW WenKai',
  'LXGW Neo XiHei Plus', 'LXGW Neo ZhiSong Plus', 'LXGW 975 Hei SC 400W',
  'Noto Sans TC', 'Noto Serif TC', 'Noto Sans JP', 'Noto Serif JP', 'IBM Plex Sans JP'] as const;
export const builtInTemplates = ['industry-minimal', 'academic-cv'] as const;
export const styles = ['modern', 'journal', 'journal-ruled'] as const;

export const textRoles = ['name', 'contact', 'homepage', 'section', 'title', 'subtitle', 'date',
  'citation_title', 'citation_label', 'bullet'] as const;
export type Role = typeof textRoles[number];

const cjkScript = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
export function hasCjkScript(text?: string): boolean {
  return Boolean(text && cjkScript.test(text));
}
export function documentHasCjk(
  content: Pick<VariantContent, 'lang' | 'sections'>,
  extraTexts: readonly (string | undefined)[] = [],
): boolean {
  if (content.lang === 'zh') return true;
  if (extraTexts.some(hasCjkScript)) return true;
  for (const section of content.sections) {
    if (hasCjkScript(section.title)) return true;
    for (const item of section.items) {
      if (hasCjkScript(item.title) || hasCjkScript(item.subtitle) || hasCjkScript(item.date)) return true;
      if (item.citation && (hasCjkScript(item.citation.title) || hasCjkScript(item.citation.label))) return true;
      if (item.publication && (hasCjkScript(item.publication.venue) || item.publication.authors.some(hasCjkScript))) return true;
      if (item.bullets.some(bullet => hasCjkScript(bullet.text))) return true;
    }
  }
  return false;
}

// Opt-in density presets. Never silently overwrite page values in an existing file.
export function readingPreset(style: typeof styles[number], lang: VariantContent['lang']) {
  const academic = style !== 'modern';
  return {
    font_size_pt: academic ? 11 : 10.5,
    line_leading_em: lang === 'zh' ? 0.7 : academic ? 0.61 : 0.57,
    section_gap_pt: academic ? 12 : 10,
    margin_mm: academic ? 20 : 18,
  };
}

export function regionalFallbacks(face: string) {
  const family = (face.includes('Serif') || face === 'LXGW WenKai' || face === 'SimSun') ? 'Serif' : 'Sans';
  const serif = family === 'Serif';
  if (face.endsWith(' TC')) return [`Noto ${family} CJK TC`, `Source Han ${family} TC`,
    ...(serif ? ['Songti TC', 'PMingLiU'] : ['PingFang TC', 'Microsoft JhengHei']), 'Microsoft JhengHei'];
  if (face.endsWith(' JP')) return [`Noto ${family} CJK JP`, `Source Han ${family}`,
    ...(serif ? ['Hiragino Mincho ProN', 'Yu Mincho', 'MS Mincho'] :
      ['Noto Sans JP', 'Hiragino Sans', 'Yu Gothic', 'Meiryo'])];
  return serif ? ['Noto Serif CJK SC', 'Source Han Serif SC', 'Songti SC', 'SimSun']
    : ['Noto Sans CJK SC', 'Source Han Sans SC', 'PingFang SC'];
}

export function resolveDesign(theme: VariantLayout['theme'], lang: VariantContent['lang']) {
  if (!theme || theme.style === 'legacy') return;
  const journal = theme.style !== 'modern';
  const ruled = theme.style === 'journal-ruled';
  const zh = lang === 'zh';
  const faces = (heading: boolean) => {
    const serif = heading && journal;
    const latin = (heading ? theme.heading : theme.body) ??
      (ruled ? (heading ? 'Source Serif 4' : 'Source Sans 3') :
        journal ? (heading ? 'Constantia' : 'Calibri') : 'Segoe UI');
    const cjk = (heading ? theme.heading_cjk : theme.body_cjk) ?? (serif ? 'Noto Serif SC' : 'Noto Sans SC');
    const fallback = serif || latin === 'Source Serif 4' ? ['Times New Roman', 'Libertinus Serif'] : ['Arial'];
    return [...new Set([latin, ...fallback, cjk, ...regionalFallbacks(cjk), 'Microsoft YaHei'])];
  };
  return {
    style: theme.style, color: theme.color ?? (journal ? '#80364b' : '#234f86'),
    heading: faces(true), body: faces(false),
    body_tracking: theme.body_tracking ?? 0,
    section_tracking: theme.section_tracking ?? (zh ? 2 : 0),
    name_tracking: theme.name_tracking ?? (zh ? 3 : 0),
    item_gap_pt: theme.item_gap_pt ?? (ruled ? 6.5 : journal ? 6 : 5), bullet_gap_pt: theme.bullet_gap_pt ?? 1.5,
  };
}

// WCAG contrast against white paper. Warn only; the author owns the palette.
export function contrastOnPaper(color: string) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const value = parseInt(color.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
