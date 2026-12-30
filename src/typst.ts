import { cp, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocumentProxy } from 'unpdf';
import { parseDocument } from 'yaml';
import { applyVariantLayout, getPageBudget, resolveVariantLayout } from './layout.js';
import { ProfileSchema, VariantContentSchema, VariantLayoutSchema } from './schema.js';
import type { Telemetry, VariantContent, VariantLayout } from './schema.js';
import { roleRecipe, textTargets, columnResults, previewText, fontAvailability, fontFamilies, type RoleStyles } from './roles.js';
import { resolveDesign } from './design.js';
import { resumeProfile, reviewResume } from './resume.js';
import { builtInFontArgs } from './typst-fonts.js';
import { exec, probeTypst } from './typst-runtime.js';

const builtIn = fileURLToPath(new URL('../templates/', import.meta.url));

export async function readYaml(path: string) {
  const doc = parseDocument(await readFile(path, 'utf8'));
  if (doc.errors.length) throw new Error(`${path}: ${doc.errors[0].message}`);
  return doc.toJS();
}

export async function readVariant(root: string, slug: string) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(slug)) throw new Error('Invalid variant slug');
  const folder = join(root, 'variants', slug);
  const content = VariantContentSchema.parse(await readYaml(join(folder, 'content.yaml')));
  if (content.slug !== slug) throw new Error(`Variant slug must match directory: ${slug}`);
  const overrides = await readYaml(join(folder, 'layout.yaml')).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
  });
  return { content, layout: resolveVariantLayout(content.mode, overrides === undefined ? undefined : VariantLayoutSchema.parse(overrides)) };
}

async function withDocument<T>(root: string, slug: string,
  run: (context: { work: string; args: string[]; bin: string; budget: 1 | null; margin: number; templates: string; entry: string; content: VariantContent; layout: VariantLayout; roles: RoleStyles; targets: ReturnType<typeof textTargets>; fonts: string[]; catalogArgs: string[]; organization?: Telemetry['organization'] }) => Promise<T>) {
  const [{ content, layout }, profile, runtime] = await Promise.all([
    readVariant(root, slug), readYaml(join(root, 'profile.yaml')).then((data) => ProfileSchema.parse(data)),
    probeTypst(root),
  ]);
  if (!/^[\w-]+$/.test(layout.template)) throw new Error('Invalid template name');
  const work = await mkdtemp(join(tmpdir(), 'folio-render-'));
  try {
    const templates = join(work, 'templates');
    await mkdir(templates);
    await cp(builtIn, templates, { recursive: true });
    const custom = join(resolve(root), 'templates');
    const files = await readdir(custom).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    for (const file of files.filter((name) => name.endsWith('.typ'))) {
      if ((await lstat(join(custom, file))).isFile()) await cp(join(custom, file), join(templates, file));
    }
    // User text is serialized as data and rendered through Typst text(), never evaluated as markup.
    const structuredLayout = layout.template === 'industry-minimal'
      && (layout.section_heading === 'margin' || layout.section_heading === 'sidebar');
    const theme = structuredLayout && (!layout.theme || layout.theme.style === 'legacy')
      ? { style: 'modern' } as const
      : layout.theme;
    const design = resolveDesign(theme, content.lang);
    const shown = resumeProfile(profile, content);
    const visible = applyVariantLayout(content, layout);
    const organization = reviewResume(visible, shown);
    if (visible.resume) visible.resume = { ...visible.resume, homepages: shown.links?.map(link => link.url) };
    const roles = roleRecipe(layout, content.lang);
    const targets = textTargets(visible, shown);
    await writeFile(join(templates, 'data.json'), JSON.stringify({ profile: shown, content: visible, layout, design, roles }));
    const entry = `${layout.template}.typ`;
    // Opt-in styles use the full installed font catalogue, not the reduced legacy cache.
    const fonts = design || layout.typography || layout.cjk_region || layout.sidebar_style?.font || files.some((file) => file.endsWith('.typ')) ? runtime.fontArgs : await builtInFontArgs(runtime.fontArgs);
    const args = ['--jobs', '2', '--root', work, '--input', 'data=data.json', ...fonts, join(templates, entry)];
    return await run({ work, args, bin: runtime.bin, budget: getPageBudget(content.mode), margin: layout.margin_mm, templates, entry, content, layout, organization, roles, targets, fonts, catalogArgs: runtime.fontArgs });
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export type PreviewRegion = { id: string; page: number; top: number; height: number; inset: number; rightInset?: number };

// Hit targets come from the actual Typst run, never inferred from text or
// requested columns. A long item can have a different width from its neighbor.
function hitRegions(marks: unknown, ids: Set<string>, pages: number, margin: number, size: number) {
  if (!Array.isArray(marks)) return [];
  const height = 297 * 72 / 25.4;
  const inset = margin / (210 * 72 / 25.4) * 100;
  const centerInset = 50 + 100 * 4 / 210; // 8 mm gutter on A4
  const regions: PreviewRegion[] = [];
  const valid = (mark: typeof marks[number]) => mark && ids.has(mark.id) && Number.isInteger(mark.page)
    && mark.page >= 1 && mark.page <= pages && Number.isFinite(mark.y) && mark.y >= 0 && mark.y <= height;
  for (let i = 0; i + 1 < marks.length; i += 2) {
    const start = marks[i], end = marks[i + 1];
    if (!valid(start) || !valid(end) || start.edge !== 'start' || end.edge !== 'end' || start.id !== end.id) continue;
    if (start.lane !== end.lane || ![undefined, 0, 1, 2].includes(start.lane)) continue;
    ids.delete(start.id);
    for (let page = start.page; page <= end.page; page++) {
      const top = page === start.page ? Math.max(0, start.y - size * 0.05) : margin;
      const bottom = page === end.page ? Math.min(height, end.y + size * 0.24) : height - margin;
      if (bottom > top) regions.push({ id: start.id, page, top: 100 * top / height, height: 100 * (bottom - top) / height,
        inset: start.lane === 2 ? centerInset : inset, rightInset: start.lane === 1 ? centerInset : inset });
    }
  }
  return regions;
}

export function compilePreview(root: string, slug: string) {
  return withDocument(root, slug, async ({ work, args, bin, budget, margin, content, layout, organization, roles, targets, fonts, catalogArgs, templates }) => {
    const options = { windowsHide: true, maxBuffer: 8 * 1024 * 1024 };
    await writeFile(join(templates, 'regions.json'), JSON.stringify(Object.fromEntries(targets.map((t, i) => [t.id, i]))));
    const [, query, roleStyles, availableFonts] = await Promise.all([
      exec(bin, ['compile', '--input', 'regions=yes', ...args, join(work, 'page-{n}.svg')], options),
      exec(bin, ['query', '--input', 'outline=yes', ...args, '<folio-doc-end>', '--field', 'value', '--one'], options),
      fontAvailability(bin, fonts, roles), fontFamilies(bin, catalogArgs),
    ]);
    const pages = (await readdir(work)).filter((file) => /^page-\d+\.svg$/.test(file))
      .sort((a, b) => Number(a.slice(5, -4)) - Number(b.slice(5, -4)));
    const end = JSON.parse(query.stdout) as { page: number; y: number; marks?: unknown; headings?: unknown; pairs?: unknown; rows?: unknown };
    if (pages.length === 0 || !Number.isFinite(end.y) || end.page !== pages.length) {
      throw new Error('Typst end marker does not match rendered pages');
    }
    const pageHeight = 297 * 72 / 25.4;
    const marginPt = margin * 72 / 25.4;
    const bodyHeight = pageHeight - 2 * marginPt;
    const used = Math.min(bodyHeight, Math.max(0, end.y - marginPt));
    const telemetry: Telemetry = {
      status: budget !== null && pages.length > budget ? 'overflow' : 'ok',
      ...(organization ? { organization } : {}),
      page_count: pages.length,
      page_budget: budget,
      last_page_fill_ratio: Number((used / bodyHeight).toFixed(3)),
    };
    if (telemetry.status === 'overflow') telemetry.overflow_pt = Math.round((pages.length - 2) * bodyHeight + used);
    const { sections } = applyVariantLayout(content, layout);
    const bulletIds = sections.flatMap(section => section.items.flatMap(item =>
      item.bullets.map(bullet => `${section.id}/${item.id}/${bullet.id}`)));
    const regions = hitRegions(end.marks, new Set(bulletIds), pages.length, marginPt, layout.font_size_pt);
    const sectionIds = new Set(sections.map(s => s.id));
    const pairs: string[] = Array.isArray(end.pairs) ? end.pairs.filter(id => sectionIds.has(id)) : [];
    const headings = hitRegions(end.headings, sectionIds, pages.length, marginPt, layout.font_size_pt);
    const images = await Promise.all(pages.map((page) => readFile(join(work, page), 'utf8')));
    return { content, layout, telemetry, regions, headings, pairs, roleStyles, availableFonts,
      columnDiagnostics: columnResults({ ...content, sections }, layout, end.rows),
      ...previewText(images, targets, roles, layout) };
  });
}

export function compilePdf(root: string, slug: string) {
  return withDocument(root, slug, async ({ work, args, bin, budget, templates, entry }) => {
    const output = join(work, 'folio.pdf');
    await exec(bin, ['compile', ...args, output], { windowsHide: true });
    const pdf = new Uint8Array(await readFile(output));
    const document = await getDocumentProxy(pdf.slice());
    try {
      const files = (await readdir(templates)).filter((name) => name.endsWith('.typ') || name === 'data.json');
      const sources = await Promise.all(files.map(async (file) => [file, await readFile(join(templates, file), 'utf8')] as const));
      return { pdf, pageCount: document.numPages, budget, sources, entry };
    } finally {
      await document.loadingTask.destroy();
    }
  });
}
